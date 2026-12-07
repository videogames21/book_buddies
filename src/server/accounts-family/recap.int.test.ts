import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBatch } from "../../../tests/fixtures/batches";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../tests/fixtures/family";
import { insertShelfEntry } from "../../../tests/fixtures/shelf";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";

const { getRecapForParent } = await import("./recap");
const { getDb, withTransaction } = await import("@/server/lib/db");
const { resetClock, setClock } = await import("@/server/lib/clock");
const { insertChildIdentity } =
  await import("@/server/child-identity/child-identity");
const childAccounts = await import("./child-accounts");
const shelfHistory = await import("@/server/shelf/shelf-history");
const interestSignals =
  await import("@/server/recommendation/interest-signals");
const batches = await import("@/server/recommendation/batches");

// UC-PAR-view-growth-report (design/par.md, Tests). Invented data only.

const NOW = new Date("2026-12-06T18:00:00Z");
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

async function family(nickname = "Starfish") {
  const main = await insertParent({ parentRole: "main" });
  await insertConsentRecord(main, true);
  const childId = await insertChild(main.familyId, { nickname });
  await withTransaction((tx) =>
    insertChildIdentity(tx, { childId, age: 7, grade: "2" }),
  );
  return { familyId: main.familyId, childId };
}

async function confirmFinish(childId: string, bookId: string, at: Date) {
  await getDb().collection("finishConfirmations").insertOne({
    childId,
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt: at,
  });
}

async function rate(childId: string, bookId: string, at: Date) {
  await getDb()
    .collection("ratings")
    .insertOne({ childId, bookId, value: "likedIt", ratedAt: at });
}

async function confirmedBatch(childId: string, bookIds: string[], at: Date) {
  return insertBatch({
    childId,
    bookIds,
    status: "released",
    createdAt: new Date(at.getTime() - 60_000),
    handoffDeadline: new Date(at.getTime() + DAY),
    releasedAt: at,
  });
}

/**
 * The test list's data: one book added, a second moved to Finished with its finish
 * confirmed and then rated, and one confirmed batch, each 2 days ago and again 10 days ago.
 */
async function activity(childId: string) {
  for (const [suffix, days] of [
    ["Recent", 2],
    ["Older", 10],
  ] as const) {
    const added = await insertBook("active", `Added ${suffix}`);
    await insertShelfEntry(childId, added, "wantToRead", daysAgo(days));
    const done = await insertBook("active", `Done ${suffix}`);
    await insertShelfEntry(childId, done, "finished", daysAgo(days));
    await confirmFinish(childId, done, daysAgo(days - 0.5));
    await rate(childId, done, daysAgo(days - 0.75));
    const pick = await insertBook("active", `Pick ${suffix}`);
    await confirmedBatch(childId, [pick], daysAgo(days));
  }
}

/** Each kept line as "kind:title". */
const lineSummary = (lines: { line: { kind: string; title: string } }[]) =>
  lines.map(({ line }) => `${line.kind}:${line.title}`);

async function recapOf(
  familyId: string,
  childId: string,
  period: "week" | "month",
) {
  const result = await getRecapForParent(familyId, childId, period);
  if (!result.ok) throw new Error(`expected ok, got ${result.error.code}`);
  return result.data;
}

beforeEach(async () => {
  await resetDatabase();
  setClock(() => NOW);
});
afterEach(() => {
  vi.restoreAllMocks();
  resetClock();
});

