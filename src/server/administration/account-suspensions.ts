import "server-only";
import { ObjectId } from "mongodb";
import { getFamilyIdForChild } from "@/server/accounts-family/child-accounts";
import { getParentForAdmin } from "@/server/identity-access/parent-accounts";
import { getDb, type Tx } from "@/server/lib/db";
import type { ReinstatementReason } from "@/shared/administration/reinstatement";
import {
  ACCOUNT_SUSPENSIONS,
  type SUSPENSION_SOURCES,
} from "./account-suspension-schema";

// Administration's suspension records (UC-ADM-reinstate-account, design/adm.md). The only
// code that touches `accountSuspensions` (§8.2.4). Access is derived: an account is
// suspended while it has an open `own` record or, for a child or Sub Parent, the family's
// Main Parent has one (OI-47). The `with-main-parent` records are history and the admin's
// page; nothing reads them to decide access.

export type AccountKind = "child" | "parent";

export type SuspensionRecord = {
  _id: ObjectId;
  accountKind: AccountKind;
  accountId: string;
  familyId: ObjectId;
  parentRole?: "main" | "sub";
  scope: "own" | "with-main-parent";
  mainParentSuspensionId?: ObjectId;
  state: "open" | "closed";
  source: (typeof SUSPENSION_SOURCES)[number];
  suspensionReason: string;
  suspendedAt: Date;
  suspendedBy: string;
  escalationOpen?: boolean;
  reinstatedAt?: Date;
  reinstatedBy?: string;
  reinstatementReason?: ReinstatementReason;
};

/** An account as the suspension checks see it: who it is and which family it is in. */
export type ResolvedAccount =
  | { kind: "child"; accountId: string; familyId: string }
  | {
      kind: "parent";
      accountId: string;
      familyId: string;
      parentRole: "main" | "sub";
    };

export function suspensions() {
  return getDb().collection<SuspensionRecord>(ACCOUNT_SUSPENSIONS);
}

/**
 * The child or parent account behind `kind` and `accountId`, or null when there is none
 * (1a). A child is found by its internal child ID through Accounts & Family, a parent by
 * user ID through Identity & Access; no child detail is read.
 */
export async function resolveAccount(
  kind: AccountKind,
  accountId: string,
  tx?: Tx,
): Promise<ResolvedAccount | null> {
  if (kind === "child") {
    const familyId = await getFamilyIdForChild(accountId, tx);
    return familyId ? { kind, accountId, familyId } : null;
  }
  const parent = await getParentForAdmin(accountId, tx);
  return parent
    ? {
        kind,
        accountId,
        familyId: parent.familyId,
        parentRole: parent.parentRole,
      }
    : null;
}

/** The family's Main Parent's open own suspension, if any (2c; found by `parentRole`). */
export async function findOpenMainParentSuspension(
  familyId: string,
  tx?: Tx,
): Promise<SuspensionRecord | null> {
  return suspensions().findOne(
    {
      familyId: new ObjectId(familyId),
      parentRole: "main",
      accountKind: "parent",
      scope: "own",
      state: "open",
    },
    { session: tx },
  );
}

/** Whether the account depends on its Main Parent: a child or a Sub Parent (OI-47). */
export function followsMainParent(account: ResolvedAccount): boolean {
  return account.kind === "child" || account.parentRole === "sub";
}

/**
 * The one read every sign-in check calls (the suspend designs add it to them). True while
 * the account has an open own record, or it is a child or Sub Parent and its Main Parent
 * has one. A Sub Parent's own suspension does not suspend the children.
 */
export async function isSuspended(
  kind: AccountKind,
  accountId: string,
): Promise<boolean> {
  const own = await suspensions().findOne(
    { accountKind: kind, accountId, scope: "own", state: "open" },
    { projection: { _id: 1 } },
  );
  if (own) return true;
  const account = await resolveAccount(kind, accountId);
  if (!account || !followsMainParent(account)) return false;
  return (await findOpenMainParentSuspension(account.familyId)) !== null;
}

/**
 * UC-PAR-delete-kid-account: deletes the child's suspension records in the deletion's
 * transaction (§8.2.8). Data deletion keeps them (OI-90).
 */
export async function deleteChildRecords(
  tx: Tx,
  childId: string,
): Promise<void> {
  await suspensions().deleteMany(
    { accountKind: "child", accountId: childId },
    { session: tx },
  );
}
