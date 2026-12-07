import { MongoDBAdapter } from "@auth/mongodb-adapter";
import {
  Collection,
  MongoErrorLabel,
  MongoServerError,
  ObjectId,
  type Document,
} from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBatch } from "../../../tests/fixtures/batches";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertConsentedMainParent } from "../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertRating,
  insertShelfEntry,
} from "../../../tests/fixtures/shelf";
import { insertReaction } from "../../../tests/fixtures/reactions";
import { insertOwnSuspension } from "../../../tests/fixtures/suspensions";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import { issueChildDataConfirmation } from "@/server/identity-access/child-data-confirmations";
import { recordChildSignIn } from "@/server/identity-access/child-sign-ins";
import type { ParentSession } from "@/server/identity-access/sessions";

// UC-PAR-delete-kid-account, the deletion itself (design/par.md, Tests). The child's
// records are created through the real write paths; only Shelf records and
// recommendation batches, which have no creating write path yet, are seeded from
// fixtures. Invented data only.

vi.mock("@/server/safety-flagging/screen-note", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/server/safety-flagging/screen-note")
    >();
  return { ...actual, screenNote: vi.fn(actual.screenNote) };
});
// Parent suggestions are behind a release gate (README) that is off by default; the
// seed turns it on so the suggestion goes through its real write path.
vi.mock("@/server/lib/config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/config")>();
  return { ...actual, areParentSuggestionsEnabled: () => true };
});
// The transaction helper, wrapped so a test can make MongoDB report an unknown commit
// result (5b). It runs the real helper unless a test says otherwise.
vi.mock("@/server/lib/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/lib/db")>();
  return { ...actual, withTransaction: vi.fn(actual.withTransaction) };
});
const actualDb =
  await vi.importActual<typeof import("@/server/lib/db")>("@/server/lib/db");
const { screenNote } = await import("@/server/safety-flagging/screen-note");
const { createChild } = await import("./child-accounts");
const { deleteChild } = await import("./child-deletion");
const { reportBook } = await import("./book-reports");
const { createSuggestion } = await import("./suggestions");
const { getOnboardingStep } = await import("./families");
const { saveOnboardingProfile } =
  await import("@/server/recommendation/reading-profiles");
const { createDatabaseSession } =
  await import("@/server/identity-access/sessions");
const { claimSignInAttempt } =
  await import("@/server/identity-access/sign-in-throttle");
const { createParentNoticeInTx } =
  await import("@/server/notification/parent-warnings");
const { getDb, getMongoClient, withTransaction } =
  await import("@/server/lib/db");
const { now, resetClock, setClock } = await import("@/server/lib/clock");

const DELETED_AT = new Date("2026-11-24T15:00:00Z");

/** What the driver throws when it cannot tell whether a commit happened. */
function unknownCommitResult(): MongoServerError {
  const err = new MongoServerError({
    message: "invented: commit result unknown",
    code: 50,
  });
  err.addErrorLabel(MongoErrorLabel.UnknownTransactionCommitResult);
  return err;
}
const BOOK_ID = "6b0f2c6e-0f3c-4b5e-9d51-0c2d5e1a7b01";

type SeededChild = {
  childId: string;
  userId: string;
  username: string;
  sessionTokens: string[];
  /** The child's session document IDs, which their `childSessionEnds` records hold. */
  sessionIds: string[];
  /** The book reported for the child, with a comment (UC-PAR-report-book). */
  reportedBookId: string;
};

/** A Main Parent whose consent is confirmed, with a session of their own. */
async function mainParent() {
  const parent = await insertConsentedMainParent();
  const session: ParentSession = { ...parent, parentRole: "main" };
  const own = await createDatabaseSession(parent.userId);
  return { session, sessionToken: own.sessionToken };
}

/**
 * One child with a record in every collection that can hold one today: the child
 * account, identity, credential and a flagged note with its flag (createChild), a
 * reading profile (saveOnboardingProfile), sessions with their end records
 * (createDatabaseSession), a throttle row under the child's key (claimSignInAttempt),
 * shelf records, a recommendation batch and a reaction (fixtures), a report with its
 * exclusion and notice (reportBook), and a parent suggestion (createSuggestion).
 */
