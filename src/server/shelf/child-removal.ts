import "server-only";
import { MongoError } from "mongodb";
import {
  getFamilyIdForChild,
  lockChildForWrite,
} from "@/server/accounts-family/child-accounts";
import { lockConsentForWrite } from "@/server/accounts-family/families";
import type { ChildSession } from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { withTransaction } from "@/server/lib/db";
import { logUnexpectedError } from "@/server/lib/log";
import { removeShelfEntryInTx } from "./shelf-entries";

// UC-SHLF-kid-remove-book step 5 (design/shlf.md). The child is the session's, never a
// parameter (§8.1). Only the shelf entry is deleted: no notice (OI-83), no audit entry,
// no exclusion (OI-72) and no report, and the rating and finish confirmation stay
// (POST-2, POST-4).

export type ChildRemovalErrorCode =
  | "CHILD_NOT_FOUND"
  | "CONSENT_NOT_CONFIRMED"
  | "ALREADY_OFF_SHELF"
  | "SAVE_FAILED"
  | "OUTCOME_UNKNOWN";

type RefusalCode = Exclude<
  ChildRemovalErrorCode,
  "SAVE_FAILED" | "OUTCOME_UNKNOWN"
>;

const ASK_A_GROWN_UP = "Something went wrong. Please ask a grown-up.";

/** 5a, outcome unknown: the server's one copy, which the action's own catch also uses. */
export const LOOK_AT_YOUR_SHELF =
  "We’re not sure that worked. Look at your shelf to check.";

const MESSAGES: Record<ChildRemovalErrorCode, string> = {
  CHILD_NOT_FOUND: ASK_A_GROWN_UP,
  CONSENT_NOT_CONFIRMED: ASK_A_GROWN_UP,
  ALREADY_OFF_SHELF: "This book is already off your shelf.",
  SAVE_FAILED:
    "That didn’t work. Your book is still on your shelf. You can try again.",
  OUTCOME_UNKNOWN: LOOK_AT_YOUR_SHELF,
};

/** Ends the transaction with a refusal; it is not transient, so the driver does not rerun it. */
class RemovalRefused extends Error {
  constructor(readonly code: RefusalCode) {
    super(code);
  }
}

/** The driver could not learn whether the commit applied (5a, outcome unknown). */
function isOutcomeUnknown(err: unknown): boolean {
  return (
    err instanceof MongoError &&
    err.hasErrorLabel("UnknownTransactionCommitResult")
  );
}

/**
 * One transaction, in the order `recordRating` uses: the child lock (5b), the family,
 * the consent lock (5b), then the delete that alone decides 1a. A refusal aborts it, so
 * neither lock's increment is kept. The callback holds no state outside the
 * transaction, so a rerun after a conflict is harmless.
 *
 * 5a: any other error ended the transaction before it committed, so nothing was kept and
 * the answer is `SAVE_FAILED`; only an error labelled `UnknownTransactionCommitResult`
 * leaves the outcome open, and that is `OUTCOME_UNKNOWN`.
 */
export async function removeBookForChild(
  childSession: ChildSession,
  { bookId }: { bookId: string },
): Promise<ActionResult<null, ChildRemovalErrorCode>> {
  const { childId } = childSession;
  try {
    await withTransaction(async (tx) => {
      if (!(await lockChildForWrite(tx, childId))) {
        throw new RemovalRefused("CHILD_NOT_FOUND");
      }
      const familyId = await getFamilyIdForChild(childId, tx);
      if (!familyId) throw new RemovalRefused("CHILD_NOT_FOUND");
      if (!(await lockConsentForWrite(tx, familyId))) {
        throw new RemovalRefused("CONSENT_NOT_CONFIRMED");
      }
      if (!(await removeShelfEntryInTx(tx, childId, bookId))) {
        throw new RemovalRefused("ALREADY_OFF_SHELF");
      }
    });
    return ok(null);
  } catch (err) {
    if (err instanceof RemovalRefused) {
      return fail(err.code, MESSAGES[err.code]);
    }
    const errorId = logUnexpectedError("removeBookForChild", err);
    return isOutcomeUnknown(err)
      ? fail("OUTCOME_UNKNOWN", MESSAGES.OUTCOME_UNKNOWN, errorId)
      : fail("SAVE_FAILED", MESSAGES.SAVE_FAILED, errorId);
  }
}
