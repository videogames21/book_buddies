import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../../../../../tests/fixtures/catalog";
import { insertChild } from "../../../../../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../../../../../tests/fixtures/family";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../tests/integration/db";

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
const { auth } = await import("@/server/identity-access/auth");
const { getDb } = await import("@/server/lib/db");
const childAccounts = await import("@/server/accounts-family/child-accounts");
const bookReports = await import("@/server/accounts-family/book-reports");
const catalog = await import("@/server/catalog/books");
const readingProfilesModule =
  await import("@/server/recommendation/reading-profiles");
const { saveReadingProfile, searchFavoriteBooks } = await import("./actions");
const { onboardingCompletePath } = await import("./paths");

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const signInAs = (userId: string | null) =>
  mockedAuth.mockResolvedValue(userId ? { user: { id: userId } } : null);

// Invented data only.
async function consentedFamily(parentRole: "main" | "sub" = "main") {
  const parent = await insertParent({ parentRole });
  await insertConsentRecord(parent, true);
  const childId = await insertChild(parent.familyId);
  return { ...parent, childId };
}

const profiles = () => getDb().collection("readingProfiles");
const nothingSaved = async () => {
  expect(await profiles().countDocuments()).toBe(0);
};

describe("saveReadingProfile (UC-REC-kid-onboarding)", () => {
  beforeEach(async () => {
    await resetDatabase();
    mockedAuth.mockReset();
  });

  it("main: a parent of the family saves, and the result carries no profile data", async () => {
    const family = await consentedFamily();
    const bookId = await insertBook("active");
    signInAs(family.userId);

    const result = await saveReadingProfile({
      childId: family.childId,
      interests: ["fantasy"],
      favoriteBookIds: [bookId],
    });

    expect(result).toEqual({ ok: true, data: null });
    expect(await profiles().countDocuments({ childId: family.childId })).toBe(
      1,
    );
  });

  it("authorization: a Sub Parent of the family may save", async () => {
    const family = await consentedFamily("sub");
    signInAs(family.userId);

    const result = await saveReadingProfile({
      childId: family.childId,
      interests: [],
      favoriteBookIds: [],
    });

    expect(result.ok).toBe(true);
  });

  it("PRE-2: a parent of another family, and an unknown child, get CHILD_NOT_FOUND", async () => {
    const family = await consentedFamily();
    const other = await consentedFamily();
    signInAs(family.userId);

    for (const childId of [other.childId, "unknown-child"]) {
      const result = await saveReadingProfile({
        childId,
        interests: [],
        favoriteBookIds: [],
      });
      expect(result).toMatchObject({
        ok: false,
        error: { code: "CHILD_NOT_FOUND" },
      });
    }
    await nothingSaved();
  });

  it("authorization: signed out, a child session and an admin session are refused", async () => {
    const family = await consentedFamily();
    const input = {
      childId: family.childId,
      interests: [],
      favoriteBookIds: [],
    };

    signInAs(null);
    expect(await saveReadingProfile(input)).toMatchObject({
      error: { code: "NOT_SIGNED_IN" },
    });
    for (const role of ["child", "admin"] as const) {
      signInAs((await insertUserWithRole(role)).userId);
      expect(await saveReadingProfile(input)).toMatchObject({
        ok: false,
        error: { code: "NOT_A_PARENT" },
      });
    }
    await nothingSaved();
  });

  it("consent: unconfirmed, revoked or missing consent is CONSENT_NOT_CONFIRMED", async () => {
    const unconfirmed = await insertParent({ parentRole: "main" });
    await insertConsentRecord(unconfirmed, false);
    const revoked = await insertParent({ parentRole: "main" });
    await insertConsentRecord(revoked, true);
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(revoked.familyId) },
        { $set: { revokedAt: new Date("2026-10-02T12:00:00Z") } },
      );
    const missing = await insertParent({ parentRole: "main" });

    for (const parent of [unconfirmed, revoked, missing]) {
      const childId = await insertChild(parent.familyId);
      signInAs(parent.userId);
      const result = await saveReadingProfile({
        childId,
        interests: [],
        favoriteBookIds: [],
      });
      expect(result).toEqual({
        ok: false,
        error: {
          code: "CONSENT_NOT_CONFIRMED",
          // 5b: the parent is told consent may have been withdrawn.
          message:
            "Your family's consent is not confirmed or has been withdrawn, so the reading profile was not saved.",
        },
      });
    }
    await nothingSaved();
  });

  it("5b: a revocation that commits after the action's consent check is refused by the transaction's lock, with the same code and sentence", async () => {
    const family = await consentedFamily();
    signInAs(family.userId);
    const realCheck = childAccounts.isConsentConfirmed;
    const check = vi
      .spyOn(childAccounts, "isConsentConfirmed")
      .mockImplementationOnce(async (familyId, tx) => {
        const confirmed = await realCheck(familyId, tx);
        await getDb()
          .collection("consentRecords")
          .updateOne(
            { familyId: new ObjectId(familyId) },
            { $set: { revokedAt: new Date("2026-11-18T09:00:00Z") } },
          );
        return confirmed;
      });

    const result = await saveReadingProfile({
      childId: family.childId,
      interests: ["fantasy"],
      favoriteBookIds: [],
    });
    check.mockRestore();

    expect(result).toEqual({
      ok: false,
      error: {
        code: "CONSENT_NOT_CONFIRMED",
        message:
          "Your family's consent is not confirmed or has been withdrawn, so the reading profile was not saved.",
      },
    });
    await nothingSaved();
  });

  it("PRE-2, malformed child ID: a number, an object or 101 characters is CHILD_NOT_FOUND before any lookup", async () => {
    const family = await consentedFamily();
    signInAs(family.userId);
    const lookup = vi.spyOn(childAccounts, "getChildForFamily");

    for (const childId of [42, { $ne: null }, "c".repeat(101)]) {
      const result = await saveReadingProfile({
        childId,
        interests: [],
        favoriteBookIds: [],
      });
      expect(result).toMatchObject({
        ok: false,
        error: { code: "CHILD_NOT_FOUND" },
      });
    }
    expect(lookup).not.toHaveBeenCalled();
    lookup.mockRestore();
    await nothingSaved();
  });

  it("check order: a foreign child with an invalid interest is CHILD_NOT_FOUND", async () => {
    const family = await consentedFamily();
    const other = await consentedFamily();
    signInAs(family.userId);

    const result = await saveReadingProfile({
      childId: other.childId,
      interests: ["not-an-interest"],
      favoriteBookIds: [],
    });

    expect(result).toMatchObject({ error: { code: "CHILD_NOT_FOUND" } });
  });

  it("check order: access is checked before validation for every session kind", async () => {
    signInAs(null);
    expect(
      await saveReadingProfile({
        childId: 5,
        interests: 7,
        favoriteBookIds: 9,
      }),
    ).toMatchObject({ error: { code: "NOT_SIGNED_IN" } });
    expect(await saveReadingProfile("not an object")).toMatchObject({
      error: { code: "NOT_SIGNED_IN" },
    });
  });

  it("3, 4a: an invalid interest, an invalid book and too many books are refused, nothing saved", async () => {
    const family = await consentedFamily();
    const draft = await insertBook("draft");
    signInAs(family.userId);
    const save = (extra: object) =>
      saveReadingProfile({
        childId: family.childId,
        interests: [],
        favoriteBookIds: [],
        ...extra,
      });

    expect(await save({ interests: ["nope"] })).toMatchObject({
      error: { code: "INVALID_INTEREST" },
    });
    expect(await save({ favoriteBookIds: [draft] })).toMatchObject({
      error: { code: "INVALID_BOOK" },
    });
    expect(
      await save({
        favoriteBookIds: Array.from({ length: 11 }, (_, i) => `b${String(i)}`),
      }),
    ).toMatchObject({ error: { code: "TOO_MANY_BOOKS" } });
    await nothingSaved();
  });

  it("1a: saving twice gives ONBOARDING_ALREADY_COMPLETE the second time", async () => {
    const family = await consentedFamily();
    signInAs(family.userId);
    const input = {
      childId: family.childId,
      interests: [],
      favoriteBookIds: [],
    };

    expect((await saveReadingProfile(input)).ok).toBe(true);

    expect(await saveReadingProfile(input)).toMatchObject({
      ok: false,
      error: { code: "ONBOARDING_ALREADY_COMPLETE" },
    });
  });

  it("the family comes from the session: a request-supplied family is ignored", async () => {
    const family = await consentedFamily();
    const other = await consentedFamily();
    signInAs(family.userId);

    const result = await saveReadingProfile({
      childId: other.childId,
      familyId: other.familyId,
      interests: [],
      favoriteBookIds: [],
    });

    expect(result).toMatchObject({ error: { code: "CHILD_NOT_FOUND" } });
    await nothingSaved();
  });

  it("step 6: the redirect target is always the child's completion page", () => {
    expect(onboardingCompletePath("abc-123")).toBe(
      "/parent/children/abc-123/onboarding-complete",
    );
  });
});