async function seedChild(
  session: ParentSession,
  nickname: string,
  username: string,
): Promise<SeededChild> {
  vi.mocked(screenNote).mockReturnValueOnce({
    state: "flagged",
    passages: [{ start: 0, end: 4, category: "violence" }],
    version: "test",
  });
  const created = await createChild(session, {
    nickname,
    age: 8,
    grade: "3",
    username,
    avatar: "1-1",
    note: "Note about this invented child.",
  });
  if (!created.ok) throw new Error(`seed failed: ${created.error.code}`);
  const { childId } = created.data;
  const saved = await saveOnboardingProfile(session, childId, {
    interests: ["fantasy"],
    favoriteBookIds: [],
  });
  if (!saved.ok) throw new Error(`seed failed: ${saved.error.code}`);

  const user = await getDb()
    .collection<{ _id: ObjectId }>("users")
    .findOne({ role: "child", childId });
  if (!user) throw new Error("seed failed: no credential");
  const userId = user._id.toHexString();
  await withTransaction((tx) => recordChildSignIn(tx, childId));
  // Child sessions, each with its end record at the next midnight (#134).
  const endsAt = new Date(now().getTime() + 12 * 60 * 60 * 1000);
  const sessionTokens = [
    (await createDatabaseSession(userId, undefined, endsAt)).sessionToken,
    (await createDatabaseSession(userId, undefined, endsAt)).sessionToken,
  ];
  const sessionIds = (
    await getDb()
      .collection<{ _id: ObjectId; userId: ObjectId }>("sessions")
      .find({ userId: user._id })
      .toArray()
  ).map((doc) => doc._id.toHexString());
  await claimSignInAttempt(`child:${username}:shared`);
  await claimSignInAttempt(`child:${username}:dev:invented-device-hash`);
  await insertShelfEntry(childId, BOOK_ID, "readingNow");
  await insertRating(childId, BOOK_ID, "lovedIt");
  await insertFinishConfirmation(childId, BOOK_ID);
  const batchId = await insertBatch({ childId, bookIds: [BOOK_ID] });
  // A reaction with its decline reason (UC-REC-kid-review). A fixture until the
  // child's action exists in this test's seed path.
  await insertReaction({
    childId,
    bookId: BOOK_ID,
    reaction: "notForMe",
    declineReason: "tooHard",
    batchIds: [batchId],
  });
  // A report through the real write path: its exclusion, the report with a comment, the
  // child's removal notice and two audit entries (UC-PAR-report-book).
  const reportedBookId = await insertBook("active", "Reported book");
  await insertShelfEntry(childId, reportedBookId, "readingNow");
  const reported = await reportBook(session, {
    childId,
    bookId: reportedBookId,
    reason: "other",
    comment: "Invented comment about this book.",
  });
  if (!reported.ok) throw new Error(`seed failed: ${reported.error.code}`);
  const suggested = await createSuggestion(session, {
    childId,
    bookId: await insertBook("active", "Suggested book"),
    note: "Invented note for this child.",
    suggestAnyway: false,
  });
  if (!suggested.ok) throw new Error(`seed failed: ${suggested.error.code}`);
  // A suspension record (a fixture until a suspend use case exists) and a parent's
  // reinstatement notice through its real write, both carrying the child's ID
  // (UC-ADM-reinstate-account).
  await insertOwnSuspension({
    kind: "child",
    childId,
    familyId: session.familyId,
  });
  await withTransaction((tx) =>
    createParentNoticeInTx(tx, session.userId, {
      kind: "account-reinstated",
      childId,
      reason: "other",
    }),
  );
  return {
    childId,
    userId,
    username,
    sessionTokens,
    sessionIds,
    reportedBookId,
  };
}

/** Every document of every collection, so a test can see that nothing changed. */
async function dumpDatabase(): Promise<Record<string, Document[]>> {
  const db = getDb();
  const names = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .sort();
  const dump: Record<string, Document[]> = {};
  for (const name of names) {
    dump[name] = await db.collection(name).find().sort({ _id: 1 }).toArray();
  }
  return dump;
}

/** The values that identify the child in stored documents, as JSON would print them. */
function needlesFor(child: SeededChild) {
  return {
    childId: child.childId,
    others: [
      child.userId,
      child.username,
      ...child.sessionTokens,
      ...child.sessionIds,
    ],
  };
}

