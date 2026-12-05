import "server-only";
import { getChildForFamily } from "@/server/accounts-family/child-accounts";
import { ObjectId, type Db } from "mongodb";
import { now } from "@/server/lib/clock";
import { ensureCollection } from "@/server/lib/collections";
import { getDb, type Tx } from "@/server/lib/db";

// Notification's in-app notices to a child (`childNotices`, architecture §5.2). The shape
// is design/shlf.md's (Data model, "Additions for the child's shelf"): the opaque child ID
// and the book's ID. Never a name, a reason or the parent (§8.2.11).
// A notice has no expiry: it stays until the child sees it (UC-PAR-report-book 7e).

export const CHILD_NOTICES = "childNotices";

/** `finish-declined` is written by UC-SHLF-par-finish-book 4b ("Not finished yet"). */
export const CHILD_NOTICE_KINDS = ["book-removed", "finish-declined"] as const;

export async function ensureChildNoticeIndexes(db: Db): Promise<void> {
  await ensureCollection(db, CHILD_NOTICES, {
    bsonType: "object",
    required: ["_id", "childId", "kind", "createdAt"],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      childId: { bsonType: "string", minLength: 1 },
      kind: { enum: [...CHILD_NOTICE_KINDS] },
      // The catalog's book IDs are UUID strings.
      bookId: { bsonType: "string", minLength: 1 },
      // Internal receipt of a decline (design/shlf.md, "A decline's receipt names its
      // book"). The child's shelf reads it for the book's title; no export does.
      declinedBookId: { bsonType: "string", minLength: 1, maxLength: 100 },
      createdAt: { bsonType: "date" },
      seenAt: { bsonType: "date" },
    },
    // A removal names its book in `bookId`, a declined finish in `declinedBookId`.
    oneOf: [
      {
        properties: { kind: { enum: ["book-removed"] } },
        required: ["bookId"],
        not: { required: ["declinedBookId"] },
      },
      {
        properties: { kind: { enum: ["finish-declined"] } },
        required: ["declinedBookId"],
        not: { required: ["bookId"] },
      },
    ],
  });
  await db
    .collection(CHILD_NOTICES)
    .createIndex({ childId: 1, seenAt: 1 }, { name: "childId_seenAt" });
}

export type ChildNoticeKind = (typeof CHILD_NOTICE_KINDS)[number];

type ChildNoticeDocument = {
  _id: ObjectId;
  childId: string;
  kind: ChildNoticeKind;
  /** For `book-removed` only. */
  bookId?: string;
  /** For `finish-declined` only: the declined book, which is the decline's receipt. */
  declinedBookId?: string;
  createdAt: Date;
  seenAt?: Date;
};

/** UC-PAR-delete-kid-account: every notice to the child, seen or not (design/par.md). */
export async function deleteChildRecords(
  tx: Tx,
  childId: string,
): Promise<void> {
  await getDb()
    .collection(CHILD_NOTICES)
    .deleteMany({ childId }, { session: tx });
}

/**
 * The child's notice that a book left their shelf, written inside the caller's
 * transaction. It holds the book ID only: no reason and no parent, so a report and a
 * plain removal look the same to the child (UC-PAR-report-book POST-4, §8.2.11).
 */
export async function createRemovalNoticeInTx(
  tx: Tx,
  childId: string,
  bookId: string,
): Promise<void> {
  await getDb()
    .collection<Omit<ChildNoticeDocument, "_id">>(CHILD_NOTICES)
    .insertOne(
      { childId, kind: "book-removed", bookId, createdAt: now() },
      { session: tx },
    );
}

/**
 * UC-SHLF-par-finish-book 4b: the child's notice that a parent said "not finished yet",
 * written inside the decline's transaction. Its `_id` is the decline's attempt ID and
 * `declinedBookId` is the book, so a retry or a read-back can find this decline's own
 * notice (design/shlf.md, "A decline's receipt names its book"). It has no `bookId`
 * and no parent: the child sees the fixed wording with the book's title (§8.2.11).
 */
export async function createFinishDeclinedNoticeInTx(
  tx: Tx,
  childId: string,
  bookId: string,
  noticeId: ObjectId,
): Promise<void> {
  await getDb().collection<ChildNoticeDocument>(CHILD_NOTICES).insertOne(
    {
      _id: noticeId,
      childId,
      kind: "finish-declined",
      declinedBookId: bookId,
      createdAt: now(),
    },
    { session: tx },
  );
}

/**
 * The declined book of this child's `finish-declined` notice with that ID, or `null`.
 * The query always carries the caller's authorized child and the kind (§8.1), so a
 * record outside them reads as absent. Pass the transaction for the retry check, or a
 * majority read concern for the read-back after an unknown commit.
 */
export async function findDeclineReceipt(
  childId: string,
  noticeId: ObjectId,
  options: { session: Tx } | { readConcern: { level: "majority" } },
): Promise<{ declinedBookId: string } | null> {
  const notice = await getDb()
    .collection<ChildNoticeDocument>(CHILD_NOTICES)
    .findOne(
      { _id: noticeId, childId, kind: "finish-declined" },
      { ...options, projection: { _id: 0, declinedBookId: 1 } },
    );
  return notice?.declinedBookId
    ? { declinedBookId: notice.declinedBookId }
    : null;
}

/** The child's notices they have not tapped OK on, oldest first. Reading marks nothing. */
export async function peekUnseenChildNotices(
  childId: string,
): Promise<{ id: string; kind: ChildNoticeKind; bookId?: string }[]> {
  const notices = await getDb()
    .collection<ChildNoticeDocument>(CHILD_NOTICES)
    .find(
      { childId, seenAt: { $exists: false } },
      { projection: { kind: 1, bookId: 1, declinedBookId: 1 } },
    )
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
  return notices.map(({ _id, kind, bookId, declinedBookId }) => {
    const book = bookId ?? declinedBookId;
    return { id: _id.toHexString(), kind, ...(book && { bookId: book }) };
  });
}

/**
 * The child tapped OK. One conditional update on that child's own unseen notice, so a
 * second tap, another tab or another child's notice ID changes nothing. Returns whether
 * this call marked it. `noticeId` must be a 24-character hexadecimal ID.
 */
export async function markNoticeSeen(
  childId: string,
  noticeId: string,
): Promise<boolean> {
  const { modifiedCount } = await getDb()
    .collection<ChildNoticeDocument>(CHILD_NOTICES)
    .updateOne(
      { _id: new ObjectId(noticeId), childId, seenAt: { $exists: false } },
      { $set: { seenAt: now() } },
    );
  return modifiedCount === 1;
}

/** The stored fields used by the parent data review, inside its snapshot. */
export async function readChildNoticesForParent(
  familyId: string,
  childId: string,
  tx: Tx,
) {
  if (!(await getChildForFamily(familyId, childId, tx))) return [];
  return getDb()
    .collection(CHILD_NOTICES)
    .find(
      { childId },
      {
        session: tx,
        projection: { _id: 0, kind: 1, bookId: 1, createdAt: 1, seenAt: 1 },
      },
    )
    .toArray();
}
