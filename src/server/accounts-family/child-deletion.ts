import "server-only";
import { MongoError, MongoErrorLabel } from "mongodb";
import { deleteChildRecords as deleteSuspensions } from "@/server/administration/account-suspensions";
import { appendChildDeletedAudit } from "@/server/audit/audit-log";
import { deleteChildRecords as deleteChildIdentity } from "@/server/child-identity/child-identity";
import { deleteChildSignIn } from "@/server/identity-access/child-credentials";
import { deleteChildDataConfirmations } from "@/server/identity-access/child-data-confirmations";
import type { ParentSession } from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { withTransaction, type Tx } from "@/server/lib/db";
import { logUnexpectedError } from "@/server/lib/log";
import { deleteChildRecords as deleteChildNotices } from "@/server/notification/child-notices";
import { deleteChildRecords as deleteParentNotices } from "@/server/notification/parent-warnings";
import { deleteChildRecords as deleteBatches } from "@/server/recommendation/batches";
import { deleteChildRecords as deleteReactions } from "@/server/recommendation/reactions";
import { deleteChildRecords as deleteReadingProfile } from "@/server/recommendation/reading-profiles";
import { deleteChildRecords as deleteNoteFlags } from "@/server/safety-flagging/note-flags";
import { deleteChildRecords as deleteShelfRecords } from "@/server/shelf/shelf-collections";
import { childAccountExists, deleteChildForFamily } from "./child-accounts";
import { markChildRemoved } from "./families";
import { deleteChildRecords as deleteBookReports } from "./book-reports";
import { deleteChildRecords as deleteParentNotes } from "./parent-notes";
import { deleteChildRecords as deleteSuggestions } from "./suggestions";

// UC-PAR-delete-kid-account step 5: one transaction deletes the child account and every
// record any component holds for the child (architecture §8.2.8, FR-DATA-removal). Each
// component deletes only its own collections (§8.2.4). This list is the only place they
// are all called: a component that starts storing records keyed by the child ID adds
// its deleteChildRecords here, and the completeness test fails until it does. Its
// writes for the child must also call lockChildForWrite first (child-accounts.ts), or
// a write racing this deletion can leave a record behind; child sign-in's sessions are
// the next such write (review of #125).
const DELETE_CHILD_RECORDS: readonly ((
  tx: Tx,
  childId: string,
) => Promise<void>)[] = [
  deleteChildSignIn, // Identity & Access: credential, sessions and their end records, throttle rows (POST-1)
  deleteChildDataConfirmations,
  deleteChildIdentity, // Child Identity Store
  deleteParentNotes, // Accounts & Family
  deleteSuggestions, // Accounts & Family: parent suggestions (UC-PAR-suggest-book)
  deleteBookReports, // Accounts & Family: exclusions; reports kept without child or comment
  deleteNoteFlags, // Safety Flagging, a flag of any status (5a)
  deleteReadingProfile, // Recommendation
  deleteBatches, // Recommendation: batches of any status
  deleteReactions, // Recommendation: reactions and decline reasons (UC-REC-kid-review)
  deleteShelfRecords, // Shelf
  deleteChildNotices, // Notification
  deleteParentNotices, // Notification: parent notices about the child (UC-ADM-reinstate-account)
  deleteSuspensions, // Administration: suspension records, open or closed (OI-90)
];

class ChildNotFoundError extends Error {}

export type DeleteChildCode =
  | "NOT_MAIN_PARENT"
  | "CHILD_NOT_FOUND"
  | "DELETE_FAILED"
  | "DELETE_UNCONFIRMED";

const DELETE_FAILED_MESSAGE =
  "We couldn't delete the account. Nothing was deleted; please try again.";
const DELETE_UNCONFIRMED_MESSAGE =
  "We couldn't confirm whether the account was deleted. Reload the page to check before trying again.";

/**
 * Deletes one child of the session's family and everything held about them, all or
 * nothing (5b). Only the Main Parent may (1a). Consent need not be active
 * (UC-PAR-revoke-consent 2a). The child account goes first, conditionally on its family,
 * so a double submit or a foreign child finds nothing and gets CHILD_NOT_FOUND.
 * Callers have checked the password and nickname (step 3); this function does not.
 */
export async function deleteChild(
  parent: ParentSession,
  childId: string,
): Promise<ActionResult<null, DeleteChildCode>> {
  if (parent.parentRole !== "main") {
    return fail(
      "NOT_MAIN_PARENT",
      "Only the Main Parent can delete a child's account.",
    );
  }
  try {
    await withTransaction(async (tx) => {
      if (!(await deleteChildForFamily(tx, parent.familyId, childId))) {
        throw new ChildNotFoundError();
      }
      for (const deleteRecords of DELETE_CHILD_RECORDS) {
        await deleteRecords(tx, childId);
      }
      await markChildRemoved(tx, parent.familyId, childId); // POST-4
      await appendChildDeletedAudit(tx, parent.userId, childId); // POST-5
      // Step 6: a notice for each Sub Parent. No Sub Parent accounts or in-app notices
      // exist yet (UC-PAR-create-sub-parent-account), so there is no one to notify.
    });
    return ok(null);
  } catch (err) {
    if (err instanceof ChildNotFoundError) {
      return fail("CHILD_NOT_FOUND", "We couldn't find that child.");
    }
    const errorId = logUnexpectedError("deleteChild", err);
    if (
      err instanceof MongoError &&
      err.hasErrorLabel(MongoErrorLabel.UnknownTransactionCommitResult)
    ) {
      return confirmOutcome(parent.familyId, childId, errorId);
    }
    return fail("DELETE_FAILED", DELETE_FAILED_MESSAGE, errorId);
  }
}

/**
 * 5b, when MongoDB cannot say whether the commit happened (the driver has already
 * retried it). The transaction is all or nothing, so a majority read that finds the
 * child account gone means the deletion committed: `ok`. A child still there is not
 * proof of a rollback, because the commit can still become visible after the read
 * (Pradeep's review of #125, as in #135), so that, like a failed read, is
 * `DELETE_UNCONFIRMED`, never "Nothing was deleted". `DELETE_FAILED` is kept for errors
 * whose rollback is known.
 */
async function confirmOutcome(
  familyId: string,
  childId: string,
  errorId: string,
): Promise<ActionResult<null, DeleteChildCode>> {
  try {
    if (!(await childAccountExists(familyId, childId))) return ok(null);
  } catch (readErr) {
    logUnexpectedError("deleteChild.confirmOutcome", readErr);
  }
  return fail("DELETE_UNCONFIRMED", DELETE_UNCONFIRMED_MESSAGE, errorId);
}
