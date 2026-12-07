"use server";

import {
  endCurrentSession,
  requireAdmin,
  requireParent,
  setSessionCookie,
  type AdminSessionErrorCode,
} from "@/server/identity-access/sessions";
import {
  signInMainParent,
  type SignInCode,
} from "@/server/identity-access/sign-in";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logSecurityEvent, logUnexpectedError } from "@/server/lib/log";
import { signInSchema } from "./schema";

export type SignInParentCode = SignInCode | "SIGN_IN_FAILED";

/**
 * A Main Parent's sign-in (OI-44). Open to anyone, so there is no session check;
 * validation, then Identity & Access (§8.2.3). A malformed email or password gets the
 * same answer as a wrong one.
 */
export async function signInParent(
  input: unknown,
): Promise<ActionResult<null, SignInParentCode>> {
  try {
    const parsed = signInSchema.safeParse(input);
    if (!parsed.success) {
      logSecurityEvent("sign-in-refused", "INVALID_CREDENTIALS");
      return fail(
        "INVALID_CREDENTIALS",
        "That email or password is incorrect.",
      );
    }
    const result = await signInMainParent(
      parsed.data.email,
      parsed.data.password,
    );
    if (!result.ok) {
      logSecurityEvent("sign-in-refused", result.error.code);
      return result;
    }
    await setSessionCookie(result.data);
    return ok(null);
  } catch (err) {
    return fail(
      "SIGN_IN_FAILED",
      "We couldn't sign you in. Please try again.",
      logUnexpectedError("signInParent", err),
    );
  }
}

export type SignOutCode = "NOT_SIGNED_IN" | "SIGN_OUT_FAILED";

/**
 * Sign-out (OI-44): a signed-in parent ends their own session. The session document is
 * deleted, not only the cookie, so the token stops working everywhere at once.
 */
export async function signOutParent(): Promise<
  ActionResult<null, SignOutCode>
> {
  try {
    const session = await requireParent();
    if (!session.ok) return fail("NOT_SIGNED_IN", "You are not signed in.");
    await endCurrentSession();
    return ok(null);
  } catch (err) {
    return fail(
      "SIGN_OUT_FAILED",
      "We couldn't sign you out. Please try again.",
      logUnexpectedError("signOutParent", err),
    );
  }
}

export type SignOutAdminCode = AdminSessionErrorCode | "SIGN_OUT_FAILED";

/**
 * Sign out on every admin page (§8.2.12; review of #218). An admin ends their own
 * session as a parent does: the session document is deleted, not only the cookie. Any
 * other role is refused and nothing is deleted (§8.1).
 */
export async function signOutAdmin(): Promise<
  ActionResult<null, SignOutAdminCode>
> {
  try {
    const admin = await requireAdmin();
    if (!admin.ok) return admin;
    await endCurrentSession();
    return ok(null);
  } catch (err) {
    return fail(
      "SIGN_OUT_FAILED",
      "We couldn't sign you out. Please try again.",
      logUnexpectedError("signOutAdmin", err),
    );
  }
}
