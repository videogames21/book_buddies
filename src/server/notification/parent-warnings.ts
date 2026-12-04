import "server-only";
import { ObjectId, type Db } from "mongodb";
import type { ParentSession } from "@/server/identity-access/sessions";
import { now } from "@/server/lib/clock";
import { ensureCollection } from "@/server/lib/collections";
import { getDb, type Tx } from "@/server/lib/db";
import { REINSTATEMENT_REASONS } from "@/shared/administration/reinstatement";

const COLLECTION = "parentWarnings";

// A notice's `kind`. A stored warning with no `kind` predates the field and is read as
// a false-report warning, so there is no backfill (design/adm.md, Reinstate-account data).
export const PARENT_NOTICE_KINDS = [
  "false-report-warning",
  "account-reinstated",
] as const;

export async function ensureParentWarningIndexes(db: Db) {
  await ensureCollection(db, COLLECTION, {
    bsonType: "object",
    required: ["recipientId", "createdAt"],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      recipientId: { bsonType: "objectId" },
      createdAt: { bsonType: "date" },
      kind: { enum: [...PARENT_NOTICE_KINDS] },
      // A reinstatement notice is about one account: a child or a parent, never both.
      childId: { bsonType: "string", minLength: 1 },
      subjectParentId: { bsonType: "objectId" },
      reason: { enum: [...REINSTATEMENT_REASONS] },
      // Present, and true, when an account suspended with the Main Parent stays
      // suspended on its own (POST-5); the notice then says so.
      othersStaySuspended: { enum: [true] },
    },
    oneOf: [
      {
        properties: { kind: { enum: ["false-report-warning"] } },
        not: {
          anyOf: [
            { required: ["childId"] },
            { required: ["subjectParentId"] },
            { required: ["reason"] },
            { required: ["othersStaySuspended"] },
          ],
        },
      },
      {
        properties: { kind: { enum: ["account-reinstated"] } },
        required: ["kind", "reason"],
        oneOf: [
          { required: ["childId"], not: { required: ["subjectParentId"] } },
          { required: ["subjectParentId"], not: { required: ["childId"] } },
        ],
      },
    ],
  });
  await db
    .collection(COLLECTION)
    .createIndex({ recipientId: 1, createdAt: -1 });
  // A child's notices are deleted with the child (deleteChildRecords, §8.2.8).
  await db.collection(COLLECTION).createIndex(
    { childId: 1 },
    {
      name: "childId",
      partialFilterExpression: { childId: { $type: "string" } },
    },
  );
}

export async function createParentWarningInTx(tx: Tx, recipientId: ObjectId) {
  await getDb()
    .collection(COLLECTION)
    .insertOne({ recipientId, createdAt: now() }, { session: tx });
}

export async function listParentWarnings(parent: ParentSession) {
  return getDb()
    .collection<{ createdAt: Date }>(COLLECTION)
    .find(
      { recipientId: new ObjectId(parent.userId) },
      { projection: { createdAt: 1 }, sort: { createdAt: -1 } },
    )
    .toArray();
}
