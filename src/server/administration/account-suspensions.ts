import "server-only";
import {
  MongoError,
  MongoErrorLabel,
  MongoOperationTimeoutError,
  ObjectId,
} from "mongodb";
import { z } from "zod";
import {
  countChildrenForFamily,
  getFamilyIdForChild,
  isConsentConfirmed,
  lockChildForWrite,
} from "@/server/accounts-family/child-accounts";
import {
  lockConsentForWrite,
  lockFamilyForSuspension,
} from "@/server/accounts-family/families";
import { appendAudit } from "@/server/audit/audit-log";
import {
  findParentsForAdmin,
  getParentForAdmin,
  listParentIdsForFamily,
} from "@/server/identity-access/parent-accounts";
import type { AdminSession } from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { now } from "@/server/lib/clock";
import { getDb, withTransaction, type Tx } from "@/server/lib/db";
import { logUnexpectedError } from "@/server/lib/log";
import {
  createParentNoticeInTx,
  type ParentNotice,
} from "@/server/notification/parent-warnings";
import type {
  ReinstatementReason,
  ReinstatementRequest,
} from "@/shared/administration/reinstatement";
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
 * has one. A Sub Parent's own suspension does not suspend the children. A caller inside
 * its own transaction passes its `tx`, so every read sees the snapshot of the family
 * suspension lock it conflicts with (design/adm.md, suspend-parent-account).
 */
