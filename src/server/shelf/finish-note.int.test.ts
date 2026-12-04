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
  getCurrentFinishNoteId,
  getFinishNote,
  insertParentNote,
  listLatestNoteInterestKeys,
  readParentNotesForParent,
  replaceFinishNoteInTx,
} from "@/server/accounts-family/parent-notes";
import { getDb, withTransaction } from "@/server/lib/db";
import { insertNoteFlag } from "@/server/safety-flagging/note-flags";
import { getFinishState, saveFinishNote } from "./finish";

vi.mock("@/server/lib/db", async (load) => {
  const actual = await load<typeof import("@/server/lib/db")>();
  return { ...actual, withTransaction: vi.fn(actual.withTransaction) };
});

const realDb =
  await vi.importActual<typeof import("@/server/lib/db")>("@/server/lib/db");

const BOOK = "book-finish-note";
const OTHER_BOOK = "book-other-note";

async function family() {
  const parent = {
    ...(await insertParent({ parentRole: "main" })),
    parentRole: "main" as const,
  };
  await insertConsentRecord(parent, true);
  const childId = await insertChild(parent.familyId);
  return { parent, familyId: parent.familyId, childId };
}

const screening = {
  state: "flagged" as const,
  version: "test",
  passages: [{ start: 0, end: 7, category: "test" }],
};

const notes = () => getDb().collection("parentNotes");

beforeEach(resetDatabase);
afterEach(() => {
  vi.restoreAllMocks();
});

