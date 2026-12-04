import { ObjectId, type ClientSession } from "mongodb";
import { getDb } from "@/server/lib/db";

// Invented suspension records in the shape design/adm.md fixes. No suspend use case is
// built yet, so tests insert them directly (Reinstate-account acceptance cases).

export const SUSPENDED_AT = new Date("2026-11-20T15:00:00Z");
export const SUSPENDING_ADMIN = new ObjectId().toHexString();

type Account =
  | { kind: "child"; childId: string; familyId: string }
  | {
      kind: "parent";
      userId: string;
      familyId: string;
      parentRole: "main" | "sub";
    };

/** An account's own open suspension. Returns the record's ID. */
export async function insertOwnSuspension(
  account: Account,
  overrides: {
    escalationOpen?: boolean;
    source?: string;
    session?: ClientSession;
  } = {},
): Promise<ObjectId> {
  const { insertedId } = await getDb()
    .collection("accountSuspensions")
    .insertOne(
      {
        ...accountFields(account),
        scope: "own",
        state: "open",
        source: overrides.source ?? "suspend-account",
        suspensionReason: "conduct",
        suspendedAt: SUSPENDED_AT,
        suspendedBy: SUSPENDING_ADMIN,
        ...(overrides.escalationOpen !== undefined && {
          escalationOpen: overrides.escalationOpen,
        }),
      },
      { session: overrides.session },
    );
  return insertedId;
}

/**
 * The record UC-ADM-suspend-parent-account writes for an account suspended with its
 * Main Parent, copying the Main Parent's source, reason, date and admin (POST-3).
 */
export async function insertWithMainParentSuspension(
  account: Account,
  mainParentSuspensionId: ObjectId,
  session?: ClientSession,
): Promise<ObjectId> {
  const { insertedId } = await getDb()
    .collection("accountSuspensions")
    .insertOne(
      {
        ...accountFields(account),
        scope: "with-main-parent",
        mainParentSuspensionId,
        state: "open",
        source: "suspend-parent-account",
        suspensionReason: "conduct",
        suspendedAt: SUSPENDED_AT,
        suspendedBy: SUSPENDING_ADMIN,
      },
      { session },
    );
  return insertedId;
}

/** The account a fixture record belongs to, as the reinstatement request names it. */
export type SuspendableAccount = Account;

function accountFields(account: Account) {
  return account.kind === "child"
    ? {
        accountKind: "child",
        accountId: account.childId,
        familyId: new ObjectId(account.familyId),
      }
    : {
        accountKind: "parent",
        accountId: account.userId,
        familyId: new ObjectId(account.familyId),
        parentRole: account.parentRole,
      };
}
