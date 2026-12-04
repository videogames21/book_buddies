"use server";

import { revalidatePath } from "next/cache";
import {
  reinstateAccount as reinstate,
  type ReinstateCode,
  type Reinstated,
} from "@/server/administration/account-suspensions";
import {
  requireAdmin,
  type AdminSessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, type ActionResult } from "@/server/lib/action-result";
import {
  parseReinstatement,
  type ReinstatementInputCode,
} from "@/shared/administration/reinstatement";
import { accountPath } from "../access";

export type ReinstateAccountCode =
  | AdminSessionErrorCode
  | ReinstatementInputCode
  | ReinstateCode;

const inputMessages: Record<ReinstatementInputCode, string> = {
  ACCOUNT_NOT_FOUND: "No account matches.",
  CONFIRMATION_REQUIRED: "Confirm the reinstatement.",
  REASON_REQUIRED: "Choose a reason.",
  SUSPENSION_CHANGED:
    "This account's suspension has changed. Refresh the page before reinstating.",
};

/**
 * UC-ADM-reinstate-account steps 5 to 8. Session and role first, then validation, then
 * Administration (§8.2.3). The admin comes from the session, never the request. Success
 * revalidates the account's page, which then shows the new status (step 8).
 */
export async function reinstateAccount(
  input: unknown,
): Promise<ActionResult<Reinstated, ReinstateAccountCode>> {
  const admin = await requireAdmin();
  if (!admin.ok) return admin;

  const parsed = parseReinstatement(input);
  if (!parsed.ok) return fail(parsed.code, inputMessages[parsed.code]);

  const result = await reinstate(admin.data, parsed.data);
  if (result.ok) {
    revalidatePath(accountPath(parsed.data.accountKind, parsed.data.accountId));
  }
  return result;
}
