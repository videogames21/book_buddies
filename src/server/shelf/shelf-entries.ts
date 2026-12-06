import "server-only";
import type { ObjectId } from "mongodb";
import { now } from "@/server/lib/clock";
import { getDb, type Tx } from "@/server/lib/db";
import {
  FINISH_CONFIRMATIONS,
  RATINGS,
  SHELF_CATEGORIES,
  SHELF_ENTRIES,
  type FinishConfirmationDocument,
  type RatingDocument,
  type RatingValue,
  type ShelfCategory,
  type ShelfEntryDocument,
} from "./shelf-collections";

// Shelf's reads of a child's entries, shared by the parent's and the child's views, and
// its reads and writes of single entries for the use cases outside Shelf that act on one
// child's book (UC-PAR-report-book; reused by UC-SHLF-parent-remove-book). Ratings and
// finish confirmations are separate collections, never written here (design/shlf.md,
// "Ratings and finish confirmations are stored apart from the shelf entry").

export type ShelfEntryState = {
  bookId: string;
  category: ShelfCategory;
  /** A confirmation record exists for this child and book, in any category (UC-SHLF-par-finish-book POST-1). */
  confirmed: boolean;
  /** Only for a confirmed book that the child rated: a stray rating row is never shown. */
  rating: RatingValue | null;
};

/**
 * Every entry on the child's shelf, newest move last, so a moved book stands at the right
 * end of its shelf. The one place both views learn which entries are confirmed, so they
 * cannot disagree. Callers check who is asking.
 */
export async function listEntries(childId: string): Promise<ShelfEntryState[]> {
  const db = getDb();
  const entries = await db
    .collection<ShelfEntryDocument>(SHELF_ENTRIES)
    .find({ childId })
    .sort({ movedAt: 1, bookId: 1 })
    .toArray();
  const bookIds = entries.map((entry) => entry.bookId);

  const [ratings, confirmations] = await Promise.all([
    db
      .collection<RatingDocument>(RATINGS)
      .find(
        { childId, bookId: { $in: bookIds } },
        { projection: { bookId: 1, value: 1 } },
      )
      .toArray(),
    db
      .collection<FinishConfirmationDocument>(FINISH_CONFIRMATIONS)
      .find(
        { childId, bookId: { $in: bookIds } },
        { projection: { bookId: 1 } },
      )
      .toArray(),
  ]);
  const ratingByBook = new Map(ratings.map((r) => [r.bookId, r.value]));
  const confirmedBookIds = new Set(confirmations.map((c) => c.bookId));

  return entries.map(({ bookId, category }) => {
    const confirmed = confirmedBookIds.has(bookId);
    return {
      bookId,
      category,
      confirmed,
      rating: confirmed ? (ratingByBook.get(bookId) ?? null) : null,
    };
  });
}

/** The books with a confirmation record for the child, on the shelf or not. */
export async function listConfirmedBookIds(childId: string): Promise<string[]> {
  const confirmations = await getDb()
    .collection<FinishConfirmationDocument>(FINISH_CONFIRMATIONS)
    .find({ childId }, { projection: { bookId: 1 } })
    .toArray();
  return confirmations.map((confirmation) => confirmation.bookId);
}

/** All four categories, always in the fixed order, each keeping the entries' order. */
export function groupByCategory<Entry>(
  entries: readonly { category: ShelfCategory; view: Entry }[],
): { category: ShelfCategory; entries: Entry[] }[] {
  return SHELF_CATEGORIES.map((category) => ({
    category,
    entries: entries
      .filter((entry) => entry.category === category)
      .map((entry) => entry.view),
  }));
}

/**
 * Whether the book is on the child's shelf, in any category. Callers check the child's
 * family first. With `tx` the read joins that transaction's snapshot (UC-PAR-suggest-book 4a).
 */
export async function isOnShelf(
  childId: string,
  bookId: string,
  tx?: Tx,
): Promise<boolean> {
  const entry = await getDb()
    .collection<ShelfEntryDocument>(SHELF_ENTRIES)
    .findOne({ childId, bookId }, { projection: { _id: 1 }, session: tx });
  return entry !== null;
}

/**
 * Deletes the child's shelf entry for the book inside the caller's transaction. Returns
 * the deleted entry's ID, or `null` if there was none: the caller uses that answer as
 * its proof that the book was on the shelf at the moment of the save.
 */
export async function removeShelfEntryInTx(
  tx: Tx,
  childId: string,
  bookId: string,
): Promise<ObjectId | null> {
  const deleted = await getDb()
    .collection<ShelfEntryDocument>(SHELF_ENTRIES)
    .findOneAndDelete(
      { childId, bookId },
      { projection: { _id: 1 }, session: tx },
    );
  return deleted?._id ?? null;
}

export function countShelfEntriesForBook(bookId: string): Promise<number> {
  return getDb()
    .collection<ShelfEntryDocument>(SHELF_ENTRIES)
    .countDocuments({ bookId });
}

export async function removeShelfEntriesForBookInTx(tx: Tx, bookId: string) {
  await getDb()
    .collection<ShelfEntryDocument>(SHELF_ENTRIES)
    .deleteMany({ bookId }, { session: tx });
}

/**
 * UC-REC-kid-review steps 4–5 and 4a (design/rec.md): puts the book on the child's shelf
 * in `category` inside the caller's transaction, unless it is already there in any
 * category. One upsert that only inserts, so 4a is found without a duplicate-key error
 * that would abort the caller's transaction, and an existing entry is never moved
 * (that is UC-SHLF-kid-move-book's job). The caller holds the child lock.
 */
export async function addShelfEntryInTx(
  tx: Tx,
  childId: string,
  bookId: string,
  category: ShelfCategory,
): Promise<"added" | "alreadyOnShelf"> {
  const result = await getDb()
    .collection<ShelfEntryDocument>(SHELF_ENTRIES)
    .updateOne(
      { childId, bookId },
      { $setOnInsert: { category, movedAt: now() } },
      { upsert: true, session: tx },
    );
  return result.upsertedCount === 1 ? "added" : "alreadyOnShelf";
}
