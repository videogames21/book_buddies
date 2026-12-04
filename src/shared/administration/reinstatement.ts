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
