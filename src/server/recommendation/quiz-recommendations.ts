import "server-only";
import { listExcludedBookIds } from "@/server/accounts-family/book-reports";
import { listRuleCandidates } from "@/server/catalog/rule-candidates";
import { getRuleQuizProfile } from "@/server/child-identity/child-identity";
import type { Tx } from "@/server/lib/db";
import type { QuizAnswers } from "@/shared/recommendation/quiz";
import { deriveInterestWeights } from "./interest-signals";
import { rankRuleCandidates } from "./rules";

type QuizRanking =
  | { outcome: "ranked"; bookIds: string[] }
  | { outcome: "profileIncomplete" | "noMatches" };

/**
 * The read and ranking step of a submission. The server action checks the
 * child session and the batch writer takes the child and consent locks before calling this with its
 * transaction. Owner read errors propagate so a failed read can never save a batch.
 */
export async function rankQuizBooks(
  childId: string,
  answers: QuizAnswers,
  tx: Tx,
): Promise<QuizRanking> {
  const profile = await getRuleQuizProfile(childId, tx);
  if (!profile) return { outcome: "profileIncomplete" };

  const excluded = await listExcludedBookIds(childId, tx);
  const candidates = await listRuleCandidates(
    profile.age,
    answers,
    excluded,
    tx,
  );
  if (candidates.length === 0) return { outcome: "noMatches" };

  const weights = await deriveInterestWeights(childId, tx);
  const bookIds = rankRuleCandidates(candidates, profile, weights);
  return { outcome: "ranked", bookIds };
}
