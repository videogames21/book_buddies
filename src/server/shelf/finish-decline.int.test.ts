import { Collection, MongoError, ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../tests/fixtures/family";
import { insertShelfEntry } from "../../../tests/fixtures/shelf";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import { resetClock, setClock } from "@/server/lib/clock";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  createFinishDeclinedNoticeInTx,
  createRemovalNoticeInTx,
  findDeclineReceipt,
  peekUnseenChildNotices,
  readChildNoticesForParent,
} from "@/server/notification/child-notices";
import { getShelfForChild } from "./child-shelf";
import { confirmFinish, declineFinish, getFinishState } from "./finish";
import { moveShelfBook } from "./move-book";
import type { ShelfCategory, ShelfEntryDocument } from "./shelf-collections";

vi.mock("@/server/lib/db", async (load) => {
  const actual = await load<typeof import("@/server/lib/db")>();
  return { ...actual, withTransaction: vi.fn(actual.withTransaction) };
});

const realDb =
  await vi.importActual<typeof import("@/server/lib/db")>("@/server/lib/db");

const CHILD = "child-decline-receipt";
const OTHER_CHILD = "child-decline-other";
const majority = { readConcern: { level: "majority" as const } };

beforeEach(resetDatabase);
afterEach(() => {
  vi.restoreAllMocks();
  resetClock();
});

describe("finish-declined notice and its receipt (UC-SHLF-par-finish-book 4b)", () => {
  it("writes the notice with the attempt ID and the book only in the receipt", async () => {
    const noticeId = new ObjectId();
    await withTransaction((tx) =>
      createFinishDeclinedNoticeInTx(tx, CHILD, "book-a", noticeId),
    );

    expect(
      await getDb().collection("childNotices").findOne({ _id: noticeId }),
    ).toEqual({
      _id: noticeId,
      childId: CHILD,
      kind: "finish-declined",
      declinedBookId: "book-a",
      createdAt: expect.any(Date) as Date,
    });
    // The child's shelf names the declined book (UC-SHLF-kid-view-shelf 3d).
    expect(await peekUnseenChildNotices(CHILD)).toEqual([
      { id: noticeId.toHexString(), kind: "finish-declined", bookId: "book-a" },
    ]);
    expect(await findDeclineReceipt(CHILD, noticeId, majority)).toEqual({
      declinedBookId: "book-a",
    });
  });

  it("reads a receipt only within the child and the kind", async () => {
    const declined = new ObjectId();
    await withTransaction(async (tx) => {
      await createFinishDeclinedNoticeInTx(tx, OTHER_CHILD, "book-a", declined);
      await createRemovalNoticeInTx(tx, CHILD, "book-b");
    });
    const removal = await getDb()
      .collection("childNotices")
      .findOne({ childId: CHILD, kind: "book-removed" });

    expect(await findDeclineReceipt(CHILD, declined, majority)).toBeNull();
    expect(
      await withTransaction((tx) =>
        findDeclineReceipt(CHILD, declined, { session: tx }),
      ),
    ).toBeNull();
    expect(
      await findDeclineReceipt(CHILD, removal?._id as ObjectId, majority),
    ).toBeNull();
  });

  it("refuses a second notice with the same attempt ID", async () => {
    const noticeId = new ObjectId();
    await withTransaction((tx) =>
      createFinishDeclinedNoticeInTx(tx, CHILD, "book-a", noticeId),
    );

    await expect(
      withTransaction((tx) =>
        createFinishDeclinedNoticeInTx(tx, CHILD, "book-b", noticeId),
      ),
    ).rejects.toMatchObject({ code: 11000 });
    expect(await findDeclineReceipt(CHILD, noticeId, majority)).toEqual({
      declinedBookId: "book-a",
    });
  });
});

const shelves = () => getDb().collection<ShelfEntryDocument>("shelfEntries");
const notices = () => getDb().collection("childNotices");
const confirmationsOf = (childId: string) =>
  getDb().collection("finishConfirmations").find({ childId }).toArray();
