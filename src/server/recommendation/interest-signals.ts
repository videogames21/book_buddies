import "server-only";
import { listLatestNoteInterestKeys } from "@/server/accounts-family/parent-notes";
import {
  interestKeys,
  listRuleHistoryTags,
} from "@/server/catalog/rule-candidates";
import type { Tx } from "@/server/lib/db";
import {
  listRecentRatingSignals,
  listRecentShelfSignalBookIds,
} from "@/server/shelf/recommendation-signals";
import { GENRES, SUBJECTS, type LENGTHS } from "@/shared/catalog/tags";
import type { DeclineReason } from "@/shared/recommendation/reactions";
import { listReactionsForSignals } from "./reactions";
import { getQuizOnboardingWeights } from "./reading-profiles";
import type { InterestWeights } from "./rules";

// The signal sums of design/rec-field-values.md (ranking signals, OI-2), written once:
// the quiz ranks books with them (UC-REC-recommend-quiz-rules) and the child dashboard
// draws the child's interests from them (UC-SHLF-kid-dashboard). Worked out on every
// call and never saved. Owner read errors propagate.

type BookLength = (typeof LENGTHS)[number];

/** A difficulty or length decline gives +1 to the opposite length only. */
const declineLengths: Partial<Record<DeclineReason, BookLength>> = {
  tooEasy: "longer story",
  tooHard: "quick read",
};

const ratingWeights = {
  lovedIt: 1,
  likedIt: 1,
  okay: 0,
  notForMe: -1,
} as const;

/**
 * Every signal's adjustment for one child: per catalog genre or subject key, per
 * length, and the books the child last declined. With `tx` every read joins that
 * transaction, one at a time.
 */
export async function deriveInterestWeights(
  childId: string,
  tx?: Tx,
): Promise<InterestWeights & { byTag: Map<string, number> }> {
  const byTag = await getQuizOnboardingWeights(childId, tx);
  const noteKeys = await listLatestNoteInterestKeys(childId, tx);
  const shelfBookIds = await listRecentShelfSignalBookIds(childId, tx);
  const ratings = await listRecentRatingSignals(childId, tx);
  const reactions = await listReactionsForSignals(childId, tx);
  const history = await listRuleHistoryTags(
    [
      ...shelfBookIds,
      ...ratings.map(({ bookId }) => bookId),
      ...reactions.map(({ bookId }) => bookId),
    ],
    tx,
  );

  function add(keys: readonly string[], weight: number) {
    for (const key of keys) byTag.set(key, (byTag.get(key) ?? 0) + weight);
  }
  add(noteKeys, 1);
  for (const id of shelfBookIds) add(interestKeys(history.get(id)), 1);
  for (const { bookId, value } of ratings) {
    add(interestKeys(history.get(bookId)), ratingWeights[value]);
  }

  // The latest reaction per book (design/rec-field-values.md, ranking signals).
  const byLength = new Map<BookLength, number>();
  const declinedBookIds = new Set<string>();
  for (const { bookId, reaction, declineReason } of reactions) {
    const tags = history.get(bookId);
    if (reaction === "yes") add(interestKeys(tags), 2);
    if (reaction === "maybeLater") add(interestKeys(tags), 1);
    if (reaction !== "notForMe") continue;
    declinedBookIds.add(bookId);
    if (declineReason === "notInterested" && tags) {
      add(tags.subjects.length > 0 ? tags.subjects : tags.genres, -2);
    }
    if (declineReason === "notMyStyle" && tags) add(tags.genres, -2);
    const length = declineReason && declineLengths[declineReason];
    if (length) byLength.set(length, (byLength.get(length) ?? 0) + 1);
  }

  return { byTag, byLength, declinedBookIds };
}

/** The fixed interest list: the catalog's genres, then its subjects, in their own order. */
const INTEREST_LIST: readonly string[] = [...GENRES, ...SUBJECTS];

/** The most interests the dashboard draws (UC-SHLF-kid-dashboard 5c, team proposal). */
const MAX_INTERESTS = 6;

/**
 * The total at which an interest is drawn at full strength (team proposal, OI-2). Fixed,
 * never the child's strongest total, so a lone weak interest is not stretched to full
 * size (design/shlf.md, UC-SHLF-kid-dashboard).
 */
export const INTEREST_STRENGTH_CAP = 6;

/** `strength` is between 0 and 1 and is never shown as a number (§8.2.11). */
export type Interest = { key: string; label: string; strength: number };

/**
 * UC-SHLF-kid-dashboard step 5 (design/shlf.md): the child's current interests, strongest
 * first, ties in the fixed list's order, at most six (5c). An interest is current when
 * its summed signals are above zero, so one with only negative or zero signals is left
 * out. Worked out on every call; nothing is saved (POST-2). Returns no stored list. A
 * failed read throws (2a).
 */
export async function getInterestProfileForChild(
  childId: string,
  tx?: Tx,
): Promise<Interest[]> {
  const { byTag } = await deriveInterestWeights(childId, tx);
  return INTEREST_LIST.flatMap((key, order) => {
    const total = byTag.get(key) ?? 0;
    return total > 0 ? [{ key, total, order }] : [];
  })
    .sort((a, b) => b.total - a.total || a.order - b.order)
    .slice(0, MAX_INTERESTS)
    .map(({ key, total }) => ({
      key,
      label: key,
      strength: Math.min(1, total / INTEREST_STRENGTH_CAP),
    }));
}
