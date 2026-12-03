import { ClientSession, MongoServerError, ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterRemoveEntry } from "../../../tests/fixtures/after-remove-entry";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertRating,
  insertShelfEntry,
} from "../../../tests/fixtures/shelf";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";

// design/shlf.md, Tests, "UC-SHLF-kid-remove-book": the transaction's rows. The race
// with a parent's removal is in parent-removal.int.test.ts; the page's and the action's
// rows are under src/app. Invented data only.

// The run-once hook after the shelf delete, shared with the other removal suite.
vi.mock("@/server/shelf/shelf-entries", async (importOriginal) =>
  (
    await import("../../../tests/fixtures/after-remove-entry")
  ).withAfterRemoveEntry(await importOriginal()),
);

const { removeBookForChild } = await import("./child-removal");
const { getShelfForChild } = await import("./child-shelf");
const { getShelfForParent } = await import("./parent-shelf");
const { listExcludedBookIds } =
  await import("@/server/accounts-family/book-reports");
const { deleteChild } = await import("@/server/accounts-family/child-deletion");
const { getDb, getMongoClient, withTransaction } =
  await import("@/server/lib/db");
const { resetClock, setClock } = await import("@/server/lib/clock");

const AT = new Date("2026-12-01T15:00:00Z");

async function consentedFamily(confirmed = true) {
  const main = await insertParent({ parentRole: "main" });
  await insertConsentRecord(main, confirmed);
  const childId = await insertChild(main.familyId, { nickname: "Starfish" });
  return {
    main: { ...main, parentRole: "main" as const },
    childId,
    familyId: main.familyId,
    // Only the child ID is used; the rest is the session's shape.
    child: {
      userId: new ObjectId().toHexString(),
      childId,
      sessionId: new ObjectId(),
    },
  };
}

async function bookOnShelf(
  childId: string,
  title = "Moon Garden",
  category: "readingNow" | "finished" = "readingNow",
) {
  const bookId = await insertBook("active", title);
  await insertShelfEntry(childId, bookId, category);
  return bookId;
}

const col = (name: string) => getDb().collection(name);
const count = (name: string, filter = {}) => col(name).countDocuments(filter);
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const codeOf = (r: { ok: boolean; error?: { code: string } }) =>
  r.ok ? "ok" : r.error?.code;

/** Everything a refused removal must leave as it was, compared in full. */
async function stored(childId: string, familyId: string) {
  return {
    entries: await col("shelfEntries").find({ childId }).toArray(),
    child: await col("children").findOne({ _id: childId as never }),
    consent: await col("consentRecords").findOne({
      familyId: new ObjectId(familyId),
    }),
  };
}

const parentBooks = async (familyId: string, childId: string) =>
  (await getShelfForParent(familyId, childId))?.categories.flatMap(
    (group) => group.entries,
  );
const childBooks = async (childId: string) =>
  (await getShelfForChild(childId)).categories.flatMap(
    (group) => group.entries,
  );

// A fixture revocation in its own transaction, until UC-PAR-revoke-consent is built.
const revoke = (familyId: string, tx: ClientSession) =>
  col("consentRecords").updateOne(
    { familyId: new ObjectId(familyId) },
    { $set: { revokedAt: AT } },
    { session: tx },
  );