describe("deleteChild (UC-PAR-delete-kid-account)", () => {
  beforeEach(async () => {
    await resetDatabase();
    setClock(() => DELETED_AT);
  });
  afterEach(() => {
    resetClock();
    vi.restoreAllMocks();
  });

  it("main: deletes the child's account and records, marks the Consent Record and appends one IDs-only audit entry; the sibling and the parent remain", async () => {
    const { session, sessionToken } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    const sibling = await seedChild(session, "Comet", "comet_reader");
    const before = await dumpDatabase();

    const result = await deleteChild(session, child.childId);

    expect(result).toEqual({ ok: true, data: null });
    const db = getDb();
    for (const name of [
      "children",
      "childIdentities",
      "parentNotes",
      "noteFlags",
      "readingProfiles",
      "recommendationBatches",
      "recommendationReactions",
      "shelfEntries",
      "ratings",
      "finishConfirmations",
      "childBookExclusions",
      "childNotices",
      "childSignIns",
    ]) {
      const key = name === "children" ? "_id" : "childId";
      expect(
        await db.collection(name).countDocuments({ [key]: child.childId }),
        name,
      ).toBe(0);
    }
    expect(
      await db.collection("users").countDocuments({ childId: child.childId }),
    ).toBe(0);
    expect(
      await db
        .collection("sessions")
        .countDocuments({ userId: new ObjectId(child.userId) }),
    ).toBe(0);
    expect(
      await db.collection("childSessionEnds").countDocuments({
        sessionId: { $in: child.sessionIds.map((id) => new ObjectId(id)) },
      }),
    ).toBe(0);
    // The report stays for the admin's review, with its book, reason and reporting
    // parent only: no child reference and no comment (design/par.md, Components).
    const reports = await db
      .collection("bookReports")
      .find({ bookId: child.reportedBookId })
      .toArray();
    expect(reports).toHaveLength(1);
    expect(reports[0]).not.toHaveProperty("childId");
    expect(reports[0]).not.toHaveProperty("comment");
    expect(reports[0]).toMatchObject({
      reason: "other",
      reportedByUserId: new ObjectId(session.userId),
    });

    const consent = await db
      .collection("consentRecords")
      .findOne({ familyId: new ObjectId(session.familyId) });
    expect(consent?.removedChildren).toEqual([
      { childId: child.childId, removedAt: DELETED_AT },
    ]);

    const audits = await db
      .collection("auditLog")
      .find({ event: "child-account-deleted" })
      .toArray();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toEqual({
      _id: expect.any(ObjectId) as unknown,
      actorId: new ObjectId(session.userId),
      actorRole: "parent",
      event: "child-account-deleted",
      childId: child.childId,
      occurredAt: DELETED_AT,
    });

    // The sibling's records are exactly as they were.
    const after = await dumpDatabase();
    for (const name of Object.keys(before)) {
      const siblingRows = (rows: Document[] | undefined) =>
        (rows ?? []).filter((row) =>
          JSON.stringify(row).includes(sibling.childId),
        );
      expect(siblingRows(after[name]), name).toEqual(siblingRows(before[name]));
    }
    // The Main Parent's account and session remain.
    expect(
      await db
        .collection("users")
        .countDocuments({ _id: new ObjectId(session.userId) }),
    ).toBe(1);
    expect(
      await db.collection("sessions").countDocuments({ sessionToken }),
    ).toBe(1);
  });

  it("main, completeness: every collection held the child before, and afterwards only the audit log and the removed-child entry hold the child ID", async () => {
    const { session, sessionToken } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    const { childId, others } = needlesFor(child);
    const parentSession = await getDb()
      .collection("sessions")
      .findOne({ sessionToken });
    if (!parentSession) throw new Error("seed failed: no parent session");
    // MongoDB's TTL monitor uses real time, even when the test clock is frozen.
    setClock(() => new Date());
    try {
      await withTransaction((tx) =>
        issueChildDataConfirmation(tx, {
          parent: session,
          sessionId: parentSession._id,
          childId,
        }),
      );
    } finally {
      setClock(() => DELETED_AT);
    }

    // Collections that never hold a child record, with the reason. A new collection
    // that is not seeded above and not listed here fails this test.
    const exempt: Record<string, string> = {
      books: "the catalog holds books only",
      consentRecords:
        "per family; gains the child ID only on deletion (POST-4)",
      auditLog: "append-only, IDs only; it may keep the child ID (§8.2.9)",
      passwordResets: "parents' reset links only",
    };
    const before = await dumpDatabase();
    for (const [name, rows] of Object.entries(before)) {
      if (name in exempt) continue;
      const text = JSON.stringify(rows);
      expect(
        [childId, ...others].some((needle) => text.includes(needle)),
        `${name} holds no record of the child: seed it or list it as exempt`,
      ).toBe(true);
    }

    expect((await deleteChild(session, childId)).ok).toBe(true);

    const after = await dumpDatabase();
    for (const [name, rows] of Object.entries(after)) {
      for (const row of rows) {
        const { removedChildren, ...rest } = row;
        const text = JSON.stringify(name === "consentRecords" ? rest : row);
        for (const needle of others) {
          expect(text.includes(needle), `${name} still holds the child`).toBe(
            false,
          );
        }
        if (name !== "auditLog") {
          expect(
            text.includes(childId),
            `${name} still holds the child ID`,
          ).toBe(false);
        }
        if (name === "consentRecords") {
          expect(removedChildren).toEqual([{ childId, removedAt: DELETED_AT }]);
        }
      }
    }
  });

  it("main, sign-in: the child's old session no longer reads back, and the username no longer exists", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    // getServerSession(), behind auth(), looks the cookie's token up with this call.
    const adapter = MongoDBAdapter(() => getMongoClient(), {
      databaseName: process.env.MONGODB_DB,
    });
    const token = child.sessionTokens[0] ?? "";
    expect(await adapter.getSessionAndUser?.(token)).not.toBeNull();

    await deleteChild(session, child.childId);

    expect(await adapter.getSessionAndUser?.(token)).toBeNull();
    expect(
      await getDb()
        .collection("users")
        .countDocuments({ username: child.username }),
    ).toBe(0);
  });

  it("main, throttle rows: deletes every key under the child's username and leaves other keys", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    await claimSignInAttempt("child:star_reader_two:shared");
    await claimSignInAttempt("parent@example.test");

    await deleteChild(session, child.childId);

    const keys = (
      await getDb().collection("signInAttempts").find().toArray()
    ).map((row) => row.accountKey as string);
    expect(keys.sort()).toEqual([
      "child:star_reader_two:shared",
      "parent@example.test",
    ]);
  });

  it("5a: a flagged note and its open flag are deleted, and the earlier parent-note-flagged audit entry remains", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    const db = getDb();
    expect(
      await db
        .collection("noteFlags")
        .countDocuments({ childId: child.childId, status: "open" }),
    ).toBe(1);

    await deleteChild(session, child.childId);

    expect(
      await db
        .collection("parentNotes")
        .countDocuments({ childId: child.childId }),
    ).toBe(0);
    expect(
      await db
        .collection("noteFlags")
        .countDocuments({ childId: child.childId }),
    ).toBe(0);
    expect(
      await db.collection("auditLog").countDocuments({
        event: "parent-note-flagged",
        childId: child.childId,
      }),
    ).toBe(1);
  });

  // One failing write in each component, and in the Consent Record and audit steps.
  it.each([
    ["users", "findOneAndDelete"],
    ["sessions", "deleteMany"],
    ["signInAttempts", "deleteMany"],
    ["childIdentities", "deleteMany"],
    ["parentNotes", "deleteMany"],
    ["noteFlags", "deleteMany"],
    ["readingProfiles", "deleteMany"],
    ["recommendationBatches", "deleteMany"],
    ["shelfEntries", "deleteMany"],
    ["ratings", "deleteMany"],
    ["finishConfirmations", "deleteMany"],
    ["childSessionEnds", "deleteMany"],
    ["childSignIns", "deleteMany"],
    ["childBookExclusions", "deleteMany"],
    ["bookReports", "updateMany"],
    ["childNotices", "deleteMany"],
    ["consentRecords", "updateOne"],
    ["auditLog", "insertOne"],
  ] as const)(
    "5b: when the %s step fails, nothing is deleted or written and the result is DELETE_FAILED with an error ID",
    async (failing, method) => {
      const { session } = await mainParent();
      const child = await seedChild(session, "Starfish", "star_reader");
      const before = await dumpDatabase();
      type Method = (this: Collection, ...args: unknown[]) => unknown;
      const prototype = Collection.prototype as unknown as Record<
        typeof method,
        Method
      >;
      const original = prototype[method];
      vi.spyOn(prototype, method).mockImplementation(function (
        this: Collection,
        ...args: unknown[]
      ) {
        if (this.collectionName === failing) {
          throw new Error(`database down: ${child.username} Starfish`);
        }
        return original.apply(this, args);
      });
      const logged = vi.spyOn(console, "error").mockImplementation(() => {});

      const result = await deleteChild(session, child.childId);

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.code).toBe("DELETE_FAILED");
      expect(result.error.errorId).toEqual(expect.any(String));
      expect(result.error.message).not.toContain("database down");
      vi.restoreAllMocks();
      expect(await dumpDatabase()).toEqual(before);
      const output = JSON.stringify(logged.mock.calls);
      for (const secret of [child.username, "Starfish", "database down"]) {
        expect(output).not.toContain(secret);
      }
    },
  );

  it("6: a family with no Sub Parent gets no notice, and the deletion creates no other collection", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    const before = Object.keys(await dumpDatabase());

    await deleteChild(session, child.childId);

    expect(Object.keys(await dumpDatabase())).toEqual(before);
  });

  it("7a: after the last child, the Main Parent account and Consent Record remain and onboarding needs a first child", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    expect(await getOnboardingStep(session.familyId)).toBe("complete");

    await deleteChild(session, child.childId);

    const db = getDb();
    expect(
      await db
        .collection("users")
        .countDocuments({ _id: new ObjectId(session.userId) }),
    ).toBe(1);
    expect(
      await db
        .collection("consentRecords")
        .countDocuments({ familyId: new ObjectId(session.familyId) }),
    ).toBe(1);
    expect(await getOnboardingStep(session.familyId)).toBe("needs-first-child");
  });

  it("revoked consent: the child can still be deleted (UC-PAR-revoke-consent 2a)", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(session.familyId) },
        { $set: { revokedAt: new Date("2026-11-23T12:00:00Z") } },
      );

    expect(await deleteChild(session, child.childId)).toEqual({
      ok: true,
      data: null,
    });
    expect(
      await getDb()
        .collection<{ _id: string }>("children")
        .countDocuments({ _id: child.childId }),
    ).toBe(0);
  });

  it("double submit: two simultaneous deletions give one ok, one CHILD_NOT_FOUND and one audit entry", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");

    const results = await Promise.all([
      deleteChild(session, child.childId),
      deleteChild(session, child.childId),
    ]);

    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({
      error: { code: "CHILD_NOT_FOUND" },
    });
    expect(
      await getDb()
        .collection("auditLog")
        .countDocuments({ event: "child-account-deleted" }),
    ).toBe(1);
  });

  it("authorization: another family's child is CHILD_NOT_FOUND, and a Sub Parent is NOT_MAIN_PARENT; nothing is deleted", async () => {
    const mine = await mainParent();
    const theirs = await mainParent();
    const child = await seedChild(theirs.session, "Starfish", "star_reader");
    const subParent = await insertParent({
      parentRole: "sub",
      familyId: new ObjectId(theirs.session.familyId),
    });
    const before = await dumpDatabase();

    expect(await deleteChild(mine.session, child.childId)).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
    expect(
      await deleteChild({ ...subParent, parentRole: "sub" }, child.childId),
    ).toMatchObject({ ok: false, error: { code: "NOT_MAIN_PARENT" } });
    expect(
      await deleteChild(mine.session, "6b0f2c6e-0f3c-4b5e-9d51-0c2d5e1a7a99"),
    ).toMatchObject({ ok: false, error: { code: "CHILD_NOT_FOUND" } });
    expect(await dumpDatabase()).toEqual(before);
  });

  it("racing child write: a reading-profile save and a deletion run at once leave no profile, and a save after the deletion is CHILD_NOT_FOUND", async () => {
    const { session } = await mainParent();
    for (const n of [1, 2, 3, 4, 5]) {
      const created = await createChild(session, {
        nickname: `Racer${String(n)}`,
        age: 8,
        grade: "3",
        username: `racer_${String(n)}`,
        avatar: "1-1",
      });
      if (!created.ok) throw new Error("seed failed");
      const { childId } = created.data;
      const save = () =>
        saveOnboardingProfile(session, childId, {
          interests: [],
          favoriteBookIds: [],
        });

      await Promise.all([save(), deleteChild(session, childId)]);

      expect(
        await getDb().collection("readingProfiles").countDocuments({ childId }),
      ).toBe(0);
      expect(await save()).toMatchObject({
        ok: false,
        error: { code: "CHILD_NOT_FOUND" },
      });
      expect(
        await getDb().collection("readingProfiles").countDocuments({ childId }),
      ).toBe(0);
    }
  });

  it("5b, commit result unknown but committed: the read finds the child gone and the result is ok", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    // The real transaction commits, then the driver reports the outcome as unknown.
    vi.mocked(withTransaction).mockImplementationOnce(async (work, options) => {
      await actualDb.withTransaction(work, options);
      throw unknownCommitResult();
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await deleteChild(session, child.childId)).toEqual({
      ok: true,
      data: null,
    });
    expect(
      await getDb()
        .collection<{ _id: string }>("children")
        .countDocuments({ _id: child.childId }),
    ).toBe(0);
    expect(
      await getDb()
        .collection("auditLog")
        .countDocuments({ event: "child-account-deleted" }),
    ).toBe(1);
  });

  it("5b, commit result unknown and not committed: the read finds the child and the result is DELETE_UNCONFIRMED, not a rollback claim; nothing changed", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    const before = await dumpDatabase();
    vi.mocked(withTransaction).mockImplementationOnce(() =>
      Promise.reject(unknownCommitResult()),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    // The confirming read is at majority read concern (review of #125).
    const childReadConcerns: (string | undefined)[] = [];
    const originalFindOne = Reflect.get(
      Collection.prototype,
      "findOne",
    ) as Collection["findOne"];
    vi.spyOn(Collection.prototype, "findOne").mockImplementation(function (
      this: Collection,
      ...args: Parameters<Collection["findOne"]>
    ) {
      if (this.collectionName === "children") {
        childReadConcerns.push(this.readConcern?.level);
      }
      return originalFindOne.apply(this, args);
    } as Collection["findOne"]);

    const result = await deleteChild(session, child.childId);
    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "DELETE_UNCONFIRMED",
        errorId: expect.any(String) as unknown,
      },
    });
    if (!result.ok) {
      expect(result.error.message).not.toContain("Nothing was deleted");
    }
    expect(childReadConcerns).toEqual(["majority"]);
    expect(await dumpDatabase()).toEqual(before);
  });

  it("5b, commit result unknown and the commit lands after the confirming read: DELETE_UNCONFIRMED, then everything is deleted (review of #125)", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    // The driver reports the outcome as unknown while the commit is still on its way;
    // it becomes visible only after deleteChild has read the child back.
    let delayedCommit: (() => Promise<unknown>) | undefined;
    vi.mocked(withTransaction).mockImplementationOnce((work, options) => {
      delayedCommit = () => actualDb.withTransaction(work, options);
      return Promise.reject(unknownCommitResult());
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await deleteChild(session, child.childId);
    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "DELETE_UNCONFIRMED",
        errorId: expect.any(String) as unknown,
      },
    });
    if (!result.ok) {
      expect(result.error.message).not.toContain("Nothing was deleted");
    }

    await delayedCommit?.();
    expect(
      await getDb()
        .collection<{ _id: string }>("children")
        .countDocuments({ _id: child.childId }),
    ).toBe(0);
    expect(
      await getDb()
        .collection("auditLog")
        .countDocuments({ event: "child-account-deleted" }),
    ).toBe(1);
  });

  it("5b, commit result unknown and the confirming read fails: DELETE_UNCONFIRMED, which does not claim a rollback", async () => {
    const { session } = await mainParent();
    const child = await seedChild(session, "Starfish", "star_reader");
    vi.mocked(withTransaction).mockImplementationOnce(() =>
      Promise.reject(unknownCommitResult()),
    );
    const originalFindOne = Reflect.get(
      Collection.prototype,
      "findOne",
    ) as Collection["findOne"];
    vi.spyOn(Collection.prototype, "findOne").mockImplementation(function (
      this: Collection,
      ...args: Parameters<Collection["findOne"]>
    ) {
      if (this.collectionName === "children") {
        return Promise.reject(new Error("invented: database unreachable"));
      }
      return originalFindOne.apply(this, args);
    } as Collection["findOne"]);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await deleteChild(session, child.childId);

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "DELETE_UNCONFIRMED",
        errorId: expect.any(String) as unknown,
      },
    });
    if (result.ok) return;
    expect(result.error.message).not.toContain("Nothing was deleted");
  });
});
