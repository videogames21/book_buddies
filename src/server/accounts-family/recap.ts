import "server-only";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { now } from "@/server/lib/clock";
import { logUnexpectedError } from "@/server/lib/log";
import type { AvatarKey } from "./avatars";
import { getChildForFamily, isConsentConfirmed } from "./child-accounts";
import {
  listConfirmedBatchesForChild,
  type ConfirmedBatch,
} from "@/server/recommendation/batches";
import {
  getInterestProfileForChild,
  type Interest,
} from "@/server/recommendation/interest-signals";
import {
  listTimedShelfHistoryForChild,
  type TimedHistoryLine,
} from "@/server/shelf/shelf-history";

// UC-PAR-view-growth-report step 3 (design/par.md, Parent Dashboard components and Key
// decisions). Reads only: nothing about a recap is stored, generated or sent.

export const RECAP_PERIODS = ["week", "month"] as const;
export type RecapPeriod = (typeof RECAP_PERIODS)[number];

const PERIOD_DAYS: Record<RecapPeriod, number> = { week: 7, month: 30 };
const DAY_MS = 86_400_000;

export type RecapCounts = { finished: number; rated: number; shelved: number };

export type RecapBatch = {
  batchId: string;
  confirmedAt: Date;
  books: { bookId: string; title: string; author: string }[];
};

export type Recap = {
  child: { nickname: string; avatar: AvatarKey };
  period: RecapPeriod;
  counts: RecapCounts;
  interests: Interest[];
  batches: RecapBatch[];
  lines: TimedHistoryLine[];
};

export type RecapErrorCode =
  "CHILD_NOT_FOUND" | "CONSENT_NOT_CONFIRMED" | "LOAD_FAILED";

/** The rolling period's start: `at` less 7 or 30 days (key decision "The period"). */
export function periodStart(period: RecapPeriod, at: Date): Date {
  return new Date(at.getTime() - PERIOD_DAYS[period] * DAY_MS);
}

/**
 * The period's lines, newest first as given. A Finished `shelved` line of a book that has
 * a `finished` line is dropped first, so a confirmed finish shows once; then a line is
 * kept when it is dated on or after `start` (key decision "The counts").
 */
export function keepLines(
  lines: TimedHistoryLine[],
  start: Date,
): TimedHistoryLine[] {
  const finishedBooks = new Set(
    lines.flatMap(({ line }) =>
      line.kind === "finished" ? [line.bookId] : [],
    ),
  );
  return lines.filter(
    ({ at, line }) =>
      !(
        line.kind === "shelved" &&
        line.category === "finished" &&
        finishedBooks.has(line.bookId)
      ) && at.getTime() >= start.getTime(),
  );
}

/** Batches confirmed on or after `start` that still hold a book, newest first as given. */
export function keepBatches(
  batches: ConfirmedBatch[],
  start: Date,
): RecapBatch[] {
  return batches
    .filter(
      ({ confirmedAt, books }) =>
        books.length > 0 && confirmedAt.getTime() >= start.getTime(),
    )
    .map(({ batchId, confirmedAt, books }) => ({
      batchId,
      confirmedAt,
      books: books.map(({ id, title, author }) => ({
        bookId: id,
        title,
        author,
      })),
    }));
}

/** One count per line kind. Each book has at most one line of each kind. */
export function countLines(lines: TimedHistoryLine[]): RecapCounts {
  const counts: RecapCounts = { finished: 0, rated: 0, shelved: 0 };
  for (const { line } of lines) counts[line.kind] += 1;
  return counts;
}

/**
 * The recap of one child of the parent's family. The child is checked against the family
 * first (§8.1), then the family's consent: after a revocation none of the child's data is
 * read (2b; POST-3 of UC-PAR-revoke-consent). Any failed read is `LOAD_FAILED` with no
 * partial data (3b), logged by error ID only (§8.2.1, §8.2.7). `familyId` comes from the
 * session.
 */
export async function getRecapForParent(
  familyId: string,
  childId: string,
  period: RecapPeriod,
): Promise<ActionResult<Recap, RecapErrorCode>> {
  try {
    const child = await getChildForFamily(familyId, childId);
    if (!child) return fail("CHILD_NOT_FOUND", "This child was not found.");
    if (!(await isConsentConfirmed(familyId))) {
      return fail(
        "CONSENT_NOT_CONFIRMED",
        "Consent for your family was withdrawn, so this recap is no longer shown.",
      );
    }
    const [history, interests, batches] = await Promise.all([
      listTimedShelfHistoryForChild(childId),
      getInterestProfileForChild(childId),
      listConfirmedBatchesForChild(childId),
    ]);
    const start = periodStart(period, now());
    const lines = keepLines(history, start);
    return ok({
      child: { nickname: child.nickname, avatar: child.avatar },
      period,
      counts: countLines(lines),
      interests,
      batches: keepBatches(batches, start),
      lines,
    });
  } catch (error) {
    return fail(
      "LOAD_FAILED",
      "We couldn't load this recap just now.",
      logUnexpectedError("getRecapForParent", error),
    );
  }
}
