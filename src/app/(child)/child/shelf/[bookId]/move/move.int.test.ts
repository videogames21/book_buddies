import { ObjectId } from "mongodb";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../../../../../tests/fixtures/catalog";
import { insertSignedInChild } from "../../../../../../../tests/fixtures/child-session";
import { insertConsentRecord } from "../../../../../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertRating,
  insertShelfEntry,
} from "../../../../../../../tests/fixtures/shelf";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../tests/integration/db";

// The move page and server action (design/shlf.md, UC-SHLF-kid-move-book).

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

const { default: ChildMoveBookPage } = await import("./page");
const { MoveForm } = await import("./move-form");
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

const open = (bookId: string) =>
  ChildMoveBookPage({ params: Promise.resolve({ bookId }) });
const entryOf = (childId: string, bookId: string) =>
  getDb().collection("shelfEntries").findOne({ childId, bookId });

function input(category: string, retract = false) {
  const data = new FormData();
  data.set(retract ? "retractCategory" : "category", category);
  return data;
}

/** The digest Next.js gives a redirect or a 404 thrown while rendering. */
async function digestOf(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (err) {
    return (err as { digest?: string }).digest ?? String(err);
  }
  return "returned";
}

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

describe("/child/shelf/{bookId}/move", () => {
  it("payload: only the active book title, opaque ID and current category", async () => {
    const { childId, userId } = await signedInChild("Starfish");
    const bookId = "catalog / one:?#%";
    await insertBook("active", "An Exact ID", { _id: bookId });
    await insertShelfEntry(childId, bookId, "finished");

    const page = (await open(encodeURIComponent(bookId))) as ReactElement<{
      children: ReactElement[];
    }>;
    const children = page.props.children;
    const form = children.find((child) => child.type === MoveForm);
    expect(form?.props).toEqual({
      bookId,
      title: "An Exact ID",
      category: "finished",
    });
    expect(JSON.stringify(form?.props)).not.toContain(childId);
    expect(JSON.stringify(form?.props)).not.toContain(userId);
    expect(JSON.stringify(form?.props)).not.toContain("2026-");
  });

  it("missing, malformed, foreign, draft and blocked books share one safe response and back link", async () => {
    const other = await signedInChild("Otter");
    const theirs = await insertBook("active", "Theirs");
    await insertShelfEntry(other.childId, theirs, "readingNow");
    const { childId } = await signedInChild();
    const blocked = await insertBook("blocked", "Blocked");
    await insertShelfEntry(childId, blocked, "readingNow");

    const responses: string[] = [];
    for (const bookId of [
      encodeURIComponent(theirs),
      encodeURIComponent(blocked),
      "no-such-book",
      "x".repeat(101),
      "%E0%A4%A",
    ]) {
      const result = await open(bookId);
      responses.push(renderToStaticMarkup(result));
      expect(responses.at(-1)).toContain(
        "This book isn’t available to move right now.",
      );
      expect(responses.at(-1)).toContain("Back to shelf");
      expect(responses.at(-1)).not.toContain("Choose a category");
    }
    expect(new Set(responses).size).toBe(1);
  });

  it("revoked consent asks for a grown-up and exposes no form", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");
    await getDb()
      .collection("consentRecords")
      .updateOne({}, { $set: { revokedAt: AT } });
    const html = renderToStaticMarkup(await open(bookId));
    expect(html).toContain("Something went wrong. Please ask a grown-up.");
    expect(html).not.toContain("Choose a category");
  });

  it("a deleted session child cannot read an orphaned shelf entry", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");
    await getDb()
      .collection<{ _id: string }>("children")
      .deleteOne({ _id: childId });

    const html = renderToStaticMarkup(await open(bookId));
    expect(html).toContain("Something went wrong. Please ask a grown-up.");
    expect(html).not.toContain("Choose a category");
    expect(html).not.toContain("Moon Garden");
  });

  it("sends a visitor with no session to child sign-in and other roles to 404", async () => {
    mockedAuth.mockResolvedValue(null);
    expect(await digestOf(() => open("book-1"))).toContain(";/child/sign-in;");
    const parent = await insertParent({ parentRole: "main" });
    const admin = await insertUserWithRole("admin");
    for (const userId of [parent.userId, admin.userId]) {
      mockedAuth.mockResolvedValue({ user: { id: userId } });
      expect(await digestOf(() => open("book-1"))).toContain("404");
    }
  });
});

