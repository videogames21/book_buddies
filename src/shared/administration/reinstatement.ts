import { z } from "zod";

// UC-ADM-reinstate-account: the reinstatement reasons and their labels (Associated
// Information; team proposal, OI-92). Pure, so the admin's form, the server action and
// the parent's notification page share one list (§8.2.4). No free text: the reason is
// shown to parents (design/adm.md, Key decisions).

export const REINSTATEMENT_REASONS = [
  "suspension-in-error",
  "resolved-with-parent",
  "other",
] as const;

export type ReinstatementReason = (typeof REINSTATEMENT_REASONS)[number];

export const REINSTATEMENT_REASON_LABELS: Record<ReinstatementReason, string> =
  {
    "suspension-in-error": "Suspension in error",
    "resolved-with-parent": "Issue resolved with the parent",
    other: "Other",
  };

/**
 * The request the admin's confirmation sends (design/adm.md, API contract). `suspensionId`
 * is the own suspension the page showed; the server never takes the admin from here.
 */
export type ReinstatementRequest = {
  accountKind: "child" | "parent";
  accountId: string;
  suspensionId: string;
  reason: ReinstatementReason;
  escalationAcknowledged: boolean;
};

export type ReinstatementInputCode =
  | "ACCOUNT_NOT_FOUND"
  | "CONFIRMATION_REQUIRED"
  | "REASON_REQUIRED"
  | "SUSPENSION_CHANGED";

const OBJECT_ID = /^[0-9a-f]{24}$/;

const accountSchema = z.discriminatedUnion("accountKind", [
  z.object({
    accountKind: z.literal("child"),
    accountId: z.uuid(),
  }),
  z.object({
    accountKind: z.literal("parent"),
    accountId: z.string().regex(OBJECT_ID),
  }),
]);
const confirmedSchema = z.object({ confirmed: z.literal(true) });
const reasonSchema = z.object({ reason: z.enum(REINSTATEMENT_REASONS) });
const suspensionSchema = z.object({
  suspensionId: z.string().regex(OBJECT_ID),
});

/**
 * The one zod check of the request (§8.2.5), field by field in a fixed order so each
 * failure has its own code: the account (an unknown kind or a malformed ID is not found,
 * 1a), the confirmation, the reason (5b; a value off the list counts as none chosen),
 * then the suspension ID (a malformed one cannot be the one the page showed, so the page
 * is stale). Unknown fields are dropped.
 */
export function parseReinstatement(
  input: unknown,
):
  | { ok: true; data: ReinstatementRequest }
  | { ok: false; code: ReinstatementInputCode } {
  const account = accountSchema.safeParse(input);
  if (!account.success) return { ok: false, code: "ACCOUNT_NOT_FOUND" };
  if (!confirmedSchema.safeParse(input).success) {
    return { ok: false, code: "CONFIRMATION_REQUIRED" };
  }
  const reason = reasonSchema.safeParse(input);
  if (!reason.success) return { ok: false, code: "REASON_REQUIRED" };
  const suspension = suspensionSchema.safeParse(input);
  if (!suspension.success) return { ok: false, code: "SUSPENSION_CHANGED" };
  const escalation = z
    .object({ escalationAcknowledged: z.literal(true) })
    .safeParse(input);
  return {
    ok: true,
    data: {
      ...account.data,
      suspensionId: suspension.data.suspensionId,
      reason: reason.data.reason,
      escalationAcknowledged: escalation.success,
    },
  };
}

/**
 * Whether the confirmation's Confirm button is enabled (5b, 2b): a reason is chosen and,
 * when the suspension's escalation is open, its box is ticked. The action checks both
 * again; this only keeps the button honest.
 */
export function canConfirmReinstatement(form: {
  reason: string | null;
  escalationOpen: boolean;
  escalationAcknowledged: boolean;
}): boolean {
  if (
    form.reason === null ||
    !(REINSTATEMENT_REASONS as readonly string[]).includes(form.reason)
  ) {
    return false;
  }
  return !form.escalationOpen || form.escalationAcknowledged;
}

/**
 * Whether a refusal leaves the account page's status possibly out of date, so the
 * confirmation offers **Reload page** instead of Confirm: the outcome is unknown, the
 * suspension the page showed changed, or the account is no longer suspended. Confirming
 * again cannot succeed after any of these (review of #206).
 */
export function needsReloadAfter(code: string): boolean {
  return (
    code === "OUTCOME_UNKNOWN" ||
    code === "SUSPENSION_CHANGED" ||
    code === "NOT_SUSPENDED"
  );
}

// The suspending use cases' reasons (suspend-parent-account's list; the others are not
// designed yet). A reason not on it is shown as stored.
const SUSPENSION_REASON_LABELS: Partial<Record<string, string>> = {
  "repeated-false-reports": "Repeated false reports",
  misuse: "Misuse",
  other: "Other",
};

export function suspensionReasonLabel(reason: string): string {
  return SUSPENSION_REASON_LABELS[reason] ?? reason;
}
