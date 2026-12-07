import "server-only";
import { ObjectId, type Db } from "mongodb";
import type { ParentSession } from "@/server/identity-access/sessions";
import { now } from "@/server/lib/clock";
import { ensureCollection } from "@/server/lib/collections";
import { getDb, type Tx } from "@/server/lib/db";
import {
  REINSTATEMENT_REASONS,
  type ReinstatementReason,
} from "@/shared/administration/reinstatement";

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

/** UC-ADM-block-content 3a: the false-report warning. */
export async function createParentWarningInTx(tx: Tx, recipientId: ObjectId) {
  await getDb()
    .collection(COLLECTION)
    .insertOne(
      { recipientId, kind: "false-report-warning", createdAt: now() },
      { session: tx },
    );
}

/**
 * A reinstatement notice about one account (UC-ADM-reinstate-account step 7): a child
 * by its internal child ID, or a parent by user ID, which is the recipient's own for
 * "Your account is active again." Names are read when the page loads, never stored.
 */
export type ParentNotice = {
  kind: "account-reinstated";
  reason: ReinstatementReason;
  othersStaySuspended?: true;
} & ({ childId: string } | { subjectParentId: string });

/** Saves one notice inside the caller's transaction, so it exists only if the change does. */
export async function createParentNoticeInTx(
  tx: Tx,
  recipientId: string,
  notice: ParentNotice,
): Promise<void> {
  await getDb()
    .collection(COLLECTION)
    .insertOne(
      {
        recipientId: new ObjectId(recipientId),
        kind: notice.kind,
        reason: notice.reason,
        ...("childId" in notice
          ? { childId: notice.childId }
          : { subjectParentId: new ObjectId(notice.subjectParentId) }),
        ...(notice.othersStaySuspended && { othersStaySuspended: true }),
        createdAt: now(),
      },
      { session: tx },
    );
}

/** UC-PAR-delete-kid-account: deletes every notice that carries the child's ID (§8.2.8). */
export async function deleteChildRecords(
  tx: Tx,
  childId: string,
): Promise<void> {
  await getDb().collection(COLLECTION).deleteMany({ childId }, { session: tx });
}

/** A notice as the parent's notifications page reads it, newest first. */
export type StoredParentNotice = {
  _id: ObjectId;
  createdAt: Date;
  /** Absent on a warning stored before the field: a false-report warning. */
  kind?: (typeof PARENT_NOTICE_KINDS)[number];
  reason?: ReinstatementReason;
  childId?: string;
  subjectParentId?: ObjectId;
  othersStaySuspended?: true;
};

/**
 * The signed-in parent's own notices and no one else's (§8.1), newest first: false-report
 * warnings, those stored before `kind` existed included, and reinstatement notices. The
 * notifications page words each kind (UC-ADM-reinstate-account step 7); until it could,
 * reinstatement notices were left out (review of #206).
 */
export async function listParentNotices(
  parent: ParentSession,
): Promise<StoredParentNotice[]> {
  return getDb()
    .collection<StoredParentNotice>(COLLECTION)
    .find(
      { recipientId: new ObjectId(parent.userId) },
      {
        projection: {
          createdAt: 1,
          kind: 1,
          reason: 1,
          childId: 1,
          subjectParentId: 1,
          othersStaySuspended: 1,
        },
        sort: { createdAt: -1, _id: -1 },
      },
    )
    .toArray();
}
