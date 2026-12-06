import "server-only";
import {
  getChildForFamily,
  isConsentConfirmed,
} from "@/server/accounts-family/child-accounts";
import {
  requireParent,
  type ParentSession,
  type SessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";

// Who may open or save a child's reading profile: a signed-in parent, Main or Sub, of
// the child's family (PRE-1, PRE-2; architecture §8.1). The page and the action both
// run this. Kept out of actions.ts, because every export of a "use server" file is
// callable.

export type ChildAccess = {
  session: ParentSession;
  child: NonNullable<Awaited<ReturnType<typeof getChildForFamily>>>;
};

export type ChildAccessCode = SessionErrorCode | "CHILD_NOT_FOUND";

/** Longer than any child ID; anything longer is refused before a query (design/rec.md). */
const MAX_CHILD_ID_LENGTH = 100;

/**
 * Session, then the family check. A foreign, unknown or malformed child gets the same
 * answer, and a malformed one never reaches a query.
 */
export async function requireOwnChild(
  childId: unknown,
): Promise<ActionResult<ChildAccess, ChildAccessCode>> {
  const session = await requireParent();
  if (!session.ok) return session;
  const child =
    typeof childId === "string" && childId.length <= MAX_CHILD_ID_LENGTH
      ? await getChildForFamily(session.data.familyId, childId)
      : null;
  if (!child) return fail("CHILD_NOT_FOUND", "We couldn't find that child.");
  return ok({ session: session.data, child });
}

export type ConsentAccessCode = ChildAccessCode | "CONSENT_NOT_CONFIRMED";

/**
 * The family's consent must also be confirmed and not revoked (PRE-4, 5b). Each action
 * passes its own refusal sentence.
 */
export async function requireOwnChildWithConsent(
  childId: unknown,
  consentMessage: string,
): Promise<ActionResult<ChildAccess, ConsentAccessCode>> {
  const access = await requireOwnChild(childId);
  if (!access.ok) return access;
  if (!(await isConsentConfirmed(access.data.session.familyId))) {
    return fail("CONSENT_NOT_CONFIRMED", consentMessage);
  }
  return access;
}
