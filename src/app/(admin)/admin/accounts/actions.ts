"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  findAccountsForAdmin,
  reinstateAccount as reinstate,
  type AccountMatch,
  type ReinstateCode,
  type Reinstated,
} from "@/server/administration/account-suspensions";
import {
  requireAdmin,
  type AdminSessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import {
  parseReinstatement,
  type ReinstatementInputCode,
} from "@/shared/administration/reinstatement";
import { accountPath } from "../access";

export type ReinstateAccountCode =
  AdminSessionErrorCode | ReinstatementInputCode | ReinstateCode;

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
 * revalidates the account's page, which then shows the new status (step 8). The action
 * never throws (§8.2.1): an unexpected error before the transaction is REINSTATE_FAILED
 * with an error ID, and a failed revalidation after a commit is logged, not reported,
 * because the account is already reinstated and a retry would be NOT_SUSPENDED.
 */
export async function reinstateAccount(
  input: unknown,
): Promise<ActionResult<Reinstated, ReinstateAccountCode>> {
  try {
    const admin = await requireAdmin();
    if (!admin.ok) return admin;

    const parsed = parseReinstatement(input);
    if (!parsed.ok) return fail(parsed.code, inputMessages[parsed.code]);

    const result = await reinstate(admin.data, parsed.data);
    if (result.ok) {
      try {
        revalidatePath(
          accountPath(parsed.data.accountKind, parsed.data.accountId),
        );
      } catch (err) {
        logUnexpectedError("reinstateAccount refresh", err);
      }
    }
    return result;
  } catch (err) {
    const errorId = logUnexpectedError("reinstateAccount action", err);
    return fail(
      "REINSTATE_FAILED",
      `We couldn't reinstate the account. Nothing was changed; please try again. Error ID ${errorId}.`,
      errorId,
    );
  }
}

/** The longest query the lookup tries; a longer one matches nothing (1a). */
const MAX_QUERY_LENGTH = 254;

const lookupSchema = z.object({
  query: z.string().trim().min(1),
});

export type FindAccountsCode =
  AdminSessionErrorCode | "INVALID_INPUT" | "LOOKUP_FAILED";

export type FoundAccounts = { query: string; matches: AccountMatch[] };

/**
 * UC-ADM-reinstate-account step 1 (review of #218). A server action, so the query travels
 * in a POST body and never in the page's URL, its history or a request log (§8.2.7).
 * Session and role first, then validation, then Administration (§8.2.3). The query is
 * trimmed; empty is INVALID_INPUT, and over 254 characters matches nothing (1a). A failed
 * read is LOOKUP_FAILED with an error ID, and the query is never logged.
 */
export async function findAccounts(
  input: unknown,
): Promise<ActionResult<FoundAccounts, FindAccountsCode>> {
  try {
    const admin = await requireAdmin();
    if (!admin.ok) return admin;

    const parsed = lookupSchema.safeParse(input);
    if (!parsed.success) {
      return fail(
        "INVALID_INPUT",
        "Type an account reference, or a parent's email, username or full name.",
      );
    }
    const { query } = parsed.data;
    if (query.length > MAX_QUERY_LENGTH) {
      return ok({ query: query.slice(0, MAX_QUERY_LENGTH), matches: [] });
    }
    return ok({ query, matches: await findAccountsForAdmin(query) });
  } catch (err) {
    const errorId = logUnexpectedError("findAccounts", err);
    return fail(
      "LOOKUP_FAILED",
      `We couldn't search the accounts. Please try again. Error ID ${errorId}.`,
      errorId,
    );
  }
}

/** What the lookup form shows after a search: the query, its matches, or a refusal. */
export type AccountLookupState = {
  query: string;
  matches: AccountMatch[] | null;
  message?: string;
};

/**
 * The lookup form's action, through `useActionState`: it posts the search box in a POST
 * body, before hydration or without JavaScript too, as the suggest form does (review of
 * #147). Every check is `findAccounts`'s.
 */
export async function searchAccounts(
  _previous: AccountLookupState,
  formData: FormData,
): Promise<AccountLookupState> {
  const raw = formData.get("q");
  const typed = typeof raw === "string" ? raw : "";
  const result = await findAccounts({ query: typed });
  if (result.ok) return { ...result.data };
  return { query: typed.trim(), matches: null, message: result.error.message };
}
