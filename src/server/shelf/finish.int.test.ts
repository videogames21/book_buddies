import { Collection, MongoError, ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertShelfEntry,
} from "../../../tests/fixtures/shelf";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import {
  getFinishNote,
  listLatestNoteInterestKeys,
} from "@/server/accounts-family/parent-notes";
import { deleteChild } from "@/server/accounts-family/child-deletion";
import { resetClock, setClock } from "@/server/lib/clock";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  confirmFinish,
  getFinishState,
  listAwaitingFinishesForFamily,
} from "./finish";
import { getShelfForChild } from "./child-shelf";
import { moveShelfBook } from "./move-book";
import type { ShelfEntryDocument } from "./shelf-collections";

vi.mock("@/server/lib/db", async (load) => {
  const actual = await load<typeof import("@/server/lib/db")>();
  return { ...actual, withTransaction: vi.fn(actual.withTransaction) };
});

const flaggedScreening = {
  state: "flagged" as const,
  version: "test",
  passages: [{ start: 0, end: 4, category: "test" }],
};

const realDb =
  await vi.importActual<typeof import("@/server/lib/db")>("@/server/lib/db");
const shelves = () => getDb().collection<ShelfEntryDocument>("shelfEntries");

async function family() {
  const parent = {
    ...(await insertParent({ parentRole: "main" })),
    parentRole: "main" as const,
  };
  await insertConsentRecord(parent, true);
  const childId = await insertChild(parent.familyId);
  return { parent, childId };
}

async function pending() {
  const { parent, childId } = await family();
  const bookId = await insertBook("active", "Moon Garden");
  await insertShelfEntry(childId, bookId, "finished");
  const entry = await shelves().findOne({ childId, bookId });
  if (!entry) throw new Error("missing shelf fixture");
  await shelves().updateOne(
    { _id: entry._id },
    { $set: { previousCategory: "readingNow" } },
  );
  return {
    parent,
    childId,
    bookId,
    input: {
      childId,
      bookId,
      expectedEntryId: entry._id.toHexString(),
      expectedWriteVersion: 0,
      attemptId: new ObjectId().toHexString(),
    },
  };
}

beforeEach(resetDatabase);
afterEach(() => {
  vi.restoreAllMocks();
  resetClock();
});

async function storedFinish(childId: string, familyId: string) {
  const db = getDb();
  return {
    child: await db.collection("children").findOne({ _id: childId as never }),
    consent: await db.collection("consentRecords").findOne({
      familyId: new ObjectId(familyId),
    }),
    books: await db.collection("books").find().toArray(),
    entries: await db.collection("shelfEntries").find({ childId }).toArray(),
    confirmations: await db
      .collection("finishConfirmations")
      .find({ childId })
      .toArray(),
    notes: await db.collection("parentNotes").find({ childId }).toArray(),
    flags: await db.collection("noteFlags").find({ childId }).toArray(),
    audit: await db.collection("auditLog").find({ childId }).toArray(),
  };
}

// Establish the first command's snapshot before a second session commits.
// The real driver retries the first command's write conflict.
function pauseShelfTransaction(childId: string) {
  const reading = Promise.withResolvers<undefined>();
  const proceed = Promise.withResolvers<undefined>();
  let paused = false;
  vi.mocked(withTransaction).mockImplementationOnce((work) =>
    realDb.withTransaction(async (tx) => {
      if (!paused) {
        paused = true;
        await shelves().findOne({ childId }, { session: tx });
        reading.resolve(undefined);
        await proceed.promise;
      }
      return work(tx);
    }),
  );
  return {
    reading: reading.promise,
    proceed: () => {
      proceed.resolve(undefined);
    },
  };
}