const newAttempt = () => new ObjectId().toHexString();

async function family() {
  const parent = {
    ...(await insertParent({ parentRole: "main" })),
    parentRole: "main" as const,
  };
  await insertConsentRecord(parent, true);
  const childId = await insertChild(parent.familyId);
  return { parent, childId };
}

const childSession = (childId: string) => ({
  childId,
  userId: new ObjectId().toHexString(),
  sessionId: new ObjectId(),
});

/** An awaiting entry, and the decision form's fields as the page loaded them. */
async function awaiting(
  childId: string,
  title = "Moon Garden",
  previousCategory: Exclude<ShelfCategory, "finished"> | null = "wantToRead",
) {
  const bookId = await insertBook("active", title);
  await insertShelfEntry(childId, bookId, "finished");
  if (previousCategory) {
    await shelves().updateOne(
      { childId, bookId },
      { $set: { previousCategory } },
    );
  }
  return { bookId, input: await formFields(childId, bookId) };
}

async function formFields(childId: string, bookId: string) {
  const entry = await shelves().findOne({ childId, bookId });
  if (!entry) throw new Error("missing shelf fixture");
  return {
    childId,
    bookId,
    expectedEntryId: entry._id.toHexString(),
    expectedWriteVersion: entry.writeVersion ?? 0,
    attemptId: newAttempt(),
  };
}

async function pending() {
  const { parent, childId } = await family();
  const { bookId, input } = await awaiting(childId);
  return { parent, childId, bookId, input };
}

