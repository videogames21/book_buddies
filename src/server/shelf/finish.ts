import "server-only";
import {
  MongoError,
  MongoErrorLabel,
  MongoServerError,
  ObjectId,
} from "mongodb";
import {
  getChildForFamily,
  listChildrenForFamily,
  lockChildForWrite,
} from "@/server/accounts-family/child-accounts";
import { lockConsentForWrite } from "@/server/accounts-family/families";
import {
  getCurrentFinishNoteId,
  getFinishNote,
  insertParentNote,
  replaceFinishNoteInTx,
  type NoteState,
} from "@/server/accounts-family/parent-notes";
import type { AvatarKey } from "@/server/accounts-family/avatars";
import { appendNoteFlagAudit } from "@/server/audit/audit-log";
import {
  getBooksForShelf,
  lockActiveBookForWrite,
} from "@/server/catalog/books";
import type { ParentSession } from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { now } from "@/server/lib/clock";
import { getDb, withTransaction } from "@/server/lib/db";
import { logUnexpectedError } from "@/server/lib/log";
import {
  createFinishDeclinedNoticeInTx,
  findDeclineReceipt,
} from "@/server/notification/child-notices";
import { insertNoteFlag } from "@/server/safety-flagging/note-flags";
import type { ScreenResult } from "@/server/safety-flagging/screen-note";
import {
  FINISH_CONFIRMATIONS,
  SHELF_ENTRIES,
  type FinishConfirmationDocument,
  type ShelfCategory,
  type ShelfEntryDocument,
} from "./shelf-collections";

export function finishNoteState(screening: ScreenResult | null): NoteState {
  return screening?.state ?? "check_not_run";
}

export type AwaitingFinish = {
  childId: string;
  nickname: string;
  avatar: AvatarKey;
  bookId: string;
  title: string;
};

const entries = () => getDb().collection<ShelfEntryDocument>(SHELF_ENTRIES);
const confirmations = () =>
  getDb().collection<FinishConfirmationDocument>(FINISH_CONFIRMATIONS);

/** UC-SHLF-par-finish-book step 1. The family child IDs scope both shelf reads. */
export async function listAwaitingFinishesForFamily(
  familyId: string,
): Promise<AwaitingFinish[]> {
  const children = await listChildrenForFamily(familyId);
  if (children.length === 0) return [];
  const childrenById = new Map(children.map((child) => [child._id, child]));
  const finished = await entries()
    .find({ childId: { $in: [...childrenById.keys()] }, category: "finished" })
    .sort({ movedAt: 1, _id: 1 })
    .toArray();
  if (finished.length === 0) return [];

  const [confirmed, books] = await Promise.all([
    confirmations()
      .find({
        childId: { $in: [...childrenById.keys()] },
        bookId: { $in: finished.map((entry) => entry.bookId) },
      })
      .project<Pick<FinishConfirmationDocument, "childId" | "bookId">>({
        _id: 0,
        childId: 1,
        bookId: 1,
      })
      .toArray(),
    getBooksForShelf(finished.map((entry) => entry.bookId)),
  ]);
  const confirmedKeys = new Set(
    confirmed.map(({ childId, bookId }) => JSON.stringify([childId, bookId])),
  );
  const titles = new Map(books.map(({ id, title }) => [id, title]));
  return finished.flatMap(({ childId, bookId }) => {
    const child = childrenById.get(childId);
    const title = titles.get(bookId);
    if (
      !child ||
      title === undefined ||
      confirmedKeys.has(JSON.stringify([childId, bookId]))
    ) {
      return [];
    }
    return [
      {
        childId,
        bookId,
        title,
        nickname: child.nickname,
        avatar: child.avatar,
      },
    ];
  });
}

export type FinishState =
  | { kind: "not-waiting"; category?: ShelfCategory }
  | { kind: "unavailable" }
  | ({ kind: "confirmed"; note: string | null } & AwaitingFinish)
  | ({
      kind: "awaiting";
      expectedEntryId: string;
      expectedWriteVersion: number;
    } & AwaitingFinish);

