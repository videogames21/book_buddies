import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../../../../../tests/fixtures/catalog";
import { insertSignedInChild } from "../../../../../../../tests/fixtures/child-session";
import { insertConsentRecord } from "../../../../../../../tests/fixtures/family";
import { insertShelfEntry } from "../../../../../../../tests/fixtures/shelf";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../tests/integration/db";

// The remove page's view and removeBookFromMyShelf (design/shlf.md, Tests,
// UC-SHLF-kid-remove-book: 3 page, 1a page, confirmation and input, authorization,
// payload). The transaction's rows are in src/server/shelf/child-removal.int.test.ts.
// Invented children and books only.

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

const { removeBookViewForChild } = await import("./view");
const { removeBookFromMyShelf } = await import("./actions");
const { revalidatePath } = await import("next/cache");
const { auth } = await import("@/server/identity-access/auth");
const { sessionCookie } =
  await import("@/server/identity-access/session-cookie");
const { getDb } = await import("@/server/lib/db");
const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);

/** A signed-in child whose family's consent is confirmed. */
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

async function bookOnShelf(
  childId: string,
  title = "Moon Garden",
  status: "active" | "draft" | "blocked" = "active",
) {
  const bookId = await insertBook(status, title);
  await insertShelfEntry(childId, bookId, "readingNow");
  return bookId;
}

const entries = () => getDb().collection("shelfEntries");
const allEntries = () => entries().find().sort({ _id: 1 }).toArray();

describe("removeBookViewForChild (UC-SHLF-kid-remove-book steps 1 to 3)", () => {
  beforeEach(async () => {
    await resetDatabase();
    jar.clear();
    mockedAuth.mockReset();
  });

  it("3, payload: a book on the shelf gives the confirmation with its ID and title only", async () => {
    const { childId } = await signedInChild("Starfish");
    const bookId = await bookOnShelf(childId, "Moon Garden");

    const view = await removeBookViewForChild(bookId);

    // toEqual is exact: no childId, nickname, date or count rides along.
    expect(view).toEqual({ state: "confirm", bookId, title: "Moon Garden" });
    expect(JSON.stringify(view)).not.toContain(childId);
    expect(JSON.stringify(view)).not.toContain("Starfish");
  });

  it("1b: a draft, and a blocked book whose entry survived, are offered as “this book”, and removing them succeeds", async () => {
    const { childId } = await signedInChild();
    for (const status of ["draft", "blocked"] as const) {
      const bookId = await bookOnShelf(childId, "Hidden Title", status);

      expect(await removeBookViewForChild(bookId)).toEqual({
        state: "confirm",
        bookId,
        title: "this book",
      });
      expect(await removeBookFromMyShelf({ bookId, confirmed: true })).toEqual({
        ok: true,
        data: null,
      });
      expect(await entries().countDocuments({ childId, bookId })).toBe(0);
    }
  });

  it("1a: not on the shelf, unknown, malformed and another child's book are all the off-shelf state; the other entry is untouched", async () => {
    const { childId } = await signedInChild();
    await bookOnShelf(childId);
    const notOnShelf = await insertBook("active", "River Song");
    const other = await insertSignedInChild("Comet");
    const theirs = await bookOnShelf(other.childId, "Their Book");
    const before = await allEntries();

    for (const segment of [
      notOnShelf,
      new ObjectId().toHexString(),
      "%00{$gt}",
      "%E0%A4%A",
      theirs,
    ]) {
      expect(await removeBookViewForChild(segment)).toEqual({
        state: "offShelf",
      });
    }
    expect(await allEntries()).toEqual(before);
  });

  it("no session is sent to the child sign-in", async () => {
    mockedAuth.mockResolvedValue(null);
    expect(await removeBookViewForChild("any-book")).toEqual({
      redirect: "/child/sign-in",
    });
  });

  it("a parent and an admin session get notFound", async () => {
    const parent = await insertParent({ parentRole: "main" });
    const admin = await insertUserWithRole("admin");
    for (const userId of [parent.userId, admin.userId]) {
      mockedAuth.mockResolvedValue({ user: { id: userId } });
      expect(await removeBookViewForChild("any-book")).toEqual({
        notFound: true,
      });
    }
  });
});