async function stored(childId: string, familyId: string) {
  const db = getDb();
  return {
    child: await db.collection("children").findOne({ _id: childId as never }),
    consent: await db
      .collection("consentRecords")
      .findOne({ familyId: new ObjectId(familyId) }),
    books: await db.collection("books").find().toArray(),
    entries: await db.collection("shelfEntries").find({ childId }).toArray(),
    confirmations: await confirmationsOf(childId),
    notices: await notices().find({ childId }).toArray(),
    notes: await db.collection("parentNotes").find({ childId }).toArray(),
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

// Establish the first command's snapshot before a second session commits.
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

describe("declineFinish (UC-SHLF-par-finish-book 4b)", () => {
  it("4b: moves the entry back, clears the awaiting state and writes one notice", async () => {
    const { parent, childId, bookId, input } = await pending();
    const at = new Date("2026-12-03T18:00:00Z");
    setClock(() => at);

    expect(await declineFinish(parent, input)).toEqual({
      ok: true,
      data: { state: "declined" },
    });

    const entry = await shelves().findOne({ childId, bookId });
    expect(entry).toMatchObject({
      category: "wantToRead",
      movedAt: at,
      writeVersion: 1,
    });
    expect(entry).not.toHaveProperty("previousCategory");
    expect(await notices().find({ childId }).toArray()).toEqual([
      {
        _id: new ObjectId(input.attemptId),
        childId,
        kind: "finish-declined",
        declinedBookId: bookId,
        createdAt: at,
      },
    ]);
    expect(await confirmationsOf(childId)).toEqual([]);
    expect(
      await getDb().collection("parentNotes").countDocuments({ childId }),
    ).toBe(0);
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({ kind: "not-waiting", category: "wantToRead" });

    // The child and the parent's data review see the notice without its receipt.
    const shelf = JSON.stringify(await getShelfForChild(childId));
    expect(shelf).toContain("finish-declined");
    expect(shelf).not.toContain("declinedBookId");
    expect(shelf).not.toContain(parent.userId);
    const review = await realDb.withTransaction((tx) =>
      readChildNoticesForParent(parent.familyId, childId, tx),
    );
    expect(review).toEqual([{ kind: "finish-declined", createdAt: at }]);
  });

  it("4b: an awaiting entry with no previous category goes to Reading Now", async () => {
    const { parent, childId } = await family();
    const { bookId, input } = await awaiting(childId, "No Past", null);

    expect(await declineFinish(parent, input)).toMatchObject({ ok: true });
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "readingNow",
    });
  });

  it("main, Sub Parent: a Sub Parent declines the same way", async () => {
    const { parent, childId, bookId, input } = await pending();
    const sub = {
      ...(await insertParent({
        parentRole: "sub",
        familyId: new ObjectId(parent.familyId),
      })),
      parentRole: "sub" as const,
    };

    expect(await declineFinish(sub, input)).toMatchObject({ ok: true });
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "wantToRead",
    });
  });

  it("8a: the same request sent twice moves once and writes one notice", async () => {
    const { parent, childId, bookId, input } = await pending();

    const results = await Promise.all([
      declineFinish(parent, input),
      declineFinish(parent, input),
    ]);

    expect(results).toEqual([
      { ok: true, data: { state: "declined" } },
      { ok: true, data: { state: "declined" } },
    ]);
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "wantToRead",
      writeVersion: 1,
    });
    expect(await notices().countDocuments({ childId })).toBe(1);
  });

  it("1a: an entry moved out of Finished or removed is not waiting", async () => {
    const { parent, childId, bookId, input } = await pending();
    await shelves().updateOne(
      { childId, bookId },
      { $set: { category: "readingNow" }, $inc: { writeVersion: 1 } },
    );
    expect(await declineFinish(parent, input)).toMatchObject({
      error: { code: "FINISH_NOT_WAITING" },
    });
    await shelves().deleteOne({ childId, bookId });
    const before = await stored(childId, parent.familyId);
    expect(await declineFinish(parent, input)).toMatchObject({
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
  });

  it("1a, out and back: a move out of Finished and back under a fixed clock is caught", async () => {
    const { parent, childId, bookId, input } = await pending();
    setClock(() => new Date("2026-12-03T18:00:00Z"));
    const child = childSession(childId);
    await expect(
      moveShelfBook(child, {
        bookId,
        category: "readingNow",
        retractConfirmed: true,
      }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      moveShelfBook(child, { bookId, category: "finished" }),
    ).resolves.toMatchObject({ ok: true });
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "finished",
    });
    const before = await stored(childId, parent.familyId);

    expect(await declineFinish(parent, input)).toMatchObject({
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
  });

  it("1a, removed and added back: the new entry is not the one the page saw", async () => {
    const { parent, childId, bookId, input } = await pending();
    await shelves().deleteOne({ childId, bookId });
    await insertShelfEntry(childId, bookId, "finished");
    const before = await stored(childId, parent.familyId);

    expect(await declineFinish(parent, input)).toMatchObject({
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
  });

  it("1a, draft or blocked book: refused with the entry left in Finished", async () => {
    for (const status of ["draft", "blocked"] as const) {
      await resetDatabase();
      const { parent, childId, bookId, input } = await pending();
      await getDb()
        .collection<{ _id: string }>("books")
        .updateOne({ _id: bookId }, { $set: { status } });
      const before = await stored(childId, parent.familyId);

      expect(await declineFinish(parent, input)).toMatchObject({
        error: { code: "BOOK_NOT_AVAILABLE" },
      });
      expect(await stored(childId, parent.familyId)).toEqual(before);
    }
  });

  it("2b: another family's parent gets CHILD_NOT_FOUND and nothing is locked or written", async () => {
    const { parent, childId, input } = await pending();
    const foreign = await family();
    const before = await stored(childId, parent.familyId);

    expect(await declineFinish(foreign.parent, input)).toMatchObject({
      error: { code: "CHILD_NOT_FOUND" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
  });

  it("8d: revoked consent refuses the decline and changes nothing", async () => {
    const { parent, childId, input } = await pending();
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(parent.familyId) },
        { $set: { revokedAt: new Date() } },
      );
    const before = await stored(childId, parent.familyId);

    expect(await declineFinish(parent, input)).toMatchObject({
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
  });

  it("3a, after a decline: the other parent's confirmation is not waiting", async () => {
    const { parent, childId, bookId, input } = await pending();
    const sub = {
      ...(await insertParent({
        parentRole: "sub",
        familyId: new ObjectId(parent.familyId),
      })),
      parentRole: "sub" as const,
    };
    expect(await declineFinish(parent, input)).toMatchObject({ ok: true });

    const result = await confirmFinish(
      sub,
      { ...input, attemptId: newAttempt(), note: "Sub parent's note" },
      null,
    );

    expect(result).toEqual({
      ok: false,
      error: {
        code: "FINISH_NOT_WAITING",
        message:
          "This book isn't waiting for a decision any more, so nothing was saved.",
      },
    });
    expect(await confirmationsOf(childId)).toEqual([]);
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({ kind: "not-waiting", category: "wantToRead" });
  });

  it("3a, decline after a lost confirm: the same attempt ID is refused", async () => {
    const { parent, childId, bookId, input } = await pending();
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: true,
    });
    const before = await stored(childId, parent.familyId);

    expect(await declineFinish(parent, input)).toMatchObject({
      error: { code: "FINISH_ALREADY_DECIDED" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "finished",
    });
  });

  it("3a, confirm and decline at once: exactly one decision stands", async () => {
    const { parent, childId, bookId, input } = await pending();
    const sub = {
      ...(await insertParent({
        parentRole: "sub",
        familyId: new ObjectId(parent.familyId),
      })),
      parentRole: "sub" as const,
    };

    const [confirmed, declined] = await Promise.all([
      confirmFinish(parent, { ...input, attemptId: newAttempt() }, null),
      declineFinish(sub, { ...input, attemptId: newAttempt() }),
    ]);

    expect([confirmed.ok, declined.ok].filter(Boolean)).toHaveLength(1);
    const entry = await shelves().findOne({ childId, bookId });
    if (confirmed.ok) {
      expect(declined).toMatchObject({
        error: { code: "FINISH_ALREADY_DECIDED" },
      });
      expect(entry).toMatchObject({ category: "finished" });
      expect(await confirmationsOf(childId)).toHaveLength(1);
      expect(await notices().countDocuments({ childId })).toBe(0);
    } else {
      expect(confirmed).toMatchObject({
        error: { code: "FINISH_NOT_WAITING" },
      });
      expect(entry).toMatchObject({ category: "wantToRead" });
      expect(await confirmationsOf(childId)).toEqual([]);
      expect(await notices().countDocuments({ childId })).toBe(1);
    }
  });

  it("1a, during the save: a child's move racing the decline leaves one outcome", async () => {
    const { parent, childId, bookId, input } = await pending();
    const gate = pauseShelfTransaction(childId);
    const decline = declineFinish(parent, input);
    try {
      await gate.reading;
      await expect(
        moveShelfBook(childSession(childId), {
          bookId,
          category: "maybeLater",
          retractConfirmed: true,
        }),
      ).resolves.toMatchObject({ ok: true });
    } finally {
      gate.proceed();
    }

    await expect(decline).resolves.toMatchObject({
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(await shelves().findOne({ childId, bookId })).toMatchObject({
      category: "maybeLater",
    });
    expect(await notices().countDocuments({ childId })).toBe(0);
  });

  it("4b, retry after a new request: the original decline is ok and changes nothing", async () => {
    const { parent, childId, bookId, input } = await pending();
    expect(await declineFinish(parent, input)).toMatchObject({ ok: true });
    await expect(
      moveShelfBook(childSession(childId), { bookId, category: "finished" }),
    ).resolves.toMatchObject({ ok: true });
    expect(
      await confirmFinish(parent, await formFields(childId, bookId), null),
    ).toMatchObject({ ok: true });
    const before = await stored(childId, parent.familyId);

    expect(await declineFinish(parent, input)).toEqual({
      ok: true,
      data: { state: "declined" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
  });

  it("4b, attempt replayed on another book: INVALID_INPUT, and a fresh page works", async () => {
    const { parent, childId } = await family();
    const a = await awaiting(childId, "Book A");
    const b = await awaiting(childId, "Book B");
    expect(await declineFinish(parent, a.input)).toMatchObject({ ok: true });
    const before = await stored(childId, parent.familyId);

    expect(
      await declineFinish(parent, { ...b.input, attemptId: a.input.attemptId }),
    ).toMatchObject({ error: { code: "INVALID_INPUT" } });
    expect(await stored(childId, parent.familyId)).toEqual(before);

    expect(await declineFinish(parent, b.input)).toMatchObject({ ok: true });
    expect(
      await shelves().findOne({ childId, bookId: b.bookId }),
    ).toMatchObject({ category: "wantToRead" });
  });

  it("3a, a confirm replaying another book's attempt ID is never ok", async () => {
    const { parent, childId } = await family();
    const a = await awaiting(childId, "Book A");
    const b = await awaiting(childId, "Book B");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await confirmFinish(parent, a.input, null)).toMatchObject({
      ok: true,
    });
    const before = await stored(childId, parent.familyId);

    const replay = await confirmFinish(
      parent,
      { ...b.input, attemptId: a.input.attemptId, note: "Replayed note" },
      null,
    );

    expect(replay.ok).toBe(false);
    expect(await stored(childId, parent.familyId)).toEqual(before);
  });

  it("4b and 3a, attempt ID held outside the child: an ordinary failed save", async () => {
    const { parent, childId, input } = await pending();
    const other = await family();
    const otherBook = await awaiting(other.childId, "Other");
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    expect(await declineFinish(other.parent, otherBook.input)).toMatchObject({
      ok: true,
    });
    const otherConfirm = await awaiting(other.childId, "Other confirmed");
    expect(
      await confirmFinish(other.parent, otherConfirm.input, null),
    ).toMatchObject({ ok: true });
    const finds = vi.spyOn(Collection.prototype, "findOne");
    const before = await stored(childId, parent.familyId);
    const otherBefore = await stored(other.childId, other.parent.familyId);

    const declined = await declineFinish(parent, {
      ...input,
      attemptId: otherBook.input.attemptId,
    });
    const confirmed = await confirmFinish(
      parent,
      { ...input, attemptId: otherConfirm.input.attemptId },
      null,
    );

    expect(declined).toMatchObject({
      ok: false,
      error: { code: "SAVE_FAILED", errorId: expect.any(String) as string },
    });
    expect(confirmed).toMatchObject({
      ok: false,
      error: { code: "SAVE_FAILED" },
    });
    expect(await stored(childId, parent.familyId)).toEqual(before);
    expect(await stored(other.childId, other.parent.familyId)).toEqual(
      otherBefore,
    );
    forceUnknownCommit(false);
    expect(
      await declineFinish(parent, {
        ...input,
        attemptId: otherBook.input.attemptId,
      }),
    ).toMatchObject({ error: { code: "OUTCOME_UNKNOWN" } });
    for (const [filter] of finds.mock.contexts.flatMap((context, index) =>
      ["childNotices", "finishConfirmations"].includes(
        (context as Collection).collectionName,
      )
        ? [finds.mock.calls[index] ?? []]
        : [],
    )) {
      expect(filter).toHaveProperty("childId", childId);
    }
    expect(consoleError).toHaveBeenCalled();
  });

  it("8a: when the entry update or the notice fails, nothing is left", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const writes = [
      { collection: "shelfEntries", method: "updateOne" },
      { collection: "childNotices", method: "insertOne" },
    ] as const;
    for (const failure of writes) {
      await resetDatabase();
      const { parent, childId, input } = await pending();
      const before = await stored(childId, parent.familyId);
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
          return Promise.reject(new Error("Injected notice failure"));
        }
        return originalInsert.apply(this, args);
      });
      update.mockImplementation(function (this: Collection, ...args) {
        if (
          failure.method === "updateOne" &&
          this.collectionName === failure.collection
        ) {
          return Promise.reject(new Error("Injected shelf failure"));
        }
        return originalUpdate.apply(this, args);
      });
      try {
        expect(await declineFinish(parent, input)).toMatchObject({
          ok: false,
          error: { code: "SAVE_FAILED", errorId: expect.any(String) as string },
        });
      } finally {
        insert.mockRestore();
        update.mockRestore();
      }
      expect(await stored(childId, parent.familyId)).toEqual(before);
    }
    expect(consoleError).toHaveBeenCalledTimes(writes.length);
  });

  it("8a, unknown commit: ok only when this attempt's own notice for this book exists", async () => {
    const { parent, childId, bookId, input } = await pending();
    vi.spyOn(console, "error").mockImplementation(() => {});

    // This attempt committed, and the clock moved on before the read-back.
    let clock = new Date("2026-12-03T18:00:00Z").getTime();
    setClock(() => new Date((clock += 60_000)));
    forceUnknownCommit(true);
    expect(await declineFinish(parent, input)).toEqual({
      ok: true,
      data: { state: "declined" },
    });
    expect(await notices().countDocuments({ childId })).toBe(1);

    // A confirmation of a later request does not prove this decline.
    await moveShelfBook(childSession(childId), {
      bookId,
      category: "finished",
    });
    const later = await formFields(childId, bookId);
    expect(await confirmFinish(parent, later, null)).toMatchObject({
      ok: true,
    });
    forceUnknownCommit(false);
    expect(
      await declineFinish(parent, { ...later, attemptId: newAttempt() }),
    ).toMatchObject({ error: { code: "OUTCOME_UNKNOWN" } });
  });

  it("8a, unknown commit: a child's move, or another book's notice, is OUTCOME_UNKNOWN", async () => {
    const { parent, childId } = await family();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const a = await awaiting(childId, "Book A");
    const b = await awaiting(childId, "Book B");
    await moveShelfBook(childSession(childId), {
      bookId: b.bookId,
      category: "readingNow",
      retractConfirmed: true,
    });
    forceUnknownCommit(false);
    expect(await declineFinish(parent, b.input)).toMatchObject({
      error: { code: "OUTCOME_UNKNOWN" },
    });

    expect(await declineFinish(parent, a.input)).toMatchObject({ ok: true });
    const c = await awaiting(childId, "Book C");
    forceUnknownCommit(false);
    expect(
      await declineFinish(parent, { ...c.input, attemptId: a.input.attemptId }),
    ).toMatchObject({ error: { code: "OUTCOME_UNKNOWN" } });
  });

  it("logging: a failed decline logs no nickname, note or session ID", async () => {
    const { parent, input } = await pending();
    const sessionId = "private-parent-session-token";
    const originalInsert = Reflect.get(
      Collection.prototype,
      "insertOne",
    ) as Collection["insertOne"];
    const insert = vi.spyOn(Collection.prototype, "insertOne");
    insert.mockImplementation(function (this: Collection, ...args) {
      if (this.collectionName === "childNotices") {
        return Promise.reject(
          new Error(`Starfish ${parent.userId} ${sessionId}`),
        );
      }
      return originalInsert.apply(this, args);
    });
    const spies = (["error", "warn", "info", "log"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );

    expect(await declineFinish(parent, input)).toMatchObject({
      error: { code: "SAVE_FAILED" },
    });

    const output = spies
      .flatMap((spy) =>
        spy.mock.calls.map((args) => args.map(String).join(" ")),
      )
      .join("\n");
    expect(output).toContain("declineFinish");
    for (const secret of ["Starfish", parent.userId, sessionId]) {
      expect(output).not.toContain(secret);
    }
  });
});
