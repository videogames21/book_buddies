"use server";

import { z } from "zod";
import { getChildForFamily } from "@/server/accounts-family/child-accounts";
import { readChildData } from "@/server/accounts-family/child-data";
import { revokeChildDataConfirmation } from "@/server/identity-access/child-data-confirmations";
import { verifyParentPassword } from "@/server/identity-access/parent-reauth";
import {
  findCurrentParentSessionId,
  requireParent,
} from "@/server/identity-access/sessions";
import { fail, ok } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";

const reviewSchema = z.strictObject({
  childId: z.uuid(),
  password: z.string().min(1).max(128),
});
const confirmationSchema = z.strictObject({
  childId: z.uuid(),
  token: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
});

export async function reviewChildData(input: unknown) {
  try {
    const parent = await requireParent();
    if (!parent.ok) return parent;
    const parsed = reviewSchema.safeParse(input);
    if (!parsed.success)
      return fail(
        "INVALID_INPUT",
        "Choose a child and enter your own password.",
      );
    const { childId, password } = parsed.data;
    if (!(await getChildForFamily(parent.data.familyId, childId))) {
      return fail("CHILD_NOT_FOUND", "We couldn't find that child.");
    }
    const credential = await verifyParentPassword(parent.data, password);
    if (!credential.ok) return credential;
    const sessionId = await findCurrentParentSessionId(parent.data);
    if (!sessionId) return fail("NOT_SIGNED_IN", "Please sign in.");
    const result = await readChildData({
      parent: parent.data,
      childId,
      sessionId,
    });
    if (!result.ok) return result;
    const { json, confirmation } = result.data;
    if (!confirmation)
      return fail(
        "LOAD_FAILED",
        "We couldn't load the child's data. Try again.",
      );
    return ok({ json, confirmation });
  } catch (error) {
    return fail(
      "LOAD_FAILED",
      "We couldn't complete the request. Try again.",
      logUnexpectedError("reviewChildData", error),
    );
  }
}

export async function exportChildData(input: unknown) {
  try {
    const parent = await requireParent();
    if (!parent.ok) return parent;
    const parsed = confirmationSchema.safeParse(input);
    if (!parsed.success)
      return fail("INVALID_INPUT", "Choose a child to review.");
    const { childId, token } = parsed.data;
    if (!token)
      return fail(
        "REVIEW_REQUIRED",
        "Review the child's data again before downloading a copy.",
      );
    const sessionId = await findCurrentParentSessionId(parent.data);
    if (!sessionId) return fail("NOT_SIGNED_IN", "Please sign in.");
    const result = await readChildData(
      { parent: parent.data, childId, sessionId },
      token,
    );
    return result.ok ? ok(result.data.json) : result;
  } catch (error) {
    return fail(
      "EXPORT_FAILED",
      "We couldn't prepare the download. Try again.",
      logUnexpectedError("exportChildData", error),
    );
  }
}

export async function endChildDataReview(input: unknown) {
  try {
    const parent = await requireParent();
    if (!parent.ok) return parent;
    const parsed = confirmationSchema.safeParse(input);
    if (!parsed.success)
      return fail("INVALID_INPUT", "We couldn't close this review.");
    const { childId, token } = parsed.data;
    if (!token) return ok(null);
    const sessionId = await findCurrentParentSessionId(parent.data);
    if (!sessionId) return fail("NOT_SIGNED_IN", "Please sign in.");
    await revokeChildDataConfirmation(
      { parent: parent.data, childId, sessionId },
      token,
    );
    return ok(null);
  } catch (error) {
    return fail(
      "REVIEW_CLOSE_FAILED",
      "We couldn't close this review. Try again.",
      logUnexpectedError("endChildDataReview", error),
    );
  }
}
