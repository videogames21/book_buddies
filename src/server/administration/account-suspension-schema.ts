import "server-only";
import type { Db } from "mongodb";
import { ensureCollection } from "@/server/lib/collections";
import { REINSTATEMENT_REASONS } from "@/shared/administration/reinstatement";

// The schema of Administration's `accountSuspensions` (design/adm.md, Reinstate-account
// data). Kept apart from account-suspensions.ts so the index setup script, which runs
// outside Next.js, loads no session code.

export const ACCOUNT_SUSPENSIONS = "accountSuspensions";

/** The use case that wrote the record; a `with-main-parent` record copies the Main Parent's. */
export const SUSPENSION_SOURCES = [
  "suspend-account",
  "suspend-parent-account",
  "flag-review",
] as const;

/**
 * One record per way an account is suspended: its `own`, or `with-main-parent` (OI-47).
 * Reinstatement closes a record and never deletes it (POST-1). The validator is the
 * backstop for the shape the design fixes (§8.2.5); `suspensionReason` is only a
 * non-empty string, since each suspend use case checks its own list (OI-92).
 */
export async function ensureAccountSuspensionIndexes(db: Db): Promise<void> {
  await ensureCollection(db, ACCOUNT_SUSPENSIONS, {
    bsonType: "object",
    required: [
      "accountKind",
      "accountId",
      "familyId",
      "scope",
      "state",
      "source",
      "suspensionReason",
      "suspendedAt",
      "suspendedBy",
    ],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      accountKind: { enum: ["child", "parent"] },
      // The internal child ID, or the parent's user ID as hex.
      accountId: { bsonType: "string", minLength: 1 },
      familyId: { bsonType: "objectId" },
      parentRole: { enum: ["main", "sub"] },
      scope: { enum: ["own", "with-main-parent"] },
      mainParentSuspensionId: { bsonType: "objectId" },
      state: { enum: ["open", "closed"] },
      source: { enum: [...SUSPENSION_SOURCES] },
      suspensionReason: { bsonType: "string", minLength: 1 },
      suspendedAt: { bsonType: "date" },
      suspendedBy: { bsonType: "string", minLength: 1 },
      escalationOpen: { bsonType: "bool" },
      reinstatedAt: { bsonType: "date" },
      reinstatedBy: { bsonType: "string", minLength: 1 },
      reinstatementReason: { enum: [...REINSTATEMENT_REASONS] },
    },
    allOf: [
      // `parentRole` exactly when the account is a parent.
      {
        oneOf: [
          {
            properties: { accountKind: { enum: ["parent"] } },
            required: ["parentRole"],
          },
          {
            properties: { accountKind: { enum: ["child"] } },
            not: { required: ["parentRole"] },
          },
        ],
      },
      // `mainParentSuspensionId` exactly when the record is with the Main Parent.
      {
        oneOf: [
          {
            properties: { scope: { enum: ["with-main-parent"] } },
            required: ["mainParentSuspensionId"],
          },
          {
            properties: { scope: { enum: ["own"] } },
            not: { required: ["mainParentSuspensionId"] },
          },
        ],
      },
      // The three reinstatement fields exactly when the record is closed.
      {
        oneOf: [
          {
            properties: { state: { enum: ["closed"] } },
            required: ["reinstatedAt", "reinstatedBy", "reinstatementReason"],
          },
          {
            properties: { state: { enum: ["open"] } },
            not: {
              anyOf: [
                { required: ["reinstatedAt"] },
                { required: ["reinstatedBy"] },
                { required: ["reinstatementReason"] },
              ],
            },
          },
        ],
      },
    ],
  });
  const collection = db.collection(ACCOUNT_SUSPENSIONS);
  // At most one open record of each scope per account (§8.2.8).
  await collection.createIndex(
    { accountKind: 1, accountId: 1, scope: 1 },
    {
      name: "open_per_scope_unique",
      unique: true,
      partialFilterExpression: { state: "open" },
    },
  );
  // The Main Parent check in isSuspended and 2c.
  await collection.createIndex(
    { familyId: 1, parentRole: 1, state: 1 },
    { name: "familyId_parentRole_state" },
  );
  // Closing the records suspended with a Main Parent (POST-5).
  await collection.createIndex(
    { mainParentSuspensionId: 1 },
    {
      name: "mainParentSuspensionId",
      partialFilterExpression: {
        mainParentSuspensionId: { $type: "objectId" },
      },
    },
  );
}