describe("getRecapForParent (UC-PAR-view-growth-report)", () => {
  it("main, week: only the past 7 days' lines and batch, each with its date, newest first, and their counts", async () => {
    const { familyId, childId } = await family();
    await activity(childId);

    const recap = await recapOf(familyId, childId, "week");
    expect(recap.child).toEqual({ nickname: "Starfish", avatar: "1-1" });
    expect(lineSummary(recap.lines)).toEqual([
      "rated:Done Recent",
      "finished:Done Recent",
      "shelved:Added Recent",
    ]);
    expect(recap.lines.map(({ at }) => at)).toEqual([
      daysAgo(1.25),
      daysAgo(1.5),
      daysAgo(2),
    ]);
    expect(recap.counts).toEqual({ finished: 1, rated: 1, shelved: 1 });
    expect(recap.period).toBe("week");
    expect(recap.batches).toEqual([
      {
        batchId: expect.any(String) as string,
        confirmedAt: daysAgo(2),
        books: [expect.objectContaining({ title: "Pick Recent" })],
      },
    ]);
  });

  it("main, month: the 10-day-old items are included and counted", async () => {
    const { familyId, childId } = await family();
    await activity(childId);

    const recap = await recapOf(familyId, childId, "month");
    expect(lineSummary(recap.lines)).toEqual([
      "rated:Done Recent",
      "finished:Done Recent",
      "shelved:Added Recent",
      "rated:Done Older",
      "finished:Done Older",
      "shelved:Added Older",
    ]);
    expect(recap.counts).toEqual({ finished: 2, rated: 2, shelved: 2 });
    expect(
      recap.batches.map((batch) => batch.books.map((book) => book.title)),
    ).toEqual([["Pick Recent"], ["Pick Older"]]);
  });

  it("batches: newest confirmation first; one whose books are all reported for the child is left out; a timed-out batch is never shown", async () => {
    const { familyId, childId } = await family();
    const first = await insertBook("active", "First");
    const second = await insertBook("active", "Second");
    const reported = await insertBook("active", "Reported");
    await confirmedBatch(childId, [first], daysAgo(3));
    await confirmedBatch(childId, [second], daysAgo(1));
    await confirmedBatch(childId, [reported], daysAgo(2));
    await getDb().collection("childBookExclusions").insertOne({
      childId,
      bookId: reported,
      reportId: new ObjectId(),
      createdAt: NOW,
    });
    // Released by its deadline: no parent confirmed it.
    const timedOut = await insertBook("active", "Timed Out");
    await insertBatch({
      childId,
      bookIds: [timedOut],
      status: "released",
      createdAt: daysAgo(3),
      handoffDeadline: daysAgo(2),
      releasedAt: daysAgo(2),
    });

    const recap = await recapOf(familyId, childId, "week");
    expect(
      recap.batches.map((batch) => batch.books.map((book) => book.title)),
    ).toEqual([["Second"], ["First"]]);
  });

  it("exclusions: a book reported for the child and a blocked book never appear in the lines or batches (KD-book-exclusion)", async () => {
    const { familyId, childId } = await family();
    const reported = await insertBook("active", "Reported");
    const blocked = await insertBook("blocked", "Blocked");
    const kept = await insertBook("active", "Kept");
    for (const bookId of [reported, blocked, kept]) {
      await insertShelfEntry(childId, bookId, "readingNow", daysAgo(1));
    }
    await confirmedBatch(childId, [reported, blocked, kept], daysAgo(1));
    await getDb().collection("childBookExclusions").insertOne({
      childId,
      bookId: reported,
      reportId: new ObjectId(),
      createdAt: NOW,
    });

    const recap = await recapOf(familyId, childId, "week");
    expect(lineSummary(recap.lines)).toEqual(["shelved:Kept"]);
    expect(
      recap.batches.map((batch) => batch.books.map((book) => book.title)),
    ).toEqual([["Kept"]]);
    const json = JSON.stringify(recap);
    expect(json).not.toContain("Reported");
    expect(json).not.toContain("Blocked");
  });

  it("unconfirmed finish: a book in Finished with no confirmation, and its rating, give no line and no count", async () => {
    const { familyId, childId } = await family();
    const waiting = await insertBook("active", "Waiting");
    await insertShelfEntry(childId, waiting, "finished", daysAgo(1));
    await rate(childId, waiting, daysAgo(0.5));

    const recap = await recapOf(familyId, childId, "week");
    expect(recap.lines).toEqual([]);
    expect(recap.counts).toEqual({ finished: 0, rated: 0, shelved: 0 });
  });

  it("a confirmed finish shows and counts once, as a finish and not also as in Finished", async () => {
    const { familyId, childId } = await family();
    const done = await insertBook("active", "Done");
    await insertShelfEntry(childId, done, "finished", daysAgo(2));
    await confirmFinish(childId, done, daysAgo(1));

    const recap = await recapOf(familyId, childId, "week");
    expect(lineSummary(recap.lines)).toEqual(["finished:Done"]);
    expect(recap.counts).toEqual({ finished: 1, rated: 0, shelved: 0 });
  });

  it("another family: CHILD_NOT_FOUND, and none of the three reads runs", async () => {
    const { childId } = await family();
    await activity(childId);
    const other = await insertParent({ parentRole: "main" });
    await insertConsentRecord(other, true);
    const reads = [
      vi.spyOn(shelfHistory, "listTimedShelfHistoryForChild"),
      vi.spyOn(interestSignals, "getInterestProfileForChild"),
      vi.spyOn(batches, "listConfirmedBatchesForChild"),
    ];

    const result = await getRecapForParent(other.familyId, childId, "week");
    expect(result).toEqual({
      ok: false,
      error: { code: "CHILD_NOT_FOUND", message: expect.any(String) as string },
    });
    for (const read of reads) expect(read).not.toHaveBeenCalled();
  });

  it("2b, revoked family: CONSENT_NOT_CONFIRMED, none of the three reads is called and nothing is written", async () => {
    const { familyId, childId } = await family();
    await activity(childId);
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(familyId) },
        { $set: { revokedAt: daysAgo(1) } },
      );
    const reads = [
      vi.spyOn(shelfHistory, "listTimedShelfHistoryForChild"),
      vi.spyOn(interestSignals, "getInterestProfileForChild"),
      vi.spyOn(batches, "listConfirmedBatchesForChild"),
    ];
    const snapshot = async () => {
      const db = getDb();
      const names = (await db.listCollections().toArray()).map((c) => c.name);
      return Promise.all(
        names
          .sort()
          .map(async (name) => [
            name,
            await db.collection(name).find().toArray(),
          ]),
      );
    };
    const before = await snapshot();

    const result = await getRecapForParent(familyId, childId, "week");
    expect(result).toEqual({
      ok: false,
      error: {
        code: "CONSENT_NOT_CONFIRMED",
        message:
          "Consent for your family was withdrawn, so this recap is no longer shown.",
      },
    });
    for (const read of reads) expect(read).not.toHaveBeenCalled();
    expect(await snapshot()).toEqual(before);
  });

  it("3b: getChildForFamily and each of the three reads made to throw in turn give LOAD_FAILED with no partial data; the log line has an error ID and no nickname or title", async () => {
    const { familyId, childId } = await family("Starfish");
    await activity(childId);
    const logged: string[] = [];
    vi.spyOn(console, "error").mockImplementation((line: unknown) => {
      logged.push(String(line));
    });
    const failures = [
      vi.spyOn(childAccounts, "getChildForFamily"),
      vi.spyOn(shelfHistory, "listTimedShelfHistoryForChild"),
      vi.spyOn(interestSignals, "getInterestProfileForChild"),
      vi.spyOn(batches, "listConfirmedBatchesForChild"),
    ];
    for (const failure of failures) {
      failure.mockRejectedValueOnce(new Error("invented read failure"));
      const result = await getRecapForParent(familyId, childId, "week");
      expect(result).toEqual({
        ok: false,
        error: {
          code: "LOAD_FAILED",
          message: "We couldn't load this recap just now.",
          errorId: expect.any(String) as string,
        },
      });
    }
    expect(logged).toHaveLength(failures.length);
    for (const line of logged) {
      expect(JSON.parse(line) as unknown).toMatchObject({
        errorId: expect.any(String) as string,
        where: "getRecapForParent",
      });
      expect(line).not.toMatch(/Starfish|Done|Added|Pick|invented/);
    }
    // The next load reads again.
    expect((await getRecapForParent(familyId, childId, "week")).ok).toBe(true);
  });
  it("3a: a child with no activity in either period gets no lines, no batches and zero counts", async () => {
    const { familyId, childId } = await family();
    // Activity 40 days ago, outside both periods, so nothing may be made up from it.
    const old = await insertBook("active", "Old Lantern");
    await insertShelfEntry(childId, old, "readingNow", daysAgo(40));
    const pick = await insertBook("active", "Old Pick");
    await confirmedBatch(childId, [pick], daysAgo(40));
    for (const period of ["week", "month"] as const) {
      const recap = await recapOf(familyId, childId, period);
      expect(recap.lines).toEqual([]);
      expect(recap.batches).toEqual([]);
      expect(recap.counts).toEqual({ finished: 0, rated: 0, shelved: 0 });
    }
  });
});