describe("finish note replacement (UC-SHLF-par-finish-book 4c, 8c)", () => {
  it("deletes an unflagged current note and leaves other books' and the profile note", async () => {
    const { familyId, childId } = await family();
    const [profile, current, other] = await withTransaction(async (tx) => [
      await insertParentNote(tx, childId, "fantasy", "none"),
      await insertParentNote(tx, childId, "Loved the dragons", "none", BOOK),
      await insertParentNote(tx, childId, "Try more", "none", OTHER_BOOK),
    ]);
    expect(await getCurrentFinishNoteId(childId, BOOK)).toEqual(current);

    await withTransaction((tx) => replaceFinishNoteInTx(tx, childId, BOOK));

    expect(await notes().findOne({ _id: current })).toBeNull();
    expect(await notes().findOne({ _id: profile })).not.toBeNull();
    expect(await notes().findOne({ _id: other })).not.toBeNull();
    expect(await getFinishNote(familyId, childId, BOOK)).toBeNull();
    expect(await getCurrentFinishNoteId(childId, BOOK)).toBeNull();
  });

  it("keeps a flagged current note with supersededAt and its flag untouched", async () => {
    const { familyId, childId } = await family();
    const { flagged, flagId } = await withTransaction(async (tx) => {
      const noteId = await insertParentNote(
        tx,
        childId,
        "flagged text",
        "flagged",
        BOOK,
      );
      return {
        flagged: noteId,
        flagId: await insertNoteFlag(tx, noteId, childId, screening),
      };
    });
    const flag = await getDb().collection("noteFlags").findOne({ _id: flagId });

    await withTransaction(async (tx) => {
      await replaceFinishNoteInTx(tx, childId, BOOK);
      await insertParentNote(tx, childId, "new text", "none", BOOK);
    });

    expect(await notes().findOne({ _id: flagged })).toMatchObject({
      text: "flagged text",
      flag: "flagged",
      supersededAt: expect.any(Date) as Date,
    });
    expect(await getFinishNote(familyId, childId, BOOK)).toBe("new text");
    expect(await getCurrentFinishNoteId(childId, BOOK)).not.toEqual(flagged);
    expect(flag).toMatchObject({ status: "open" });
    expect(
      await getDb().collection("noteFlags").findOne({ _id: flagId }),
    ).toEqual(flag);

    // A later edit leaves the superseded note as it was.
    await withTransaction((tx) => replaceFinishNoteInTx(tx, childId, BOOK));
    expect(await notes().countDocuments({ childId, bookId: BOOK })).toBe(1);
    expect(await getCurrentFinishNoteId(childId, BOOK)).toBeNull();
  });

  it("writes nothing if the transaction aborts", async () => {
    const { childId } = await family();
    const current = await withTransaction((tx) =>
      insertParentNote(tx, childId, "kept", "none", BOOK),
    );

    await expect(
      withTransaction(async (tx) => {
        await replaceFinishNoteInTx(tx, childId, BOOK);
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");

    expect(await getCurrentFinishNoteId(childId, BOOK)).toEqual(current);
  });
});

/** A confirmed book with a current note, as UC-SHLF-par-finish-book 4c starts. */
async function confirmed(note: string | null = "First note") {
  const { parent, childId } = await family();
  const bookId = await insertBook("active", "Moon Garden");
  await insertShelfEntry(childId, bookId, "finished");
  await insertFinishConfirmation(childId, bookId);
  const noteId = note
    ? await withTransaction((tx) =>
        insertParentNote(tx, childId, note, "none", bookId),
      )
    : null;
  return { parent, childId, bookId, noteId };
}

async function stored(childId: string) {
  const db = getDb();
  return {
    entries: await db.collection("shelfEntries").find({ childId }).toArray(),
    confirmations: await db
      .collection("finishConfirmations")
      .find({ childId })
      .toArray(),
    notes: await notes().find({ childId }).toArray(),
    flags: await db.collection("noteFlags").find({ childId }).toArray(),
    audit: await db.collection("auditLog").find({ childId }).toArray(),
  };
}

function forceUnknownCommit(commit: boolean) {
  vi.mocked(withTransaction).mockImplementationOnce(async (work) => {
    if (commit) await realDb.withTransaction(work);
    const error = new MongoError("test commit result");
    error.addErrorLabel("UnknownTransactionCommitResult");
    throw error;
  });
}

describe("saveFinishNote (UC-SHLF-par-finish-book 4c)", () => {
  it("4c: replaces the note and leaves the confirmation and the entry alone", async () => {
    const { parent, childId, bookId, noteId } = await confirmed();
    const before = await stored(childId);

    expect(
      await saveFinishNote(
        parent,
        { childId, bookId, note: "Second note" },
        null,
      ),
    ).toEqual({ ok: true, data: { saved: true } });

    const after = await stored(childId);
    expect(after.confirmations).toEqual(before.confirmations);
    expect(after.entries).toEqual(before.entries);
    expect(await notes().findOne({ _id: noteId as ObjectId })).toBeNull();
    expect(after.notes).toEqual([
      expect.objectContaining({
        bookId,
        text: "Second note",
        flag: "check_not_run",
      }),
    ]);
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({ kind: "confirmed", note: "Second note" });
  });

  it("4c: adds a note where none was, and clearing deletes it", async () => {
    const { parent, childId, bookId } = await confirmed(null);

    expect(
      await saveFinishNote(parent, { childId, bookId, note: "Added" }, null),
    ).toMatchObject({ ok: true });
    expect(await getFinishNote(parent.familyId, childId, bookId)).toBe("Added");

    expect(await saveFinishNote(parent, { childId, bookId }, null)).toEqual({
      ok: true,
      data: { saved: true },
    });
    expect(await notes().countDocuments({ childId })).toBe(0);
  });

  it("4c: works in any category and after the entry was removed from the shelf", async () => {
    const { parent, childId, bookId } = await confirmed();
    const shelf = getDb().collection("shelfEntries");
    await shelf.updateOne(
      { childId, bookId },
      { $set: { category: "maybeLater" } },
    );
    expect(
      await saveFinishNote(parent, { childId, bookId, note: "Moved" }, null),
    ).toMatchObject({ ok: true });

    await shelf.deleteOne({ childId, bookId });
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({ kind: "confirmed", note: "Moved" });
    expect(
      await saveFinishNote(parent, { childId, bookId, note: "Removed" }, null),
    ).toMatchObject({ ok: true });
    expect(await getFinishNote(parent.familyId, childId, bookId)).toBe(
      "Removed",
    );
  });

  it("4c: a book with no confirmation is FINISH_NOT_CONFIRMED and nothing is written", async () => {
    const { parent, childId } = await family();
    const bookId = await insertBook("active", "Waiting");
    await insertShelfEntry(childId, bookId, "finished");
    const before = await stored(childId);

    expect(
      await saveFinishNote(
        parent,
        { childId, bookId, note: "Too early" },
        null,
      ),
    ).toMatchObject({ ok: false, error: { code: "FINISH_NOT_CONFIRMED" } });
    expect(await stored(childId)).toEqual(before);
  });

  it("4c, blocked or draft book: the page shows it unavailable and the save is refused", async () => {
    for (const status of ["blocked", "draft"] as const) {
      await resetDatabase();
      const { parent, childId, bookId } = await confirmed();
      await getDb()
        .collection<{ _id: string }>("books")
        .updateOne({ _id: bookId }, { $set: { status } });
      const before = await stored(childId);

      expect(await getFinishState(parent.familyId, childId, bookId)).toEqual({
        kind: "unavailable",
      });
      expect(
        await saveFinishNote(parent, { childId, bookId, note: "Stale" }, null),
      ).toMatchObject({
        ok: false,
        error: {
          code: "BOOK_NOT_AVAILABLE",
          message:
            "This book isn't available right now, so your note wasn't saved.",
        },
      });
      expect(await stored(childId)).toEqual(before);
    }
  });

  it("4c, block racing a note save: either the block or the save comes first, never half", async () => {
    const { parent, childId, bookId } = await confirmed();
    const books = getDb().collection<{ _id: string }>("books");
    const reading = Promise.withResolvers<undefined>();
    const proceed = Promise.withResolvers<undefined>();
    let paused = false;
    vi.mocked(withTransaction).mockImplementationOnce((work) =>
      realDb.withTransaction(async (tx) => {
        if (!paused) {
          paused = true;
          await books.findOne({ _id: bookId }, { session: tx });
          reading.resolve(undefined);
          await proceed.promise;
        }
        return work(tx);
      }),
    );
    const save = saveFinishNote(
      parent,
      { childId, bookId, note: "Racing" },
      null,
    );
    await reading.promise;
    await books.updateOne(
      { _id: bookId },
      { $set: { status: "blocked" }, $inc: { writeVersion: 1 } },
    );
    proceed.resolve(undefined);

    await expect(save).resolves.toMatchObject({
      error: { code: "BOOK_NOT_AVAILABLE" },
    });
    expect(await getFinishNote(parent.familyId, childId, bookId)).toBe(
      "First note",
    );

    // The other order: the save commits, then the block proceeds and keeps the note.
    await books.updateOne({ _id: bookId }, { $set: { status: "active" } });
    expect(
      await saveFinishNote(
        parent,
        { childId, bookId, note: "Saved first" },
        null,
      ),
    ).toMatchObject({ ok: true });
    await books.updateOne({ _id: bookId }, { $set: { status: "blocked" } });
    expect(
      await notes().findOne({ childId, bookId, text: "Saved first" }),
    ).not.toBeNull();
  });

  it("8c: editing a flagged note keeps it with its open flag, and the new note is screened", async () => {
    const { parent, childId } = await family();
    const bookId = await insertBook("active", "Flagged");
    await insertFinishConfirmation(childId, bookId);
    const { flagged, flagId } = await withTransaction(async (tx) => {
      const noteId = await insertParentNote(
        tx,
        childId,
        "flagged text",
        "flagged",
        bookId,
      );
      return {
        flagged: noteId,
        flagId: await insertNoteFlag(tx, noteId, childId, screening),
      };
    });

    expect(
      await saveFinishNote(
        parent,
        { childId, bookId, note: "flagged again" },
        screening,
      ),
    ).toMatchObject({ ok: true });

    expect(await notes().findOne({ _id: flagged })).toMatchObject({
      supersededAt: expect.any(Date) as Date,
    });
    expect(
      await getDb().collection("noteFlags").findOne({ _id: flagId }),
    ).toMatchObject({ status: "open" });
    const current = await getCurrentFinishNoteId(childId, bookId);
    expect(await notes().findOne({ _id: current as ObjectId })).toMatchObject({
      text: "flagged again",
      flag: "flagged",
    });
    expect(
      await getDb()
        .collection("noteFlags")
        .countDocuments({ childId, noteId: current as ObjectId }),
    ).toBe(1);
    const audit = await getDb()
      .collection("auditLog")
      .find({ childId, event: "parent-note-flagged" })
      .toArray();
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain("flagged again");
  });

  it("7a: when screening could not run, the note is saved check_not_run with no flag", async () => {
    const { parent, childId, bookId } = await confirmed();

    expect(
      await saveFinishNote(
        parent,
        { childId, bookId, note: "Unscreened" },
        null,
      ),
    ).toMatchObject({ ok: true });
    expect(await notes().findOne({ childId, bookId })).toMatchObject({
      flag: "check_not_run",
    });
    expect(
      await getDb().collection("noteFlags").countDocuments({ childId }),
    ).toBe(0);
  });

  it("2b and 8d: another family, or revoked consent, changes nothing", async () => {
    const { parent, childId, bookId } = await confirmed();
    const foreign = await family();
    const before = await stored(childId);

    expect(
      await saveFinishNote(
        foreign.parent,
        { childId, bookId, note: "Foreign" },
        null,
      ),
    ).toMatchObject({ error: { code: "CHILD_NOT_FOUND" } });
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(parent.familyId) },
        { $set: { revokedAt: new Date() } },
      );
    expect(
      await saveFinishNote(parent, { childId, bookId, note: "Revoked" }, null),
    ).toMatchObject({ error: { code: "CONSENT_NOT_CONFIRMED" } });
    expect(await stored(childId)).toEqual(before);
  });

  it("two parents editing at once: one current note remains, the later save's", async () => {
    const { parent, childId, bookId } = await confirmed();
    const sub = {
      ...(await insertParent({
        parentRole: "sub",
        familyId: new ObjectId(parent.familyId),
      })),
      parentRole: "sub" as const,
    };

    const results = await Promise.all([
      saveFinishNote(parent, { childId, bookId, note: "Main's edit" }, null),
      saveFinishNote(sub, { childId, bookId, note: "Sub's edit" }, null),
    ]);

    expect(results.every((result) => result.ok)).toBe(true);
    expect(
      await notes().countDocuments({
        childId,
        bookId,
        supersededAt: { $exists: false },
      }),
    ).toBe(1);
    expect(["Main's edit", "Sub's edit"]).toContain(
      await getFinishNote(parent.familyId, childId, bookId),
    );
  });

  it("8a: when any write fails, nothing is left and the result is SAVE_FAILED", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    for (const failing of ["parentNotes", "noteFlags", "auditLog"]) {
      await resetDatabase();
      const { parent, childId, bookId } = await confirmed();
      const before = await stored(childId);
      const originalInsert = Reflect.get(
        Collection.prototype,
        "insertOne",
      ) as Collection["insertOne"];
      const insert = vi.spyOn(Collection.prototype, "insertOne");
      insert.mockImplementation(function (this: Collection, ...args) {
        if (this.collectionName === failing) {
          return Promise.reject(new Error("Injected note failure"));
        }
        return originalInsert.apply(this, args);
      });
      try {
        expect(
          await saveFinishNote(
            parent,
            { childId, bookId, note: "Lost note" },
            screening,
          ),
        ).toMatchObject({ ok: false, error: { code: "SAVE_FAILED" } });
      } finally {
        insert.mockRestore();
      }
      expect(await stored(childId)).toEqual(before);
    }
    expect(consoleError).toHaveBeenCalledTimes(3);
  });

  it("8a, unknown commit: ok only for this attempt's own note, or for a clear that left none", async () => {
    const { parent, childId, bookId } = await confirmed();
    vi.spyOn(console, "error").mockImplementation(() => {});

    forceUnknownCommit(true);
    expect(
      await saveFinishNote(parent, { childId, bookId, note: "Mine" }, null),
    ).toEqual({ ok: true, data: { saved: true } });

    // The commit did not land: the current note is not this attempt's.
    forceUnknownCommit(false);
    expect(
      await saveFinishNote(parent, { childId, bookId, note: "Lost" }, null),
    ).toMatchObject({ error: { code: "OUTCOME_UNKNOWN" } });
    forceUnknownCommit(false);
    expect(
      await saveFinishNote(parent, { childId, bookId }, null),
    ).toMatchObject({ error: { code: "OUTCOME_UNKNOWN" } });

    forceUnknownCommit(true);
    expect(await saveFinishNote(parent, { childId, bookId }, null)).toEqual({
      ok: true,
      data: { saved: true },
    });
  });

  it("8a, unknown commit after a rerun: only the last run's note counts", async () => {
    const { parent, childId, bookId } = await confirmed();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(withTransaction).mockImplementationOnce(async (work) => {
      // The first run's writes are rolled back, as a transient error would.
      await realDb
        .withTransaction(async (tx) => {
          await work(tx);
          throw new Error("rolled back first run");
        })
        .catch(() => undefined);
      await realDb.withTransaction(work);
      const error = new MongoError("test commit result");
      error.addErrorLabel("UnknownTransactionCommitResult");
      throw error;
    });

    expect(
      await saveFinishNote(parent, { childId, bookId, note: "Rerun" }, null),
    ).toEqual({ ok: true, data: { saved: true } });
    expect(
      await notes().countDocuments({ childId, bookId, text: "Rerun" }),
    ).toBe(1);
  });

  it("logging: a failed note edit logs no note text, nickname or session ID", async () => {
    const { parent, childId, bookId } = await confirmed();
    const note = "Highly private edited note";
    const sessionId = "private-parent-session-token";
    const originalInsert = Reflect.get(
      Collection.prototype,
      "insertOne",
    ) as Collection["insertOne"];
    vi.spyOn(Collection.prototype, "insertOne").mockImplementation(function (
      this: Collection,
      ...args
    ) {
      if (this.collectionName === "parentNotes") {
        return Promise.reject(
          new Error(`${note} Starfish ${parent.userId} ${sessionId}`),
        );
      }
      return originalInsert.apply(this, args);
    });
    const spies = (["error", "warn", "info", "log"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );

    expect(
      await saveFinishNote(parent, { childId, bookId, note }, null),
    ).toMatchObject({ error: { code: "SAVE_FAILED" } });

    const output = spies
      .flatMap((spy) =>
        spy.mock.calls.map((args) => args.map(String).join(" ")),
      )
      .join("\n");
    expect(output).toContain("saveFinishNote");
    for (const secret of [note, "Starfish", parent.userId, sessionId]) {
      expect(output).not.toContain(secret);
    }
  });
});

describe("finish notes elsewhere (OI-76, UC-PAR-review-child-data)", () => {
  it("recommender: only the profile note counts, and finish notes alone give none", async () => {
    const { childId } = await family();
    await withTransaction((tx) =>
      insertParentNote(tx, childId, "mystery", "none", BOOK),
    );
    expect(await listLatestNoteInterestKeys(childId)).toEqual([]);

    await notes().insertOne({
      childId,
      text: "fantasy",
      flag: "none",
      savedAt: new Date("2026-10-01"),
    });
    expect(await listLatestNoteInterestKeys(childId)).toEqual(["fantasy"]);
  });

  it("review of child data: the profile, current and superseded notes, and no other family's", async () => {
    const { familyId, childId } = await family();
    const foreign = await family();
    await withTransaction(async (tx) => {
      await insertParentNote(tx, childId, "profile", "none");
      await insertParentNote(tx, childId, "flagged text", "flagged", BOOK);
      await replaceFinishNoteInTx(tx, childId, BOOK);
      await insertParentNote(tx, childId, "current", "none", BOOK);
      await insertParentNote(tx, foreign.childId, "foreign", "none", BOOK);
    });

    const review = await realDb.withTransaction((tx) =>
      readParentNotesForParent(familyId, childId, tx),
    );

    expect(review).toHaveLength(3);
    expect(review).toEqual(
      expect.arrayContaining([
        expect.not.objectContaining({ bookId: expect.anything() as unknown }),
        expect.objectContaining({
          text: "flagged text",
          bookId: BOOK,
          supersededAt: expect.any(Date) as Date,
        }),
        expect.objectContaining({ text: "current", bookId: BOOK }),
      ]),
    );
    expect(JSON.stringify(review)).not.toContain("foreign");
    expect(
      await realDb.withTransaction((tx) =>
        readParentNotesForParent(foreign.familyId, childId, tx),
      ),
    ).toEqual([]);
  });
});
