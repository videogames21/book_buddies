import "server-only";
import { getChildForFamily } from "@/server/accounts-family/child-accounts";
import type { Db, ObjectId } from "mongodb";
import { ensureCollection } from "@/server/lib/collections";
import { getDb, type Tx } from "@/server/lib/db";

// Shelf's three collections (design/shlf.md, Data model), shared by every SHLF use case.
// Each holds only the opaque child ID and the book ID, never a name, age, grade or
// reading level (KD-pii-segregation). A child has one entry, one rating and one finish
// confirmation per book, which the unique (childId, bookId) indexes enforce.
export const SHELF_ENTRIES = "shelfEntries";
export const RATINGS = "ratings";
export const FINISH_CONFIRMATIONS = "finishConfirmations";

export const SHELF_CATEGORIES = [
  "readingNow",
  "wantToRead",
  "maybeLater",
  "finished",
] as const;
export type ShelfCategory = (typeof SHELF_CATEGORIES)[number];

export const RATING_VALUES = [
  "lovedIt",
  "likedIt",
  "okay",
  "notForMe",
] as const;
export type RatingValue = (typeof RATING_VALUES)[number];

export type ShelfEntryDocument = {
  _id: ObjectId;
  childId: string;
  bookId: string;
  category: ShelfCategory;
  movedAt: Date;
  /** The source of an unconfirmed move into Finished, used by a parent's decline. */
  previousCategory?: Exclude<ShelfCategory, "finished">;
  /**
   * Absent until a real move or rating first increments it. It carries no meaning to a
   * reader: every real move increments it, and a rating writes it so the rating conflicts
   * with a move or removal of the same entry (design/shlf.md, Key decisions).
   */
  writeVersion?: number;
};

export type RatingDocument = {
  _id: ObjectId;
  childId: string;
  bookId: string;
  value: RatingValue;
  ratedAt: Date;
};

export type FinishConfirmationDocument = {
  _id: ObjectId;
  childId: string;
  bookId: string;
  confirmedByParentId: ObjectId;
  confirmedAt: Date;
};

const UNIQUE_CHILD_BOOK = { childId: 1, bookId: 1 } as const;
const UNIQUE_NAME = "childId_bookId_unique";

export async function ensureShelfIndexes(db: Db): Promise<void> {
  await ensureCollection(db, SHELF_ENTRIES, {
    bsonType: "object",
    required: ["_id", "childId", "bookId", "category", "movedAt"],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      childId: { bsonType: "string", minLength: 1 },
      bookId: { bsonType: "string", minLength: 1 },
      category: { enum: [...SHELF_CATEGORIES] },
      movedAt: { bsonType: "date" },
      previousCategory: {
        enum: SHELF_CATEGORIES.filter((category) => category !== "finished"),
      },
      // $inc of 1 on an absent field creates an int32.
      writeVersion: { bsonType: "int" },
    },
  });
  await ensureCollection(db, RATINGS, {
    bsonType: "object",
    required: ["_id", "childId", "bookId", "value", "ratedAt"],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      childId: { bsonType: "string", minLength: 1 },
      bookId: { bsonType: "string", minLength: 1 },
      value: { enum: [...RATING_VALUES] },
      ratedAt: { bsonType: "date" },
    },
  });
  await ensureCollection(db, FINISH_CONFIRMATIONS, {
    bsonType: "object",
    required: [
      "_id",
      "childId",
      "bookId",
      "confirmedByParentId",
      "confirmedAt",
    ],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      childId: { bsonType: "string", minLength: 1 },
      bookId: { bsonType: "string", minLength: 1 },
      confirmedByParentId: { bsonType: "objectId" },
      confirmedAt: { bsonType: "date" },
    },
  });
  for (const name of [SHELF_ENTRIES, RATINGS, FINISH_CONFIRMATIONS]) {
    await db
      .collection(name)
      .createIndex(UNIQUE_CHILD_BOOK, { unique: true, name: UNIQUE_NAME });
  }
}

/**
 * UC-PAR-delete-kid-account POST-2: the child's shelf entries, ratings and finish
 * confirmations. Shelf history, shelf requests and the child's notices join this when
 * those collections are built. Each delete uses the (childId, bookId) index.
 */
export async function deleteChildRecords(
  tx: Tx,
  childId: string,
): Promise<void> {
  for (const name of [SHELF_ENTRIES, RATINGS, FINISH_CONFIRMATIONS]) {
    await getDb().collection(name).deleteMany({ childId }, { session: tx });
  }
}

export async function readShelfForParentData(
  familyId: string,
  childId: string,
  tx: Tx,
) {
  if (!(await getChildForFamily(familyId, childId, tx)))
    return { entries: [], finishes: [], ratings: [] };
  const db = getDb();
  const entries = await db
    .collection(SHELF_ENTRIES)
    .find(
      { childId },
      {
        session: tx,
        projection: { _id: 0, bookId: 1, category: 1, movedAt: 1 },
      },
    )
    .toArray();
  const finishes = await db
    .collection(FINISH_CONFIRMATIONS)
    .find(
      { childId },
      { session: tx, projection: { _id: 0, bookId: 1, confirmedAt: 1 } },
    )
    .toArray();
  const ratings = await db
    .collection(RATINGS)
    .find(
      { childId },
      { session: tx, projection: { _id: 0, bookId: 1, value: 1, ratedAt: 1 } },
    )
    .toArray();
  return { entries, finishes, ratings };
}