export async function isSuspended(
  kind: AccountKind,
  accountId: string,
  tx?: Tx,
): Promise<boolean> {
  const own = await suspensions().findOne(
    { accountKind: kind, accountId, scope: "own", state: "open" },
    { projection: { _id: 1 }, session: tx },
  );
  if (own) return true;
  const account = await resolveAccount(kind, accountId, tx);
  if (!account || !followsMainParent(account)) return false;
  return (await findOpenMainParentSuspension(account.familyId, tx)) !== null;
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

// ---------------------------------------------------------------------------------------
// The admin's reads (UC-ADM-reinstate-account steps 1 and 2, `BR-admin-limited-view`).
// They return IDs, statuses, reasons, dates and counts: never a child's nickname, age or
// grade, and for a child never a parent.

export type AccountStatusWord = "active" | "suspended";

export type AccountMatch =
  | { kind: "child"; accountId: string; status: AccountStatusWord }
  | {
      kind: "parent";
      accountId: string;
      parentRole: "main" | "sub";
      name?: string;
      email?: string;
      username?: string;
      status: AccountStatusWord;
      childAccounts: number;
    };

/** A child's account reference, checked as the reinstate action checks it. */
const CHILD_REFERENCE = z.uuid();

/**
 * Step 1. An exact match, ignoring case and surrounding spaces, on a child's account
 * reference, or on a parent's account reference, email, username or full name. A child
 * match carries its status only (`OI-89`); a parent match its own details, status and the
 * family's child-account count, never a child ID. No match is an empty list (1a).
 */
export async function findAccountsForAdmin(
  query: string,
): Promise<AccountMatch[]> {
  const q = query.trim();
  if (!q) return [];
  const matches: AccountMatch[] = [];
  const reference = q.toLowerCase();
  if (CHILD_REFERENCE.safeParse(reference).success) {
    const child = await resolveAccount("child", reference);
    if (child) {
      matches.push({
        kind: "child",
        accountId: child.accountId,
        status: (await isSuspended("child", child.accountId))
          ? "suspended"
          : "active",
      });
    }
  }
  for (const parent of await findParentsForAdmin(q)) {
    const [suspended, childAccounts] = await Promise.all([
      isSuspended("parent", parent.userId),
      countChildrenForFamily(parent.familyId),
    ]);
    matches.push({
      kind: "parent",
      accountId: parent.userId,
      parentRole: parent.parentRole,
      ...(parent.name !== undefined && { name: parent.name }),
      ...(parent.email !== undefined && { email: parent.email }),
      ...(parent.username !== undefined && { username: parent.username }),
      status: suspended ? "suspended" : "active",
      childAccounts,
    });
  }
  return matches;
}

/** The account's own open suspension, as the page shows it and the action names it. */
export type OwnSuspension = {
  suspensionId: string;
  reason: string;
  suspendedAt: Date;
  escalationOpen: boolean;
};

/** An open suspension with the Main Parent, with the reason and date copied into it. */
export type WithMainParentSuspension = {
  reason: string;
  suspendedAt: Date;
};

export type AccountStatus = {
  kind: AccountKind;
  accountId: string;
  /** Present for a parent only. */
  parentRole?: "main" | "sub";
  status: AccountStatusWord;
  own: OwnSuspension | null;
  withMainParent: WithMainParentSuspension | null;
  /** For a child or Sub Parent: whether its Main Parent has an open own suspension (2c). */
  mainParentSuspended?: boolean;
  /** A Sub Parent's Main Parent, for its link; never set for a child (`OI-89`). */
  mainParentId?: string;
  /** For a Main Parent with an open own suspension: accounts suspended with it (POST-5). */
  suspendedWithIt?: { accounts: number; alsoOnTheirOwn: number };
  /** For a child: whether the family's consent is confirmed and not revoked (PRE-2). */
  consentActive?: boolean;
  /** Whether the page offers Reinstate account (2a, 2c, PRE-2). */
  canReinstate: boolean;
};

/**
 * Step 2: the status and each open suspension shown separately, or null for an unknown
 * account (1a). The page offers **Reinstate account** only when `canReinstate`; the action
 * checks every condition again inside its transaction.
 */
export async function getAccountStatusForAdmin(
  kind: AccountKind,
  accountId: string,
): Promise<AccountStatus | null> {
  const account = await resolveAccount(kind, accountId);
  if (!account) return null;
  const open = await suspensions()
    .find(
      { accountKind: kind, accountId: account.accountId, state: "open" },
      {
        projection: {
          scope: 1,
          suspensionReason: 1,
          suspendedAt: 1,
          escalationOpen: 1,
          mainParentSuspensionId: 1,
        },
      },
    )
    .toArray();
  const ownRecord = open.find((row) => row.scope === "own");
  const withRecord = open.find((row) => row.scope === "with-main-parent");
  const own: OwnSuspension | null = ownRecord
    ? {
        suspensionId: ownRecord._id.toHexString(),
        reason: ownRecord.suspensionReason,
        suspendedAt: ownRecord.suspendedAt,
        escalationOpen: ownRecord.escalationOpen === true,
      }
    : null;
  const withMainParent: WithMainParentSuspension | null = withRecord
    ? {
        reason: withRecord.suspensionReason,
        suspendedAt: withRecord.suspendedAt,
      }
    : null;

  const follows = followsMainParent(account);
  const mainRecord = follows
    ? await findOpenMainParentSuspension(account.familyId)
    : null;
  const consentActive =
    account.kind === "child"
      ? await isConsentConfirmed(account.familyId)
      : undefined;

  let suspendedWithIt: AccountStatus["suspendedWithIt"];
  if (account.kind === "parent" && account.parentRole === "main" && ownRecord) {
    const linked = await suspensions()
      .find(
        { mainParentSuspensionId: ownRecord._id, state: "open" },
        { projection: { accountKind: 1, accountId: 1 } },
      )
      .toArray();
    const alsoOnTheirOwn = linked.length
      ? await suspensions().countDocuments({
          scope: "own",
          state: "open",
          $or: linked.map((row) => ({
            accountKind: row.accountKind,
            accountId: row.accountId,
          })),
        })
      : 0;
    suspendedWithIt = { accounts: linked.length, alsoOnTheirOwn };
  }

  return {
    kind: account.kind,
    accountId: account.accountId,
    ...(account.kind === "parent" && { parentRole: account.parentRole }),
    status: own || mainRecord ? "suspended" : "active",
    own,
    withMainParent,
    ...(follows && { mainParentSuspended: mainRecord !== null }),
    ...(account.kind === "parent" &&
      account.parentRole === "sub" &&
      mainRecord !== null && { mainParentId: mainRecord.accountId }),
    ...(suspendedWithIt && { suspendedWithIt }),
    ...(consentActive !== undefined && { consentActive }),
    canReinstate:
      own !== null && mainRecord === null && consentActive !== false,
  };
}

const TRANSACTION_TIMEOUT_MS = 5_000;

const refusals = {
  ACCOUNT_NOT_FOUND: "No account matches.",
  MAIN_PARENT_SUSPENDED:
    "This account can be reinstated only after its Main Parent is.",
  CONSENT_NOT_CONFIRMED:
    "This child's family has revoked consent, so the account cannot be reinstated.",
  NOT_SUSPENDED: "This account is not suspended. Its status is active.",
  SUSPENSION_CHANGED:
    "This account's suspension has changed. Refresh the page before reinstating.",
  ESCALATION_CONFIRMATION_REQUIRED:
    "The escalation is still marked open. Tick the box to confirm you have seen this.",
} as const;

export type ReinstateCode =
  keyof typeof refusals | "REINSTATE_FAILED" | "OUTCOME_UNKNOWN";

class Refused extends Error {
  constructor(readonly code: keyof typeof refusals) {
    super(code);
  }
}

export type Reinstated = {
  status: "active";
  /** For a Main Parent: accounts suspended with it that stay suspended on their own (POST-5). */
  staySuspendedCount: number;
};

/**
 * UC-ADM-reinstate-account steps 6 and 7, all or nothing (§8.2.8; 7a is folded into 6a).
 * In order: the account (1a); for a child or Sub Parent the family lock, then for a child
 * the child lock and the consent lock (PRE-2), then the Main Parent check (2c); then the
 * conditional close of the own record the page showed (2a, 2b, a stale page); for a Main
 * Parent every open record suspended with it (POST-5); one notice per parent of the
 * family; one audit entry per closed record. Every refusal throws, so the transaction
 * aborts and nothing it wrote, the lock counters included, remains. A write conflict
 * reruns the whole callback with a fresh snapshot (design/adm.md, Key decisions). A commit
 * whose outcome is unknown may have applied, notices and audit entries included, so it is
 * OUTCOME_UNKNOWN, which asks the admin to reload the page, never "nothing was changed".
 * With `timeoutMS` set, the driver keeps retrying such a commit until the time runs out
 * and then throws `MongoOperationTimeoutError` without the label (review of #206), so a
 * timeout is OUTCOME_UNKNOWN too; when it came before the commit, reloading is only
 * careful.
 */
export async function reinstateAccount(
  admin: AdminSession,
  request: ReinstatementRequest,
): Promise<ActionResult<Reinstated, ReinstateCode>> {
  try {
    const data = await withTransaction(
      (tx) => reinstateInTx(tx, admin, request),
      { timeoutMS: TRANSACTION_TIMEOUT_MS },
    );
    return ok(data);
  } catch (err) {
    if (err instanceof Refused) return fail(err.code, refusals[err.code]);
    const errorId = logUnexpectedError("reinstateAccount", err);
    if (
      err instanceof MongoOperationTimeoutError ||
      (err instanceof MongoError &&
        err.hasErrorLabel(MongoErrorLabel.UnknownTransactionCommitResult))
    ) {
      return fail(
        "OUTCOME_UNKNOWN",
        `We couldn't confirm whether the account was reinstated. Reload the page to see its current status before trying again. Error ID ${errorId}.`,
        errorId,
      );
    }
    return fail(
      "REINSTATE_FAILED",
      `We couldn't reinstate the account. Nothing was changed; please try again. Error ID ${errorId}.`,
      errorId,
    );
  }
}

async function reinstateInTx(
  tx: Tx,
  admin: AdminSession,
  request: ReinstatementRequest,
): Promise<Reinstated> {
  const account = await resolveAccount(
    request.accountKind,
    request.accountId,
    tx,
  );
  if (!account) throw new Refused("ACCOUNT_NOT_FOUND");

  if (followsMainParent(account)) {
    // The first write: a Main Parent's suspension writes it too, so the two conflict (2c).
    if (!(await lockFamilyForSuspension(tx, account.familyId))) {
      throw new Error("the family has no Consent Record");
    }
  }
  if (account.kind === "child") {
    // The notices carry the child's ID: a deletion racing this one wins (§8.2.8).
    if (!(await lockChildForWrite(tx, account.accountId))) {
      throw new Refused("ACCOUNT_NOT_FOUND");
    }
    if (!(await lockConsentForWrite(tx, account.familyId))) {
      throw new Refused("CONSENT_NOT_CONFIRMED");
    }
  }
  if (
    followsMainParent(account) &&
    (await findOpenMainParentSuspension(account.familyId, tx))
  ) {
    throw new Refused("MAIN_PARENT_SUSPENDED");
  }

  const closing = {
    state: "closed" as const,
    reinstatedAt: now(),
    reinstatedBy: admin.userId,
    reinstatementReason: request.reason,
  };
  const ownId = new ObjectId(request.suspensionId);
  const own = await suspensions().findOneAndUpdate(
    {
      _id: ownId,
      accountKind: account.kind,
      accountId: account.accountId,
      scope: "own",
      state: "open",
      // 2b: a suspension whose escalation is open closes only once acknowledged.
      ...(!request.escalationAcknowledged && {
        escalationOpen: { $ne: true },
      }),
    },
    { $set: closing },
    { projection: { _id: 1 }, session: tx },
  );
  if (!own) throw new Refused(await whyNotClosed(tx, account, ownId));
  const closedIds = [own._id];

  let staySuspendedCount = 0;
  if (account.kind === "parent" && account.parentRole === "main") {
    // POST-5: every account suspended with this Main Parent is reinstated with it.
    const withMain = await suspensions()
      .find(
        { mainParentSuspensionId: own._id, state: "open" },
        { projection: { _id: 1, accountKind: 1, accountId: 1 }, session: tx },
      )
      .toArray();
    if (withMain.length) {
      await suspensions().updateMany(
        { _id: { $in: withMain.map((row) => row._id) }, state: "open" },
        { $set: closing },
        { session: tx },
      );
      closedIds.push(...withMain.map((row) => row._id));
      staySuspendedCount = await suspensions().countDocuments(
        {
          scope: "own",
          state: "open",
          $or: withMain.map((row) => ({
            accountKind: row.accountKind,
            accountId: row.accountId,
          })),
        },
        { session: tx },
      );
    }
  }

  // Step 7: every parent of the family, the reinstated parent included (POST-3).
  const notice: ParentNotice =
    account.kind === "child"
      ? {
          kind: "account-reinstated",
          reason: request.reason,
          childId: account.accountId,
        }
      : {
          kind: "account-reinstated",
          reason: request.reason,
          subjectParentId: account.accountId,
          ...(staySuspendedCount > 0 && { othersStaySuspended: true as const }),
        };
  for (const parent of await listParentIdsForFamily(account.familyId, tx)) {
    await createParentNoticeInTx(tx, parent.userId, notice);
  }

  for (const recordId of closedIds) {
    await appendAudit(tx, {
      event: "account.reinstated",
      actorId: admin.userId,
      actorRole: "admin",
      recordId,
    });
  }
  return { status: "active", staySuspendedCount };
}

/**
 * Why the conditional close matched nothing, read in the same snapshot: no open own
 * record is 2a, another one is a stale page, and the same one still open can only be an
 * unacknowledged escalation (2b).
 */
async function whyNotClosed(
  tx: Tx,
  account: ResolvedAccount,
  ownId: ObjectId,
): Promise<keyof typeof refusals> {
  const open = await suspensions().findOne(
    {
      accountKind: account.kind,
      accountId: account.accountId,
      scope: "own",
      state: "open",
    },
    { projection: { _id: 1 }, session: tx },
  );
  if (!open) return "NOT_SUSPENDED";
  if (!open._id.equals(ownId)) return "SUSPENSION_CHANGED";
  return "ESCALATION_CONFIRMATION_REQUIRED";
}
