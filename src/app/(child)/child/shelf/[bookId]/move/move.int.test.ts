import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../../../../../tests/fixtures/catalog";
import { insertSignedInChild } from "../../../../../../../tests/fixtures/child-session";
import { insertConsentRecord } from "../../../../../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertRating,
  insertShelfEntry,
} from "../../../../../../../tests/fixtures/shelf";
import { insertParent } from "../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../tests/integration/db";

// The move server action (design/shlf.md, UC-SHLF-kid-move-book).

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        jar.has(name) ? { name, value: jar.get(name) } : undefined,
    }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { moveBook } = await import("./actions");
const { revalidatePath } = await import("next/cache");
const { auth } = await import("@/server/identity-access/auth");
const { getFamilyIdForChild } =
  await import("@/server/accounts-family/child-accounts");
const { sessionCookie } =
  await import("@/server/identity-access/session-cookie");
const { getDb } = await import("@/server/lib/db");
const { setClock, resetClock } = await import("@/server/lib/clock");
const { confirmFinish, getFinishState } = await import("@/server/shelf/finish");
const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const AT = new Date("2026-11-30T14:00:00Z");

async function signedInChild(nickname?: string) {
  const child = await insertSignedInChild(nickname);
  const doc = await getDb()
    .collection<{ _id: string; familyId: ObjectId }>("children")
    .findOne({ _id: child.childId });
  await insertConsentRecord(
    {
      userId: new ObjectId().toHexString(),
      familyId: String(doc?.familyId.toHexString()),
    },
    true,
  );
  jar.set(sessionCookie().name, child.session.sessionToken);
  mockedAuth.mockResolvedValue({ user: { id: child.userId } });
  return child;
}

const entryOf = (childId: string, bookId: string) =>
  getDb().collection("shelfEntries").findOne({ childId, bookId });

const input = (bookId: string, category: string, retract = false) => ({
  bookId,
  category,
  retractConfirmed: retract,
});

beforeEach(async () => {
  await resetDatabase();
  jar.clear();
  mockedAuth.mockReset();
  vi.mocked(revalidatePath).mockReset();
  setClock(() => AT);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  resetClock();
  vi.restoreAllMocks();
});