export async function getFinishState(
  familyId: string,
  childId: string,
  bookId: string,
): Promise<FinishState | null> {
  const child = await getChildForFamily(familyId, childId);
  if (!child) return null;
  const [entry, confirmation, books] = await Promise.all([
    entries().findOne({ childId, bookId }),
    confirmations().findOne({ childId, bookId }, { projection: { _id: 1 } }),
    getBooksForShelf([bookId]),
  ]);
  const book = books.at(0);
  if (!book) return entry || confirmation ? { kind: "unavailable" } : null;
  const card = {
    childId,
    bookId,
    title: book.title,
    nickname: child.nickname,
    avatar: child.avatar,
  };
  if (confirmation) {
    return {
      ...card,
      kind: "confirmed",
      note: await getFinishNote(familyId, childId, bookId),
    };
  }
  if (entry?.category !== "finished")
    return { kind: "not-waiting", category: entry?.category };
  return {
    ...card,
    kind: "awaiting",
    expectedEntryId: entry._id.toHexString(),
    expectedWriteVersion: entry.writeVersion ?? 0,
  };
}

export type FinishInput = {
  childId: string;
  bookId: string;
  expectedEntryId: string;
  expectedWriteVersion: number;
  attemptId: string;
  note?: string;
};

const MESSAGES = {
  CHILD_NOT_FOUND: "We couldn't find that child.",
  BOOK_NOT_AVAILABLE:
    "This book isn't available right now, so nothing was saved.",
  CONSENT_NOT_CONFIRMED: "We couldn't save that right now.",
  FINISH_NOT_WAITING:
    "This book isn't waiting for a decision any more, so nothing was saved.",
  FINISH_ALREADY_DECIDED: "This book's finish was already confirmed.",
  SAVE_FAILED: "We couldn't save that. Nothing was saved.",
  OUTCOME_UNKNOWN: "We couldn't confirm whether that was saved.",
  // A decline replaying another book's attempt ID (design/shlf.md, step 4 of
  // declineFinish). The page makes a new ID for every render.
  INVALID_INPUT: "Reload the page before deciding on this book.",
};

export type FinishErrorCode = keyof typeof MESSAGES;
type FinishResult = ActionResult<{ state: "confirmed" }, FinishErrorCode>;

class Refusal extends Error {
  constructor(readonly code: FinishErrorCode) {
    super(code);
  }
}