describe("moveBook server action", () => {
  it("moves, redirects to the shelf and refreshes the child and parent views", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");

    expect(
      await digestOf(() => moveBook(bookId, null, input("finished"))),
    ).toContain(";/child/shelf?move=awaiting-parent;");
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

  it("a same-category action redirects without any version write", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "wantToRead");
    const before = await entryOf(childId, bookId);

    expect(
      await digestOf(() => moveBook(bookId, null, input("wantToRead"))),
    ).toContain(";/child/shelf;");
    expect(await entryOf(childId, bookId)).toEqual(before);
    expect(
      await getDb()
        .collection<{ _id: string }>("children")
        .findOne({ _id: childId }),
    ).not.toHaveProperty("writeVersion");
  });

  it("an unconfirmed retraction returns a prompt, then the explicit retry redirects", async () => {
    const { childId } = await signedInChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    const before = await entryOf(childId, bookId);

    const maybeLater = await moveBook(bookId, null, input("maybeLater"));
    expect(maybeLater).toMatchObject({
      ok: true,
      data: { outcome: "retraction-required", category: "maybeLater" },
    });
    expect(
      await moveBook(bookId, maybeLater, input("wantToRead", true)),
    ).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });

    const wantToRead = await moveBook(bookId, maybeLater, input("wantToRead"));
    expect(wantToRead).toMatchObject({
      ok: true,
      data: { outcome: "retraction-required", category: "wantToRead" },
    });
    expect(await entryOf(childId, bookId)).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();

    expect(
      await digestOf(() =>
        moveBook(bookId, wantToRead, input("wantToRead", true)),
      ),
    ).toContain(";/child/shelf;");
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "wantToRead",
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

    const retract = await moveBook(bookId, null, input("readingNow"));
    expect(
      await digestOf(() =>
        moveBook(bookId, retract, input("readingNow", true)),
      ),
    ).toContain(";/child/shelf;");
    expect(
      await digestOf(() => moveBook(bookId, null, input("finished"))),
    ).toContain(";/child/shelf?move=awaiting-parent;");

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
      expect(
        await digestOf(() => moveBook(bookId, null, input(category))),
      ).toContain(";/child/shelf;");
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
      expect(await moveBook(bookId, null, input(category))).toMatchObject({
        ok: false,
        error: { code },
      });
      expect(await getDb().collection("shelfEntries").countDocuments()).toBe(0);
    },
  );

  it("rejects a retraction without a prompt and ignores a forged childId", async () => {
    const other = await signedInChild("Otter");
    const theirs = await insertBook("active", "Theirs");
    await insertShelfEntry(other.childId, theirs, "readingNow");
    const { childId } = await signedInChild();
    const mine = await insertBook("active", "Mine");
    await insertShelfEntry(childId, mine, "readingNow");

    expect(await moveBook(mine, null, input("finished", true))).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    const forged = input("finished");
    forged.set("childId", other.childId);
    expect(await digestOf(() => moveBook(mine, null, forged))).toContain(
      ";/child/shelf?move=awaiting-parent;",
    );
    expect(await entryOf(childId, mine)).toMatchObject({
      category: "finished",
    });
    expect(await entryOf(other.childId, theirs)).toMatchObject({
      category: "readingNow",
    });
    expect(
      await digestOf(() => moveBook(theirs, null, input("finished"))),
    ).toContain(";/child/shelf?move=unavailable;");
  });

  it("authenticates before validating and never writes for another role", async () => {
    mockedAuth.mockResolvedValue(null);
    expect(await moveBook("", null, input("bogus", true))).toMatchObject({
      ok: false,
      error: { code: "NOT_SIGNED_IN" },
    });
    const parent = await insertParent({ parentRole: "main" });
    mockedAuth.mockResolvedValue({ user: { id: parent.userId } });
    expect(await moveBook("", null, input("bogus", true))).toMatchObject({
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

    expect(
      await digestOf(() => moveBook(bookId, null, input("finished"))),
    ).toContain(";/child/shelf?move=awaiting-parent;");
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "finished",
      writeVersion: 1,
    });
  });
});