describe("moveBook server action", () => {
  it("moves, returns the outcome and refreshes the child and parent views", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");

    expect(await moveBook(input(bookId, "finished"))).toEqual({
      ok: true,
      data: {
        outcome: "moved",
        category: "finished",
        awaitingConfirmation: true,
      },
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "finished",
      previousCategory: "readingNow",
      writeVersion: 1,
      movedAt: AT,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/child/shelf");
    expect(revalidatePath).toHaveBeenCalledWith(
      expect.stringMatching(/^\/parent\/children\/.+\/shelf$/),
    );
  });

  it("an exact Catalog ID with URL delimiters moves", async () => {
    const { childId } = await signedInChild();
    const bookId = "catalog / one:?#%";
    await insertBook("active", "An Exact ID", { _id: bookId });
    await insertShelfEntry(childId, bookId, "readingNow");

    expect(await moveBook(input(bookId, "maybeLater"))).toMatchObject({
      ok: true,
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "maybeLater",
    });
  });

  it("a same-category request writes nothing", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "wantToRead");
    const before = await entryOf(childId, bookId);

    expect(await moveBook(input(bookId, "wantToRead"))).toMatchObject({
      ok: true,
      data: { outcome: "unchanged" },
    });
    expect(await entryOf(childId, bookId)).toEqual(before);
    expect(
      await getDb()
        .collection<{ _id: string }>("children")
        .findOne({ _id: childId }),
    ).not.toHaveProperty("writeVersion");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("an unconfirmed retraction asks first, then the confirmed retry saves", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    const before = await entryOf(childId, bookId);

    expect(await moveBook(input(bookId, "maybeLater"))).toMatchObject({
      ok: true,
      data: { outcome: "retraction-required", category: "maybeLater" },
    });
    expect(await entryOf(childId, bookId)).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();

    expect(await moveBook(input(bookId, "maybeLater", true))).toMatchObject({
      ok: true,
      data: { outcome: "moved", category: "maybeLater" },
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "maybeLater",
      writeVersion: 1,
    });
  });

  it("refuses a parent's old confirmation after the child retracts and finishes again at the same time", async () => {
    const { childId } = await signedInChild();
    const familyId = await getFamilyIdForChild(childId);
    if (!familyId) throw new Error("missing fixture family");
    const parentRole = "main" as const;
    const parent = await insertParent({
      parentRole,
      familyId: new ObjectId(familyId),
    });
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished", AT);

    const opened = await getFinishState(familyId, childId, bookId);
    if (opened?.kind !== "awaiting") throw new Error("missing pending finish");
    const attempt = {
      childId,
      bookId,
      expectedEntryId: opened.expectedEntryId,
      expectedWriteVersion: opened.expectedWriteVersion,
      attemptId: new ObjectId().toHexString(),
    };

    expect(await moveBook(input(bookId, "readingNow", true))).toMatchObject({
      ok: true,
      data: { outcome: "moved", category: "readingNow" },
    });
    expect(await moveBook(input(bookId, "finished"))).toMatchObject({
      ok: true,
      data: { outcome: "moved", awaitingConfirmation: true },
    });

    const latest = await entryOf(childId, bookId);
    expect(latest).toMatchObject({ category: "finished", movedAt: AT });
    expect(latest?._id.toHexString()).toBe(attempt.expectedEntryId);
    expect(
      await confirmFinish({ ...parent, parentRole }, attempt, null),
    ).toMatchObject({
      ok: false,
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(await entryOf(childId, bookId)).toEqual(latest);
    expect(
      await getDb()
        .collection("finishConfirmations")
        .findOne({ childId, bookId }),
    ).toBeNull();
  });

  it("two real actions at a fixed clock preserve the row, rating and confirmation", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    await insertFinishConfirmation(childId, bookId);
    await insertRating(childId, bookId, "lovedIt");
    const before = await entryOf(childId, bookId);

    for (const category of ["readingNow", "finished"]) {
      expect(await moveBook(input(bookId, category))).toMatchObject({
        ok: true,
        data: { outcome: "moved", awaitingConfirmation: false },
      });
    }
    const after = await entryOf(childId, bookId);
    expect(after).toMatchObject({
      _id: before?._id,
      category: "finished",
      writeVersion: 2,
      movedAt: AT,
    });
    expect(after).not.toHaveProperty("previousCategory");
    expect(
      await getDb().collection("ratings").findOne({ childId, bookId }),
    ).toMatchObject({
      value: "lovedIt",
    });
    expect(
      await getDb().collection("finishConfirmations").countDocuments(),
    ).toBe(1);
  });

  it.each([
    { bookId: "", category: "readingNow", code: "INVALID_INPUT" },
    { bookId: "x".repeat(101), category: "readingNow", code: "INVALID_INPUT" },
    { bookId: "book-1", category: "bogus", code: "INVALID_CATEGORY" },
  ])(
    "rejects invalid input before a write: $code",
    async ({ bookId, category, code }) => {
      await signedInChild();
      expect(await moveBook(input(bookId, category))).toMatchObject({
        ok: false,
        error: { code },
      });
      expect(await getDb().collection("shelfEntries").countDocuments()).toBe(0);
    },
  );

  it("ignores a forged childId and refreshes the shelf for a book that is not on it", async () => {
    const other = await signedInChild("Otter");
    const theirs = await insertBook("active", "Theirs");
    await insertShelfEntry(other.childId, theirs, "readingNow");
    const { childId } = await signedInChild();
    const mine = await insertBook("active", "Mine");
    await insertShelfEntry(childId, mine, "readingNow");

    expect(
      await moveBook({ ...input(mine, "finished"), childId: other.childId }),
    ).toMatchObject({ ok: true });
    expect(await entryOf(childId, mine)).toMatchObject({
      category: "finished",
    });
    expect(await entryOf(other.childId, theirs)).toMatchObject({
      category: "readingNow",
    });
    vi.mocked(revalidatePath).mockClear();
    expect(await moveBook(input(theirs, "finished"))).toMatchObject({
      ok: false,
      error: { code: "NOT_ON_SHELF" },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/child/shelf");
  });

  it("revoked consent refuses the move", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");
    await getDb()
      .collection("consentRecords")
      .updateOne({}, { $set: { revokedAt: AT } });

    expect(await moveBook(input(bookId, "finished"))).toMatchObject({
      ok: false,
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "readingNow",
    });
  });

  it("authenticates before validating and never writes for another role", async () => {
    mockedAuth.mockResolvedValue(null);
    expect(await moveBook(input("", "bogus"))).toMatchObject({
      ok: false,
      error: { code: "NOT_SIGNED_IN" },
    });
    const parent = await insertParent({ parentRole: "main" });
    mockedAuth.mockResolvedValue({ user: { id: parent.userId } });
    expect(await moveBook(input("", "bogus"))).toMatchObject({
      ok: false,
      error: { code: "NOT_A_CHILD" },
    });
  });

  it("keeps the committed move if shelf revalidation fails", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");
    vi.mocked(revalidatePath).mockImplementation(() => {
      throw new Error("invented refresh failure");
    });

    expect(await moveBook(input(bookId, "finished"))).toMatchObject({
      ok: true,
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "finished",
      writeVersion: 1,
    });
  });
});