export async function confirmFinish(
  parent: ParentSession,
  input: FinishInput,
  screening: ScreenResult | null,
): Promise<FinishResult> {
  const {
    childId,
    bookId,
    expectedEntryId,
    expectedWriteVersion,
    attemptId,
    note,
  } = input;
  const key = { childId, bookId };
  const confirmationId = new ObjectId(attemptId);
  const confirmed = () => ok({ state: "confirmed" as const });
  try {
    return await withTransaction(async (tx) => {
      if (!(await getChildForFamily(parent.familyId, childId, tx)))
        throw new Refusal("CHILD_NOT_FOUND");
      if (!(await lockChildForWrite(tx, childId)))
        throw new Refusal("CHILD_NOT_FOUND");
      if (!(await lockConsentForWrite(tx, parent.familyId)))
        throw new Refusal("CONSENT_NOT_CONFIRMED");

      const existing = await confirmations().findOne(key, {
        session: tx,
        projection: { _id: 1 },
      });
      // Abort both lock writes when this is a repeated submission.
      if (existing?._id.equals(confirmationId)) throw new AlreadyConfirmed();
      if (existing) throw new Refusal("FINISH_ALREADY_DECIDED");
      if (!(await lockActiveBookForWrite(tx, bookId)))
        throw new Refusal("BOOK_NOT_AVAILABLE");

      const updated = await entries().updateOne(
        {
          _id: new ObjectId(expectedEntryId),
          ...key,
          category: "finished",
          ...(expectedWriteVersion === 0
            ? {
                $or: [
                  { writeVersion: 0 },
                  { writeVersion: { $exists: false } },
                  { writeVersion: { $type: "null" as const } },
                ],
              }
            : { writeVersion: expectedWriteVersion }),
        },
        { $inc: { writeVersion: 1 }, $unset: { previousCategory: "" } },
        { session: tx },
      );
      if (updated.matchedCount !== 1) throw new Refusal("FINISH_NOT_WAITING");
      await confirmations().insertOne(
        {
          _id: confirmationId,
          ...key,
          confirmedByParentId: new ObjectId(parent.userId),
          confirmedAt: now(),
        },
        { session: tx },
      );
      if (note) {
        const noteId = await insertParentNote(
          tx,
          childId,
          note,
          finishNoteState(screening),
          bookId,
        );
        if (screening?.state === "flagged") {
          const flagId = await insertNoteFlag(tx, noteId, childId, screening);
          await appendNoteFlagAudit(tx, parent.userId, childId, flagId);
        }
      }
      return confirmed();
    });
  } catch (err) {
    if (err instanceof AlreadyConfirmed) return confirmed();
    if (err instanceof Refusal) return fail(err.code, MESSAGES[err.code]);
    if (
      err instanceof MongoServerError &&
      err.code === 11000 &&
      (err.keyPattern as Record<string, unknown> | undefined)?.childId === 1 &&
      (err.keyPattern as Record<string, unknown> | undefined)?.bookId === 1
    ) {
      return fail("FINISH_ALREADY_DECIDED", MESSAGES.FINISH_ALREADY_DECIDED);
    }
    const id = logUnexpectedError("confirmFinish", err);
    if (
      !(
        err instanceof MongoError &&
        err.hasErrorLabel(MongoErrorLabel.UnknownTransactionCommitResult)
      )
    ) {
      return fail("SAVE_FAILED", MESSAGES.SAVE_FAILED, id);
    }
    try {
      if (await getChildForFamily(parent.familyId, childId)) {
        const receipt = await confirmations().findOne(key, {
          projection: { _id: 1 },
          readConcern: { level: "majority" },
        });
        if (receipt?._id.equals(confirmationId)) return confirmed();
        if (receipt)
          return fail(
            "FINISH_ALREADY_DECIDED",
            MESSAGES.FINISH_ALREADY_DECIDED,
          );
      }
    } catch (readbackError) {
      logUnexpectedError("confirmFinish receipt", readbackError);
    }
    return fail("OUTCOME_UNKNOWN", MESSAGES.OUTCOME_UNKNOWN, id);
  }
}

class AlreadyConfirmed extends Error {}

/**
 * The awaiting entry exactly as the page loaded it: its `_id`, still in Finished and
 * with the `writeVersion` the page saw (0 also matches an entry no write has versioned
 * yet). A move out and back, or a removal and re-add, never matches (1a).
 */
function awaitingEntryFilter(input: Omit<FinishInput, "note">) {
  const { childId, bookId, expectedEntryId, expectedWriteVersion } = input;
  return {
    _id: new ObjectId(expectedEntryId),
    childId,
    bookId,
    category: "finished" as const,
    ...(expectedWriteVersion === 0
      ? {
          $or: [
            { writeVersion: 0 },
            { writeVersion: { $exists: false } },
            { writeVersion: { $type: "null" as const } },
          ],
        }
      : { writeVersion: expectedWriteVersion }),
  };
}

type DeclineResult = ActionResult<{ state: "declined" }, FinishErrorCode>;