describe("parent finish confirmation", () => {
  it("lists only this family's active, unconfirmed Finished books, oldest first", async () => {
    const { parent, childId } = await family();
    const foreign = await family();
    const first = await insertBook("active", "First");
    const second = await insertBook("active", "Second");
    const blocked = await insertBook("blocked", "Blocked");
    const confirmed = await insertBook("active", "Confirmed");
    const reading = await insertBook("active", "Reading");
    await insertShelfEntry(childId, second, "finished", new Date("2026-12-01"));
    await insertShelfEntry(childId, first, "finished", new Date("2026-11-30"));
    await insertShelfEntry(childId, blocked, "finished");
    await insertShelfEntry(childId, confirmed, "finished");
    await insertFinishConfirmation(childId, confirmed);
    await insertShelfEntry(childId, reading, "readingNow");
    await insertShelfEntry(foreign.childId, second, "finished");
    // Someone else having confirmed the same Catalog book does not clear this child's prompt.
    await insertFinishConfirmation(foreign.childId, second);
    const expected = (bookId: string, title: string) => ({
      childId,
      bookId,
      title,
      nickname: "Starfish",
      avatar: "1-1",
    });
    expect(await listAwaitingFinishesForFamily(parent.familyId)).toEqual([
      expected(first, "First"),
      expected(second, "Second"),
    ]);
    expect(
      await getFinishState(foreign.parent.familyId, childId, first),
    ).toBeNull();
    expect(await getFinishState(parent.familyId, childId, blocked)).toEqual({
      kind: "unavailable",
    });
  });

  it("confirms an old entry, enables rating and does not write again on replay", async () => {
    const { parent, childId, bookId, input } = await pending();
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({
      kind: "awaiting",
      expectedEntryId: input.expectedEntryId,
      expectedWriteVersion: 0,
    });
    expect(await confirmFinish(parent, input, null)).toEqual({
      ok: true,
      data: { state: "confirmed" },
    });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: true,
    });
    const entry = await shelves().findOne({ childId, bookId });
    expect(entry).toMatchObject({ category: "finished", writeVersion: 1 });
    expect(entry).not.toHaveProperty("previousCategory");
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
    expect(
      await getDb().collection("parentNotes").countDocuments({ childId }),
    ).toBe(0);
    expect(await listAwaitingFinishesForFamily(parent.familyId)).toEqual([]);
    const shelf = await getShelfForChild(childId);
    const book = shelf.categories
      .find((group) => group.category === "finished")
      ?.entries.find((entry) => entry.bookId === bookId);
    expect(book?.confirmed).toBe(true);
    expect(book?.actions).toContain("rate");
  });

  it("stores and flags a book note without replacing the profile recommendation signal", async () => {
    const { parent, childId, bookId, input } = await pending();
    await getDb()
      .collection("parentNotes")
      .insertOne({
        childId,
        text: "fantasy",
        flag: "none",
        savedAt: new Date("2026-10-01"),
      });
    const result = await confirmFinish(
      parent,
      { ...input, note: "mystery" },
      {
        state: "flagged",
        passages: [{ start: 0, end: 7, category: "fixture" }],
        version: "test",
      },
    );
    expect(result).toMatchObject({ ok: true });
    expect(await getFinishNote(parent.familyId, childId, bookId)).toBe(
      "mystery",
    );
    expect(await listLatestNoteInterestKeys(childId)).toEqual(["fantasy"]);
    expect(
      await getDb().collection("noteFlags").findOne({ childId }),
    ).toMatchObject({ status: "open" });
    expect(
      await getDb()
        .collection("auditLog")
        .findOne({ childId, event: "parent-note-flagged" }),
    ).not.toBeNull();
  });

  it("keeps the book note when the configured screening cannot run", async () => {
    const { parent, childId, bookId, input } = await pending();
    expect(
      await confirmFinish(
        parent,
        { ...input, note: "Try more sea stories" },
        null,
      ),
    ).toMatchObject({ ok: true });
    expect(
      await getDb().collection("parentNotes").findOne({ childId, bookId }),
    ).toMatchObject({ flag: "check_not_run" });
    expect(
      await getDb().collection("noteFlags").countDocuments({ childId }),
    ).toBe(0);
  });

  it("refuses another family's parent and an out-and-back stale snapshot", async () => {
    const { parent, childId, bookId, input } = await pending();
    const foreign = await family();
    expect(await confirmFinish(foreign.parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
    await shelves().updateOne(
      { childId, bookId },
      { $set: { writeVersion: 2 } },
    );
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId }),
    ).toBe(0);
  });

  it("refuses a consent revocation and a book set to draft before save", async () => {
    const { parent, childId, bookId, input } = await pending();
    const consent = getDb().collection("consentRecords");
    const familyKey = { familyId: new ObjectId(parent.familyId) };
    await consent.updateOne(familyKey, { $set: { revokedAt: new Date() } });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    await consent.updateOne(familyKey, { $unset: { revokedAt: "" } });
    await getDb()
      .collection<{ _id: string }>("books")
      .updateOne({ _id: bookId }, { $set: { status: "draft" } });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "BOOK_NOT_AVAILABLE" },
    });
    expect(await shelves().findOne({ childId, bookId })).not.toHaveProperty(
      "writeVersion",
    );
  });

  it("authorization: a Sub Parent can confirm a family child's book", async () => {
    const { parent, childId, bookId, input } = await pending();
    const sub = {
      ...(await insertParent({
        parentRole: "sub",
        familyId: new ObjectId(parent.familyId),
      })),
      parentRole: "sub" as const,
    };

    expect(await confirmFinish(sub, input, null)).toEqual({
      ok: true,
      data: { state: "confirmed" },
    });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .findOne({ childId, bookId }),
    ).toMatchObject({ confirmedByParentId: new ObjectId(sub.userId) });
  });

  it("race: two parents confirm once and only the winner's note is stored", async () => {
    const { parent, childId, bookId, input } = await pending();
    const sub = {
      ...(await insertParent({
        parentRole: "sub",
        familyId: new ObjectId(parent.familyId),
      })),
      parentRole: "sub" as const,
    };
    const parents = [parent, sub] as const;
    const notes = ["Main parent's private note", "Sub parent's private note"];

    const results = await Promise.all(
      parents.map((who, index) =>
        confirmFinish(
          who,
          {
            ...input,
            attemptId: new ObjectId().toHexString(),
            note: notes[index],
          },
          null,
        ),
      ),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toMatchObject({
      ok: false,
      error: { code: "FINISH_ALREADY_DECIDED" },
    });
    const winner = results[0]?.ok ? 0 : 1;
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
    expect(
      await getDb().collection("parentNotes").findOne({ childId, bookId }),
    ).toMatchObject({ text: notes[winner] });
    expect(
      await getDb()
        .collection("parentNotes")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
    expect(
      await getDb()
        .collection("finishConfirmations")
        .findOne({ childId, bookId }),
    ).toMatchObject({
      confirmedByParentId: new ObjectId(parents[winner].userId),
    });
  });

  it("race: one parent with different attempt IDs confirms only once", async () => {
    const { parent, childId, bookId, input } = await pending();
    const notes = ["First attempt's note", "Second attempt's note"];
    const attempts = [
      new ObjectId().toHexString(),
      new ObjectId().toHexString(),
    ];

    const results = await Promise.all(
      attempts.map((attemptId, index) =>
        confirmFinish(
          parent,
          { ...input, attemptId, note: notes[index] },
          null,
        ),
      ),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toMatchObject({
      ok: false,
      error: { code: "FINISH_ALREADY_DECIDED" },
    });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
    expect(
      await getDb()
        .collection("parentNotes")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
    const winner = results[0]?.ok ? 0 : 1;
    expect(
      await getDb().collection("parentNotes").findOne({ childId, bookId }),
    ).toMatchObject({ text: notes[winner] });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .distinct("_id", { childId, bookId }),
    ).toHaveLength(1);
  });

  it("does not confirm a new shelf entry after the original entry was removed", async () => {
    const { parent, childId, bookId, input } = await pending();
    await shelves().deleteOne({ childId, bookId });
    expect(await getFinishState(parent.familyId, childId, bookId)).toEqual({
      kind: "not-waiting",
      category: undefined,
    });
    await insertShelfEntry(childId, bookId, "finished");
    const replacement = await shelves().findOne({ childId, bookId });
    expect(replacement?._id.toHexString()).not.toBe(input.expectedEntryId);
    await expect(confirmFinish(parent, input, null)).resolves.toMatchObject({
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(await shelves().findOne({ childId, bookId })).toEqual(replacement);
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId }),
    ).toBe(0);
  });

  it("refuses a confirmation when the child's concurrent retraction commits first", async () => {
    const { parent, childId, bookId, input } = await pending();
    const gate = pauseShelfTransaction(childId);
    const confirmation = confirmFinish(
      parent,
      { ...input, note: "Stale note" },
      null,
    );
    try {
      await gate.reading;
      const child = {
        childId,
        userId: new ObjectId().toHexString(),
        sessionId: new ObjectId(),
      };
      await expect(
        moveShelfBook(child, {
          bookId,
          category: "readingNow",
          retractConfirmed: true,
        }),
      ).resolves.toMatchObject({ ok: true, data: { outcome: "moved" } });
    } finally {
      gate.proceed();
    }
    await expect(confirmation).resolves.toMatchObject({
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "readingNow",
      writeVersion: 1,
    });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId }),
    ).toBe(0);
    expect(
      await getDb().collection("parentNotes").countDocuments({ childId }),
    ).toBe(0);
  });

  it("preserves the Finished entry when confirmation wins a race with retraction", async () => {
    const { parent, childId, bookId, input } = await pending();
    const child = {
      childId,
      userId: new ObjectId().toHexString(),
      sessionId: new ObjectId(),
    };
    const gate = pauseShelfTransaction(childId);
    const retraction = moveShelfBook(child, {
      bookId,
      category: "readingNow",
      retractConfirmed: true,
    });
    try {
      await gate.reading;
      await expect(confirmFinish(parent, input, null)).resolves.toMatchObject({
        ok: true,
      });
    } finally {
      gate.proceed();
    }
    await expect(retraction).resolves.toMatchObject({
      error: { code: "FINISH_ALREADY_CONFIRMED" },
    });
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "finished",
      writeVersion: 1,
    });
    await expect(
      moveShelfBook(child, { bookId, category: "readingNow" }),
    ).resolves.toMatchObject({ ok: true, data: { outcome: "moved" } });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
  });

  it("race: child deletion wins or follows confirmation without leaving data", async () => {
    const { parent, childId, input } = await pending();

    const [deletion, confirmation] = await Promise.all([
      deleteChild(parent, childId),
      confirmFinish(parent, { ...input, note: "Deletion race note" }, null),
    ]);

    expect(deletion).toMatchObject({ ok: true });
    if (!confirmation.ok) {
      expect(confirmation).toMatchObject({
        error: { code: "CHILD_NOT_FOUND" },
      });
    }
    expect(
      await getDb()
        .collection("children")
        .findOne({ _id: childId as never }),
    ).toBeNull();
    for (const collection of [
      "shelfEntries",
      "finishConfirmations",
      "parentNotes",
      "noteFlags",
    ]) {
      expect(
        await getDb().collection(collection).countDocuments({ childId }),
      ).toBe(0);
    }
  });

  it("child shelf responses contain neither the note nor parent identity", async () => {
    const { parent, childId, input } = await pending();
    const parentName = "Private Caregiver Name";
    const note = "The child's private caregiver note";
    await getDb()
      .collection("users")
      .updateOne(
        { _id: new ObjectId(parent.userId) },
        { $set: { name: parentName } },
      );
    expect(await confirmFinish(parent, { ...input, note }, null)).toMatchObject(
      { ok: true },
    );

    const shelf = await getShelfForChild(childId);
    const serialized = JSON.stringify(shelf);

    expect(serialized).not.toContain(note);
    expect(serialized).not.toContain(parentName);
    expect(serialized).not.toContain(parent.userId);
    expect(serialized).not.toContain("confirmedByParentId");
    expect(serialized).not.toContain("parentName");
  });

  it("rolls back every write when each individual confirmation write fails", async () => {
    const writes = [
      { collection: "shelfEntries", method: "updateOne" },
      { collection: "finishConfirmations", method: "insertOne" },
      { collection: "parentNotes", method: "insertOne" },
      { collection: "noteFlags", method: "insertOne" },
      { collection: "auditLog", method: "insertOne" },
    ] as const;
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    for (const failure of writes) {
      await resetDatabase();
      const { parent, childId, input } = await pending();
      const before = await storedFinish(childId, parent.familyId);
      const originalInsert = Reflect.get(
        Collection.prototype,
        "insertOne",
      ) as Collection["insertOne"];
      const originalUpdate = Reflect.get(
        Collection.prototype,
        "updateOne",
      ) as Collection["updateOne"];
      const insert = vi.spyOn(Collection.prototype, "insertOne");
      const update = vi.spyOn(Collection.prototype, "updateOne");
      insert.mockImplementation(function (this: Collection, ...args) {
        if (
          failure.method === "insertOne" &&
          this.collectionName === failure.collection
        ) {
          return Promise.reject(
            new Error(`Injected ${failure.collection} insert failure`),
          );
        }
        return originalInsert.apply(this, args);
      });
      update.mockImplementation(function (this: Collection, ...args) {
        if (
          failure.method === "updateOne" &&
          this.collectionName === failure.collection
        ) {
          return Promise.reject(new Error("Injected shelf update failure"));
        }
        return originalUpdate.apply(this, args);
      });

      try {
        const result = await confirmFinish(
          parent,
          { ...input, note: "Rollback note" },
          flaggedScreening,
        );

        expect(result).toMatchObject({
          ok: false,
          error: { code: "SAVE_FAILED" },
        });
      } finally {
        insert.mockRestore();
        update.mockRestore();
      }

      expect(await storedFinish(childId, parent.familyId)).toEqual(before);
    }
    expect(consoleError).toHaveBeenCalledTimes(writes.length);
  });

  it("failure logs exclude note text, child nickname, and parent session ID", async () => {
    const { parent, input } = await pending();
    const note = "Highly private note text";
    const nickname = "Starfish";
    const sessionId = "private-parent-session-token";
    const originalInsert = Reflect.get(
      Collection.prototype,
      "insertOne",
    ) as Collection["insertOne"];
    const insert = vi.spyOn(Collection.prototype, "insertOne");
    insert.mockImplementation(function (this: Collection, ...args) {
      if (this.collectionName === "parentNotes") {
        return Promise.reject(
          new Error(`${note} ${nickname} ${parent.userId} ${sessionId}`),
        );
      }
      return originalInsert.apply(this, args);
    });
    const consoles = ["error", "warn", "info", "log"] as const;
    const spies = consoles.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );

    const result = await confirmFinish(
      parent,
      { ...input, note },
      flaggedScreening,
    );

    expect(result).toMatchObject({ ok: false, error: { code: "SAVE_FAILED" } });
    const output = spies.flatMap((spy) =>
      spy.mock.calls.map((args) => args.map(String).join(" ")),
    );
    expect(output.length).toBeGreaterThan(0);
    expect(output.join("\n")).toContain("confirmFinish");
    for (const secret of [note, nickname, parent.userId, sessionId]) {
      expect(output.join("\n")).not.toContain(secret);
    }
  });

  it("a refused duplicate does not log its rejected note or identifiers", async () => {
    const { parent, input } = await pending();
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: true,
    });
    const consoles = ["error", "warn", "info", "log"] as const;
    const spies = consoles.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const note = "Rejected private duplicate note";

    const result = await confirmFinish(
      parent,
      { ...input, attemptId: new ObjectId().toHexString(), note },
      null,
    );

    expect(result).toMatchObject({
      ok: false,
      error: { code: "FINISH_ALREADY_DECIDED" },
    });
    const output = spies.flatMap((spy) =>
      spy.mock.calls.map((args) => args.map(String).join(" ")),
    );
    expect(output.join("\n")).not.toContain(note);
    expect(output.join("\n")).not.toContain("Starfish");
    expect(output.join("\n")).not.toContain(parent.userId);
  });

  it("verifies an unknown commit using the attempt's own receipt", async () => {
    const { parent, input } = await pending();
    vi.mocked(withTransaction).mockImplementationOnce(async (work) => {
      await realDb.withTransaction(work);
      const error = new MongoError("test commit result");
      error.addErrorLabel("UnknownTransactionCommitResult");
      throw error;
    });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: true,
    });
    expect(
      await confirmFinish(
        parent,
        { ...input, attemptId: new ObjectId().toHexString() },
        null,
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "FINISH_ALREADY_DECIDED" },
    });
  });

  it("2a: an untouched request stays listed and confirmable as time passes", async () => {
    const { parent, childId, bookId, input } = await pending();
    setClock(() => new Date("2027-06-01T12:00:00Z"));

    expect(await listAwaitingFinishesForFamily(parent.familyId)).toEqual([
      expect.objectContaining({ childId, bookId }),
    ]);
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({ kind: "awaiting" });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: true,
    });
  });

  it("8a, unknown commit: another confirmation is FINISH_ALREADY_DECIDED, none is OUTCOME_UNKNOWN", async () => {
    const { parent, input } = await pending();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const unknownCommit = () =>
      vi.mocked(withTransaction).mockImplementationOnce(() => {
        const error = new MongoError("test commit result");
        error.addErrorLabel("UnknownTransactionCommitResult");
        return Promise.reject(error);
      });

    // The commit landed after the read-back, or never: no proof either way.
    unknownCommit();
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "OUTCOME_UNKNOWN" },
    });

    // Another tab's confirmation committed instead of this attempt's.
    let clock = new Date("2026-12-03T18:00:00Z").getTime();
    setClock(() => new Date((clock += 60_000)));
    expect(
      await confirmFinish(
        parent,
        { ...input, attemptId: new ObjectId().toHexString() },
        null,
      ),
    ).toMatchObject({ ok: true });
    unknownCommit();
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "FINISH_ALREADY_DECIDED" },
    });
  });

  it("1a, draft racing a decision: the return to draft first refuses the confirmation", async () => {
    const { parent, childId, bookId, input } = await pending();
    const books = getDb().collection<{ _id: string }>("books");
    const gate = pauseShelfTransaction(childId);
    const confirmation = confirmFinish(
      parent,
      { ...input, note: "Racing note" },
      null,
    );
    try {
      await gate.reading;
      await books.updateOne(
        { _id: bookId },
        { $set: { status: "draft" }, $inc: { writeVersion: 1 } },
      );
    } finally {
      gate.proceed();
    }

    await expect(confirmation).resolves.toMatchObject({
      error: { code: "BOOK_NOT_AVAILABLE" },
    });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId }),
    ).toBe(0);
    expect(
      await getDb().collection("parentNotes").countDocuments({ childId }),
    ).toBe(0);

    // The other order: the confirmation commits and the return to draft follows.
    await books.updateOne({ _id: bookId }, { $set: { status: "active" } });
    expect(
      await confirmFinish(
        parent,
        { ...(await freshFields(childId, bookId)) },
        null,
      ),
    ).toMatchObject({ ok: true });
    await books.updateOne({ _id: bookId }, { $set: { status: "draft" } });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId }),
    ).toBe(1);
  });
});

async function freshFields(childId: string, bookId: string) {
  const entry = await shelves().findOne({ childId, bookId });
  if (!entry) throw new Error("missing shelf entry");
  return {
    childId,
    bookId,
    expectedEntryId: entry._id.toHexString(),
    expectedWriteVersion: entry.writeVersion ?? 0,
    attemptId: new ObjectId().toHexString(),
  };
}
