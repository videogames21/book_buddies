import "server-only";
import { listExcludedBookIds } from "@/server/accounts-family/book-reports";
import { getBooksForShelf } from "@/server/catalog/books";
import { now } from "@/server/lib/clock";
import { getChildSessionTimeZone } from "@/server/lib/config";
import { getDb } from "@/server/lib/db";
import {
  FINISH_CONFIRMATIONS,
  RATINGS,
  SHELF_ENTRIES,
  type FinishConfirmationDocument,
  type RatingDocument,
  type RatingValue,
  type ShelfCategory,
  type ShelfEntryDocument,
} from "./shelf-collections";

// UC-SHLF-kid-dashboard step 6 (design/shlf.md, Components and Key decisions). Read-only.
// Derived from the three Shelf collections that exist: there is no event log (OI-80), so
// a book has a line for its current place, its confirmed finish and the child's rating.
// The child's result carries no time, date or count (§8.2.11, BR-kid-no-metrics); only the
// parent recap reads the timed lines.

export type HistoryLine =
  | { kind: "shelved"; bookId: string; title: string; category: ShelfCategory }
  | { kind: "finished"; bookId: string; title: string }
  | { kind: "rated"; bookId: string; title: string; rating: RatingValue };

export const HISTORY_GROUPS = ["today", "thisWeek", "earlier"] as const;
export type HistoryGroupName = (typeof HISTORY_GROUPS)[number];

export type HistoryGroup = { group: HistoryGroupName; lines: HistoryLine[] };

/** The newest lines kept, with no "more" indicator: that would be a count (OI-80). */
const HISTORY_LIMIT = 50;

const DAY_MS = 86_400_000;

/** The calendar date of `at` in `zone`, as days since the epoch. */
function localDay(at: Date, zone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(at);
  const part = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / DAY_MS;
}

/**
 * Today is the same local date as `today`; This week is the six dates before it;
 * anything older is Earlier. Counting dates, not hours, keeps a daylight-saving change
 * from moving a line.
 */
function groupOf(at: Date, today: number, zone: string): HistoryGroupName {
  const daysAgo = today - localDay(at, zone);
  if (daysAgo <= 0) return "today";
  if (daysAgo <= 6) return "thisWeek";
  return "earlier";
}

/** A history line with the stored UTC time it happened. */
export type TimedHistoryLine = { at: Date; line: HistoryLine };

/**
 * Every line of the child's shelf history with its time, newest first and uncapped. A
 * line exists only for a book still on the shelf and returned by the Catalog and not
 * excluded for this child (6b). A finish, and a rating, appear only once a parent
 * confirmed the finish; an unconfirmed entry in Finished gets no line. The caller checks
 * the child: the child page passes its session's child, the parent recap a child of the
 * parent's family (UC-PAR-view-growth-report, design/par.md). A failed read throws.
 */
export async function listTimedShelfHistoryForChild(
  childId: string,
): Promise<TimedHistoryLine[]> {
  const db = getDb();
  const [entries, confirmations, ratings, excluded] = await Promise.all([
    db
      .collection<ShelfEntryDocument>(SHELF_ENTRIES)
      .find({ childId }, { projection: { bookId: 1, category: 1, movedAt: 1 } })
      .toArray(),
    db
      .collection<FinishConfirmationDocument>(FINISH_CONFIRMATIONS)
      .find({ childId }, { projection: { bookId: 1, confirmedAt: 1 } })
      .toArray(),
    db
      .collection<RatingDocument>(RATINGS)
      .find({ childId }, { projection: { bookId: 1, value: 1, ratedAt: 1 } })
      .toArray(),
    listExcludedBookIds(childId),
  ]);
  const excludedIds = new Set(excluded);
  const shown = entries.filter((entry) => !excludedIds.has(entry.bookId));
  const books = new Map(
    (await getBooksForShelf(shown.map((entry) => entry.bookId))).map((book) => [
      book.id,
      book,
    ]),
  );
  const confirmedAt = new Map(
    confirmations.map((c) => [c.bookId, c.confirmedAt]),
  );
  const ratingOf = new Map(ratings.map((r) => [r.bookId, r]));

  const timed: TimedHistoryLine[] = [];
  for (const { bookId, category, movedAt } of shown) {
    const book = books.get(bookId);
    if (!book) continue;
    const { title } = book;
    const finishedAt = confirmedAt.get(bookId);
    if (category !== "finished" || finishedAt) {
      timed.push({
        at: movedAt,
        line: { kind: "shelved", bookId, title, category },
      });
    }
    if (!finishedAt) continue;
    timed.push({ at: finishedAt, line: { kind: "finished", bookId, title } });
    const rating = ratingOf.get(bookId);
    if (rating) {
      timed.push({
        at: rating.ratedAt,
        line: { kind: "rated", bookId, title, rating: rating.value },
      });
    }
  }

  return timed.sort(
    (a, b) =>
      b.at.getTime() - a.at.getTime() ||
      a.line.title.localeCompare(b.line.title) ||
      a.line.bookId.localeCompare(b.line.bookId),
  );
}

/**
 * The child's shelf history, newest first, cut to the 50 newest lines and grouped in the
 * zone child sign-in uses (OI-48), with no times. `childId` comes from the child's own
 * session. A failed read, or a missing zone setting, throws (2a).
 */
export async function listShelfHistoryForChild(
  childId: string,
): Promise<HistoryGroup[]> {
  const zone = getChildSessionTimeZone();
  const timed = await listTimedShelfHistoryForChild(childId);
  const today = localDay(now(), zone);
  const groups = new Map<HistoryGroupName, HistoryLine[]>(
    HISTORY_GROUPS.map((group) => [group, []]),
  );
  timed
    .slice(0, HISTORY_LIMIT)
    .forEach(({ at, line }) =>
      groups.get(groupOf(at, today, zone))?.push(line),
    );
  return HISTORY_GROUPS.map((group) => ({
    group,
    lines: groups.get(group) ?? [],
  }));
}