/**
 * UC-SHLF-par-finish-book 4b, "Not finished yet", in one transaction (design/shlf.md,
 * Components): the family scope and the child and consent locks; this attempt's own
 * notice (a retry of a committed decline is `ok`, another book's is `INVALID_INPUT`);
 * any confirmation is `FINISH_ALREADY_DECIDED`; the book lock; the entry back to its
 * previous category, or Reading Now; and the child's notice, whose `_id` is the attempt.
 */
export async function declineFinish(
  parent: ParentSession,
  input: Omit<FinishInput, "note">,
): Promise<DeclineResult> {
  const { childId, bookId, attemptId } = input;
  const noticeId = new ObjectId(attemptId);
  const declined = () => ok({ state: "declined" as const });
  try {
    return await withTransaction(async (tx) => {
      if (!(await getChildForFamily(parent.familyId, childId, tx)))
        throw new Refusal("CHILD_NOT_FOUND");
      if (!(await lockChildForWrite(tx, childId)))
        throw new Refusal("CHILD_NOT_FOUND");
      if (!(await lockConsentForWrite(tx, parent.familyId)))
        throw new Refusal("CONSENT_NOT_CONFIRMED");

      const receipt = await findDeclineReceipt(childId, noticeId, {
        session: tx,
      });
      // Abort the lock writes when this decline already committed.
      if (receipt?.declinedBookId === bookId) throw new AlreadyDeclined();
      if (receipt) throw new Refusal("INVALID_INPUT");
      if (
        await confirmations().findOne(
          { childId, bookId },
          { session: tx, projection: { _id: 1 } },
        )
      )
        throw new Refusal("FINISH_ALREADY_DECIDED");
      if (!(await lockActiveBookForWrite(tx, bookId)))
        throw new Refusal("BOOK_NOT_AVAILABLE");

      const updated = await entries().updateOne(
        awaitingEntryFilter(input),
        [
          {
            $set: {
              category: { $ifNull: ["$previousCategory", "readingNow"] },
              movedAt: now(),
              writeVersion: { $add: [{ $ifNull: ["$writeVersion", 0] }, 1] },
            },
          },
          { $unset: "previousCategory" },
        ],
        { session: tx },
      );
      if (updated.matchedCount !== 1) throw new Refusal("FINISH_NOT_WAITING");
      // A duplicate _id here is a record outside this child: an ordinary SAVE_FAILED.
      await createFinishDeclinedNoticeInTx(tx, childId, bookId, noticeId);
      return declined();
    });
  } catch (err) {
    if (err instanceof AlreadyDeclined) return declined();
    if (err instanceof Refusal) return fail(err.code, MESSAGES[err.code]);
    const id = logUnexpectedError("declineFinish", err);
    if (
      !(
        err instanceof MongoError &&
        err.hasErrorLabel(MongoErrorLabel.UnknownTransactionCommitResult)
      )
    ) {
      return fail("SAVE_FAILED", MESSAGES.SAVE_FAILED, id);
    }
    // Only this attempt's own notice for this book proves the decline applied; the
    // entry's state or a confirmation may belong to a later request (8a).
    try {
      if (await getChildForFamily(parent.familyId, childId)) {
        const receipt = await findDeclineReceipt(childId, noticeId, {
          readConcern: { level: "majority" },
        });
        if (receipt?.declinedBookId === bookId) return declined();
      }
    } catch (readbackError) {
      logUnexpectedError("declineFinish receipt", readbackError);
    }
    return fail("OUTCOME_UNKNOWN", MESSAGES.OUTCOME_UNKNOWN, id);
  }
}

class AlreadyDeclined extends Error {}

const NOTE_MESSAGES = {
  CHILD_NOT_FOUND: MESSAGES.CHILD_NOT_FOUND,
  BOOK_NOT_AVAILABLE:
    "This book isn't available right now, so your note wasn't saved.",
  CONSENT_NOT_CONFIRMED: MESSAGES.CONSENT_NOT_CONFIRMED,
  FINISH_NOT_CONFIRMED:
    "This book's finish isn't confirmed, so there is no note to edit.",
  SAVE_FAILED: MESSAGES.SAVE_FAILED,
  OUTCOME_UNKNOWN: MESSAGES.OUTCOME_UNKNOWN,
};