describe("searchFavoriteBooks (UC-REC-kid-onboarding step 4, #176)", () => {
  beforeEach(async () => {
    await resetDatabase();
    mockedAuth.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const CONSENT_SENTENCE =
    "Your family's consent must be confirmed before you can search for favorite books.";

  const revoke = (familyId: string) =>
    getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(familyId) },
        { $set: { revokedAt: new Date("2026-10-02T12:00:00Z") } },
      );

  const exclude = (childId: string, bookId: string) =>
    getDb()
      .collection("childBookExclusions")
      .insertOne({
        childId,
        bookId,
        reportId: new ObjectId(),
        createdAt: new Date("2026-10-02T12:00:00Z"),
      });

  /** Spies on every read that must wait for the preconditions. */
  const readSpies = () => ({
    complete: vi.spyOn(readingProfilesModule, "isOnboardingComplete"),
    excluded: vi.spyOn(bookReports, "listExcludedBookIds"),
    catalog: vi.spyOn(catalog, "searchPickerBooks"),
  });

  it("main: a parent of the family gets matching active books, as { books } only, and nothing is written", async () => {
    const family = await consentedFamily();
    const bookId = await insertBook("active", "Harbor Cat");
    await insertBook("draft", "Harbor Draft");
    signInAs(family.userId);
    const before = await getDb().collection("readingProfiles").countDocuments();
    const spies = readSpies();

    const result = await searchFavoriteBooks({
      childId: family.childId,
      query: "  harbor ",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        books: [{ id: bookId, title: "Harbor Cat", author: "A. Writer" }],
      },
    });
    expect(await getDb().collection("readingProfiles").countDocuments()).toBe(
      before,
    );
    // The spies do intercept, so the refusal tests' "not called" means something.
    expect(spies.complete).toHaveBeenCalledTimes(1);
    expect(spies.excluded).toHaveBeenCalledWith(family.childId);
    expect(spies.catalog).toHaveBeenCalledWith("harbor", [], 20);
  });

  it("4: at most 20 results, and an empty list when none match", async () => {
    const family = await consentedFamily();
    await Promise.all(
      Array.from({ length: 25 }, () => insertBook("active", "Same Title")),
    );
    signInAs(family.userId);

    const many = await searchFavoriteBooks({
      childId: family.childId,
      query: "s",
    });
    const none = await searchFavoriteBooks({
      childId: family.childId,
      query: "zebra",
    });

    expect(many.ok && many.data.books).toHaveLength(20);
    expect(none).toEqual({ ok: true, data: { books: [] } });
  });

  it("4, search authorization: signed out, child and admin sessions, another family's and an unknown child are refused before the Catalog; a Sub Parent gets results", async () => {
    const family = await consentedFamily();
    const other = await consentedFamily();
    const bookId = await insertBook("active", "Harbor Cat");
    const spies = readSpies();

    signInAs(null);
    expect(
      await searchFavoriteBooks({ childId: family.childId, query: "harbor" }),
    ).toMatchObject({ ok: false, error: { code: "NOT_SIGNED_IN" } });
    for (const role of ["child", "admin"] as const) {
      signInAs((await insertUserWithRole(role)).userId);
      expect(
        await searchFavoriteBooks({ childId: family.childId, query: "harbor" }),
      ).toMatchObject({ ok: false, error: { code: "NOT_A_PARENT" } });
    }
    signInAs(family.userId);
    for (const childId of [other.childId, "unknown-child"]) {
      expect(
        await searchFavoriteBooks({ childId, query: "harbor" }),
      ).toMatchObject({ ok: false, error: { code: "CHILD_NOT_FOUND" } });
    }
    expect(spies.catalog).not.toHaveBeenCalled();
    expect(spies.excluded).not.toHaveBeenCalled();

    const sub = await insertParent({
      parentRole: "sub",
      familyId: new ObjectId(family.familyId),
    });
    signInAs(sub.userId);
    expect(
      await searchFavoriteBooks({ childId: family.childId, query: "harbor" }),
    ).toEqual({
      ok: true,
      data: {
        books: [{ id: bookId, title: "Harbor Cat", author: "A. Writer" }],
      },
    });
  });

  it("4, search without consent (PRE-4, 5b): unconfirmed and revoked consent get the search's sentence, and nothing about the child or the Catalog is read", async () => {
    const unconfirmed = await insertParent({ parentRole: "main" });
    await insertConsentRecord(unconfirmed, false);
    const revoked = await insertParent({ parentRole: "main" });
    await insertConsentRecord(revoked, true);
    await revoke(revoked.familyId);
    await insertBook("active", "Harbor Cat");
    const spies = readSpies();

    for (const parent of [unconfirmed, revoked]) {
      const childId = await insertChild(parent.familyId);
      signInAs(parent.userId);
      expect(await searchFavoriteBooks({ childId, query: "harbor" })).toEqual({
        ok: false,
        error: { code: "CONSENT_NOT_CONFIRMED", message: CONSENT_SENTENCE },
      });
    }
    expect(spies.complete).not.toHaveBeenCalled();
    expect(spies.excluded).not.toHaveBeenCalled();
    expect(spies.catalog).not.toHaveBeenCalled();
  });

  it("4, search without consent: another family's child with revoked consent is still CHILD_NOT_FOUND", async () => {
    const family = await consentedFamily();
    const other = await consentedFamily();
    await revoke(other.familyId);
    signInAs(family.userId);

    expect(
      await searchFavoriteBooks({ childId: other.childId, query: "harbor" }),
    ).toMatchObject({ ok: false, error: { code: "CHILD_NOT_FOUND" } });
  });

  it("4, search after completion (PRE-3, 1a): ONBOARDING_ALREADY_COMPLETE, and neither the exclusions nor the Catalog is read", async () => {
    const family = await consentedFamily();
    signInAs(family.userId);
    expect(
      (
        await saveReadingProfile({
          childId: family.childId,
          interests: [],
          favoriteBookIds: [],
        })
      ).ok,
    ).toBe(true);
    const spies = readSpies();

    expect(
      await searchFavoriteBooks({ childId: family.childId, query: "harbor" }),
    ).toEqual({
      ok: false,
      error: {
        code: "ONBOARDING_ALREADY_COMPLETE",
        message: "This reading profile is already complete.",
      },
    });
    expect(spies.excluded).not.toHaveBeenCalled();
    expect(spies.catalog).not.toHaveBeenCalled();
  });

  it("4, search input: an empty, whitespace-only, over-100 or non-string query is INVALID_INPUT, before completion or the Catalog is read", async () => {
    const family = await consentedFamily();
    signInAs(family.userId);
    const spies = readSpies();

    for (const query of ["", "   ", "x".repeat(101), 7, undefined]) {
      expect(
        await searchFavoriteBooks({ childId: family.childId, query }),
      ).toEqual({
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message: "Type 1 to 100 characters to search for a book.",
        },
      });
    }
    expect(spies.complete).not.toHaveBeenCalled();
    expect(spies.catalog).not.toHaveBeenCalled();
  });

  it("check order: a foreign child with an invalid query is CHILD_NOT_FOUND, and signed out with garbage is NOT_SIGNED_IN", async () => {
    const family = await consentedFamily();
    const other = await consentedFamily();
    signInAs(family.userId);
    expect(
      await searchFavoriteBooks({ childId: other.childId, query: "" }),
    ).toMatchObject({ error: { code: "CHILD_NOT_FOUND" } });

    signInAs(null);
    expect(await searchFavoriteBooks("not an object")).toMatchObject({
      error: { code: "NOT_SIGNED_IN" },
    });
  });

  it("PRE-2, malformed child ID: a number, an object or 101 characters is CHILD_NOT_FOUND before any lookup", async () => {
    const family = await consentedFamily();
    signInAs(family.userId);
    const lookup = vi.spyOn(childAccounts, "getChildForFamily");

    for (const childId of [42, { $ne: null }, "c".repeat(101)]) {
      expect(
        await searchFavoriteBooks({ childId, query: "harbor" }),
      ).toMatchObject({ ok: false, error: { code: "CHILD_NOT_FOUND" } });
    }
    expect(lookup).not.toHaveBeenCalled();
  });

  it("4a, excluded in search: a book reported for this child is not returned; another child of the family still gets it", async () => {
    const family = await consentedFamily();
    const sibling = await insertChild(family.familyId);
    const reported = await insertBook("active", "Fox Den");
    const kept = await insertBook("active", "Fox Tale");
    await exclude(family.childId, reported);
    signInAs(family.userId);

    const ids = async (childId: string) => {
      const result = await searchFavoriteBooks({ childId, query: "fox" });
      return result.ok ? result.data.books.map((book) => book.id) : result;
    };

    expect(await ids(family.childId)).toEqual([kept]);
    expect(await ids(sibling)).toEqual([reported, kept]);
  });

  it("4, search failure: a Catalog error is SEARCH_FAILED with an error ID, and the logs hold neither the query nor the child ID", async () => {
    const family = await consentedFamily();
    signInAs(family.userId);
    const query = "Secret Query Text";
    vi.spyOn(catalog, "searchPickerBooks").mockRejectedValueOnce(
      new Error(`boom ${query} ${family.childId}`),
    );
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await searchFavoriteBooks({
      childId: family.childId,
      query,
    });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "SEARCH_FAILED",
        message: "We couldn't search the books. Please try again.",
        errorId: expect.any(String) as unknown,
      },
    });
    expect(logged).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(logged.mock.calls);
    expect(output).not.toContain(query);
    expect(output).not.toContain(family.childId);
    expect(JSON.stringify(result)).not.toContain("boom");
  });
});