describe("removeBookFromMyShelf (UC-SHLF-kid-remove-book steps 4 to 6)", () => {
  beforeEach(async () => {
    await resetDatabase();
    jar.clear();
    mockedAuth.mockReset();
    vi.mocked(revalidatePath).mockReset();
  });

  it("main: removes the session child's entry and refreshes the shelf", async () => {
    const { childId } = await signedInChild();
    const bookId = await bookOnShelf(childId);

    expect(await removeBookFromMyShelf({ bookId, confirmed: true })).toEqual({
      ok: true,
      data: null,
    });
    expect(await entries().countDocuments({ childId, bookId })).toBe(0);
    expect(revalidatePath).toHaveBeenCalledWith("/child/shelf");
  });

  it("keeps ok when the refresh fails, since the removal has committed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { childId } = await signedInChild();
    const bookId = await bookOnShelf(childId);
    vi.mocked(revalidatePath).mockImplementation(() => {
      throw new Error("cache down");
    });

    expect(await removeBookFromMyShelf({ bookId, confirmed: true })).toEqual({
      ok: true,
      data: null,
    });
    expect(await entries().countDocuments({ childId, bookId })).toBe(0);
  });

  it("confirmation: confirmed missing or not true is NOT_CONFIRMED and writes nothing", async () => {
    const { childId } = await signedInChild();
    const bookId = await bookOnShelf(childId);
    const before = await allEntries();

    for (const confirmed of [undefined, false, "true", 1]) {
      expect(await removeBookFromMyShelf({ bookId, confirmed })).toMatchObject({
        ok: false,
        error: { code: "NOT_CONFIRMED" },
      });
    }
    expect(await allEntries()).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("input: a missing, empty, over-long or non-string bookId is INVALID_INPUT, which wins over NOT_CONFIRMED", async () => {
    const { childId } = await signedInChild();
    await bookOnShelf(childId);
    const before = await allEntries();

    const inputs: unknown[] = [
      { confirmed: true },
      { bookId: "", confirmed: true },
      { bookId: "x".repeat(101), confirmed: true },
      { bookId: 42, confirmed: true },
      { bookId: "", confirmed: false },
      null,
      "not an object",
    ];
    for (const input of inputs) {
      expect(await removeBookFromMyShelf(input)).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
    }
    expect(await allEntries()).toEqual(before);
  });

  it("a childId in the body is ignored: only the session child's entry can be removed", async () => {
    const { childId } = await signedInChild();
    const mine = await bookOnShelf(childId, "Moon Garden");
    const other = await insertSignedInChild("Comet");
    const theirs = await bookOnShelf(other.childId, "Their Book");

    expect(
      await removeBookFromMyShelf({
        bookId: theirs,
        childId: other.childId,
        confirmed: true,
      }),
    ).toMatchObject({ ok: false, error: { code: "ALREADY_OFF_SHELF" } });
    expect(await entries().countDocuments({ childId: other.childId })).toBe(1);

    expect(
      await removeBookFromMyShelf({
        bookId: mine,
        childId: other.childId,
        confirmed: true,
      }),
    ).toEqual({ ok: true, data: null });
    expect(await entries().countDocuments({ childId })).toBe(0);
    expect(await entries().countDocuments({ childId: other.childId })).toBe(1);
  });

  it("authorization: signed out is NOT_SIGNED_IN; a parent and an admin are NOT_A_CHILD; nothing is written", async () => {
    const { childId } = await signedInChild();
    const bookId = await bookOnShelf(childId);
    const before = await allEntries();

    mockedAuth.mockResolvedValue(null);
    expect(
      await removeBookFromMyShelf({ bookId, confirmed: true }),
    ).toMatchObject({ ok: false, error: { code: "NOT_SIGNED_IN" } });

    const parent = await insertParent({ parentRole: "main" });
    const admin = await insertUserWithRole("admin");
    for (const userId of [parent.userId, admin.userId]) {
      mockedAuth.mockResolvedValue({ user: { id: userId } });
      expect(
        await removeBookFromMyShelf({ bookId, confirmed: true }),
      ).toMatchObject({ ok: false, error: { code: "NOT_A_CHILD" } });
    }
    expect(await allEntries()).toEqual(before);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