describe("removeBookForChild (UC-SHLF-kid-remove-book)", () => {
  beforeEach(async () => {
    await resetDatabase();
    setClock(() => AT);
    afterRemoveEntry.run = null;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetClock();
  });

  it("main, POST-1, POST-2, POST-4: deletes the entry only; the rating and confirmation stay, nothing else is written", async () => {
    const { child, childId } = await consentedFamily();
    const bookId = await bookOnShelf(childId, "Moon Garden", "finished");
    await insertFinishConfirmation(childId, bookId);
    await insertRating(childId, bookId, "lovedIt");
    const kept = async () => ({
      ratings: await col("ratings").find({ childId }).toArray(),
      confirmations: await col("finishConfirmations")
        .find({ childId })
        .toArray(),
    });
    const before = await kept();

    const result = await removeBookForChild(child, { bookId });

    expect(result).toEqual({ ok: true, data: null });
    expect(await count("shelfEntries", { childId, bookId })).toBe(0);
    expect(await kept()).toEqual(before);
    expect(await count("childNotices")).toBe(0);
    expect(await count("auditLog")).toBe(0);
    expect(await count("bookReports")).toBe(0);
  });

  it("POST-3, no exclusion (OI-72): the book is not excluded for the child", async () => {
    const { child, childId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);

    expect((await removeBookForChild(child, { bookId })).ok).toBe(true);

    expect(await listExcludedBookIds(childId)).not.toContain(bookId);
    expect(await count("childBookExclusions")).toBe(0);
  });

  it("POST-4, added back: both shelf views show the confirmed-finished icon and the rating again", async () => {
    const { child, childId, familyId } = await consentedFamily();
    const bookId = await bookOnShelf(childId, "Moon Garden", "finished");
    await insertFinishConfirmation(childId, bookId);
    await insertRating(childId, bookId, "likedIt");

    await removeBookForChild(child, { bookId });
    expect(await childBooks(childId)).toEqual([]);
    expect(await parentBooks(familyId, childId)).toEqual([]);

    await insertShelfEntry(childId, bookId, "finished");
    expect(await childBooks(childId)).toMatchObject([
      { bookId, confirmed: true, rating: "likedIt" },
    ]);
    expect(await parentBooks(familyId, childId)).toMatchObject([
      { bookId, confirmed: true, rating: "likedIt" },
    ]);
  });

  it("awaiting entry: an unconfirmed Finished entry is removed, no confirmation is written, and the parent's prompt is gone", async () => {
    const { child, childId, familyId } = await consentedFamily();
    const bookId = await bookOnShelf(childId, "Moon Garden", "finished");
    expect(await parentBooks(familyId, childId)).toMatchObject([
      { bookId, confirmed: false },
    ]);

    expect((await removeBookForChild(child, { bookId })).ok).toBe(true);

    expect(await count("finishConfirmations")).toBe(0);
    expect(await parentBooks(familyId, childId)).toEqual([]);
  });

  it("parent not told (OI-83): the parent's next load omits the book, and nothing is written for the parent", async () => {
    const { child, childId, familyId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);
    const kept = await bookOnShelf(childId, "River Song");

    await removeBookForChild(child, { bookId });

    expect(
      (await parentBooks(familyId, childId))?.map((entry) => entry.bookId),
    ).toEqual([kept]);
    expect(await count("childNotices")).toBe(0);
    expect(await count("auditLog")).toBe(0);
  });

  it("1a, action: a book not on the shelf is ALREADY_OFF_SHELF; nothing written, no lock increment kept", async () => {
    const { child, childId, familyId } = await consentedFamily();
    await bookOnShelf(childId);
    const notOnShelf = await insertBook("active");
    const before = await stored(childId, familyId);

    const result = await removeBookForChild(child, { bookId: notOnShelf });

    expect(result).toEqual({
      ok: false,
      error: {
        code: "ALREADY_OFF_SHELF",
        message: "This book is already off your shelf.",
      },
    });
    expect(await stored(childId, familyId)).toEqual(before);
  });

  it("1a, double tap: two removals at once leave one deletion; one ok and one ALREADY_OFF_SHELF", async () => {
    const { child, childId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);

    const results = await Promise.all([
      removeBookForChild(child, { bookId }),
      removeBookForChild(child, { bookId }),
    ]);

    expect(results.map(codeOf).sort()).toEqual(["ALREADY_OFF_SHELF", "ok"]);
    expect(await count("shelfEntries", { childId, bookId })).toBe(0);
    const consent = await col("consentRecords").findOne();
    expect(consent?.consentWriteVersion).toBe(1);
  });

  it("5b, consent refused: revoked and never-confirmed consent change nothing; a removal bumps consentWriteVersion by one", async () => {
    const unconfirmed = await consentedFamily(false);
    const book = await bookOnShelf(unconfirmed.childId);
    const beforeUnconfirmed = await stored(
      unconfirmed.childId,
      unconfirmed.familyId,
    );
    expect(
      await removeBookForChild(unconfirmed.child, { bookId: book }),
    ).toEqual({
      ok: false,
      error: {
        code: "CONSENT_NOT_CONFIRMED",
        message: "Something went wrong. Please ask a grown-up.",
      },
    });
    expect(await stored(unconfirmed.childId, unconfirmed.familyId)).toEqual(
      beforeUnconfirmed,
    );

    const { child, childId, familyId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);
    expect((await removeBookForChild(child, { bookId })).ok).toBe(true);
    const consent = () =>
      col("consentRecords").findOne({ familyId: new ObjectId(familyId) });
    expect((await consent())?.consentWriteVersion).toBe(1);

    await col("consentRecords").updateOne(
      { familyId: new ObjectId(familyId) },
      { $set: { revokedAt: AT } },
    );
    const second = await bookOnShelf(childId, "River Song");
    const beforeRevoked = await stored(childId, familyId);
    expect(await removeBookForChild(child, { bookId: second })).toMatchObject({
      ok: false,
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    expect(await stored(childId, familyId)).toEqual(beforeRevoked);
  });

  it("5b, consent race, revocation first: the removal is refused and keeps nothing", async () => {
    const { child, childId, familyId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);
    const revocation = getMongoClient().startSession();
    revocation.startTransaction();
    await revoke(familyId, revocation);
    const before = await stored(childId, familyId);

    const pending = removeBookForChild(child, { bookId });
    await pause(300);
    await revocation.commitTransaction();
    await revocation.endSession();

    expect(await pending).toMatchObject({
      ok: false,
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    const after = await stored(childId, familyId);
    expect(after.entries).toEqual(before.entries);
    expect(after.child).toEqual(before.child);
    expect(after.consent).toEqual({ ...before.consent, revokedAt: AT });
  });

  it("5b, consent race, removal first: the removal commits, then the rerun revocation commits", async () => {
    const { child, childId, familyId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);
    let revocation: Promise<void> | undefined;
    afterRemoveEntry.run = async () => {
      revocation = withTransaction(async (tx) => {
        await revoke(familyId, tx);
      });
      await pause(200);
    };

    const result = await removeBookForChild(child, { bookId });
    expect(revocation).toBeDefined();
    await revocation;

    expect(result.ok).toBe(true);
    expect(await count("shelfEntries", { childId, bookId })).toBe(0);
    expect(
      await col("consentRecords").findOne({ familyId: new ObjectId(familyId) }),
    ).toMatchObject({ revokedAt: AT, consentWriteVersion: 1 });
  });

  it("5b, child deleted first: the still-held session's removal is CHILD_NOT_FOUND and writes nothing", async () => {
    const { main, child, childId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);
    expect((await deleteChild(main, childId)).ok).toBe(true);
    const consentBefore = await col("consentRecords").findOne();

    expect(await removeBookForChild(child, { bookId })).toEqual({
      ok: false,
      error: {
        code: "CHILD_NOT_FOUND",
        message: "Something went wrong. Please ask a grown-up.",
      },
    });
    expect(await col("consentRecords").findOne()).toEqual(consentBefore);
    expect(await count("shelfEntries", { childId })).toBe(0);
  });

  it("5a, forced abort: a failure after the delete rolls back fully; SAVE_FAILED with an error ID, and a retry succeeds", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { child, childId, familyId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);
    const before = await stored(childId, familyId);
    afterRemoveEntry.run = () => Promise.reject(new Error("store down"));

    const result = await removeBookForChild(child, { bookId });

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "SAVE_FAILED",
        message:
          "That didn’t work. Your book is still on your shelf. You can try again.",
        errorId: expect.any(String) as unknown,
      },
    });
    expect(JSON.stringify(result)).not.toContain("store down");
    expect(await stored(childId, familyId)).toEqual(before);

    expect(await removeBookForChild(child, { bookId })).toEqual({
      ok: true,
      data: null,
    });
    expect(await count("shelfEntries", { childId, bookId })).toBe(0);
  });

  it("5a, unknown commit: the commit applies and its answer is lost; OUTCOME_UNKNOWN, logged once, and a retry is ALREADY_OFF_SHELF", async () => {
    const { child, childId } = await consentedFamily();
    const bookId = await bookOnShelf(childId);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with apply(this)
    const commit = ClientSession.prototype.commitTransaction;
    let lost = false;
    vi.spyOn(ClientSession.prototype, "commitTransaction").mockImplementation(
      async function (this: ClientSession, ...args) {
        await commit.apply(this, args);
        if (lost) return;
        lost = true;
        // As parent-removal.int.test.ts: the label with MaxTimeMSExpired, so
        // withTransaction stops retrying and throws it.
        const err = new MongoServerError({
          message: "commit outcome unknown",
          code: 50,
        });
        err.addErrorLabel("UnknownTransactionCommitResult");
        throw err;
      },
    );

    const result = await removeBookForChild(child, { bookId });

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "OUTCOME_UNKNOWN",
        message: "We’re not sure that worked. Look at your shelf to check.",
        errorId: expect.any(String) as unknown,
      },
    });
    expect(JSON.stringify(result)).not.toContain("commit outcome unknown");
    expect(logged).toHaveBeenCalledTimes(1);
    const errorId = result.ok ? "" : (result.error.errorId ?? "");
    expect(String(logged.mock.calls[0]?.[0])).toContain(errorId);
    expect(await count("shelfEntries", { childId, bookId })).toBe(0);

    expect(await removeBookForChild(child, { bookId })).toMatchObject({
      ok: false,
      error: { code: "ALREADY_OFF_SHELF" },
    });
  });

  it("logging: a failed or refused removal logs no title, nickname or session ID (§8.2.7)", async () => {
    const lines: string[] = [];
    for (const level of ["error", "warn", "info", "log"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        lines.push(args.map(String).join(" "));
      });
    }
    const { child, childId } = await consentedFamily();
    const bookId = await bookOnShelf(childId, "Moon Garden");
    await removeBookForChild(child, { bookId: new ObjectId().toHexString() });
    afterRemoveEntry.run = () =>
      Promise.reject(new Error("Starfish took Moon Garden off the shelf"));
    await removeBookForChild(child, { bookId });

    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).not.toMatch(/Moon Garden|Starfish/);
      expect(line).not.toContain(child.sessionId.toHexString());
    }
  });

  it("removal first, then deletion: the deletion still removes the kept rating and confirmation", async () => {
    const { main, child, childId } = await consentedFamily();
    const bookId = await bookOnShelf(childId, "Moon Garden", "finished");
    await insertFinishConfirmation(childId, bookId);
    await insertRating(childId, bookId, "okay");

    expect((await removeBookForChild(child, { bookId })).ok).toBe(true);
    expect(await count("ratings", { childId })).toBe(1);
    expect((await deleteChild(main, childId)).ok).toBe(true);

    expect(await count("shelfEntries", { childId })).toBe(0);
    expect(await count("ratings", { childId })).toBe(0);
    expect(await count("finishConfirmations", { childId })).toBe(0);
  });
});