export type FinishNoteErrorCode = keyof typeof NOTE_MESSAGES;
type FinishNoteResult = ActionResult<{ saved: true }, FinishNoteErrorCode>;

class NoteRefusal extends Error {
  constructor(readonly code: FinishNoteErrorCode) {
    super(code);
  }
}

/**
 * UC-SHLF-par-finish-book 4c and 8c: change, add or clear a confirmed book's note, in
 * one transaction (design/shlf.md, Components): the family scope and the child and
 * consent locks, the book lock (a blocked or draft book is BOOK_NOT_AVAILABLE, OI-77),
 * the confirmation must exist, then the current note is replaced (or kept for the
 * admin when flagged) and the new note, if any, is saved with its flag and audit entry.
 * The shelf entry is not touched: editing a note does not depend on where the book is.
 */
export async function saveFinishNote(
  parent: ParentSession,
  input: { childId: string; bookId: string; note?: string },
  screening: ScreenResult | null,
): Promise<FinishNoteResult> {
  const { childId, bookId, note } = input;
  const saved = () => ok({ saved: true as const });
  // withTransaction can rerun the callback; only the last run's note can have committed.
  const attempt: { noteId: ObjectId | null } = { noteId: null };
  try {
    return await withTransaction(async (tx) => {
      attempt.noteId = null;
      if (!(await getChildForFamily(parent.familyId, childId, tx)))
        throw new NoteRefusal("CHILD_NOT_FOUND");
      if (!(await lockChildForWrite(tx, childId)))
        throw new NoteRefusal("CHILD_NOT_FOUND");
      if (!(await lockConsentForWrite(tx, parent.familyId)))
        throw new NoteRefusal("CONSENT_NOT_CONFIRMED");
      if (!(await lockActiveBookForWrite(tx, bookId)))
        throw new NoteRefusal("BOOK_NOT_AVAILABLE");
      if (
        !(await confirmations().findOne(
          { childId, bookId },
          { session: tx, projection: { _id: 1 } },
        ))
      )
        throw new NoteRefusal("FINISH_NOT_CONFIRMED");

      await replaceFinishNoteInTx(tx, childId, bookId);
      if (note) {
        const noteId = await insertParentNote(
          tx,
          childId,
          note,
          finishNoteState(screening),
          bookId,
        );
        attempt.noteId = noteId;
        if (screening?.state === "flagged") {
          const flagId = await insertNoteFlag(tx, noteId, childId, screening);
          await appendNoteFlagAudit(tx, parent.userId, childId, flagId);
        }
      }
      return saved();
    });
  } catch (err) {
    if (err instanceof NoteRefusal)
      return fail(err.code, NOTE_MESSAGES[err.code]);
    const id = logUnexpectedError("saveFinishNote", err);
    if (
      !(
        err instanceof MongoError &&
        err.hasErrorLabel(MongoErrorLabel.UnknownTransactionCommitResult)
      )
    ) {
      return fail("SAVE_FAILED", NOTE_MESSAGES.SAVE_FAILED, id);
    }
    // The book's current note proves this attempt only if it is the note this
    // attempt's last run inserted, or, for a cleared note, if none remains (8a).
    try {
      if (await getChildForFamily(parent.familyId, childId)) {
        const current = await getCurrentFinishNoteId(childId, bookId);
        const applied = note
          ? attempt.noteId !== null && current?.equals(attempt.noteId) === true
          : current === null;
        if (applied) return saved();
      }
    } catch (readbackError) {
      logUnexpectedError("saveFinishNote read-back", readbackError);
    }
    return fail("OUTCOME_UNKNOWN", NOTE_MESSAGES.OUTCOME_UNKNOWN, id);
  }
}
