import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { now } from "@/server/lib/clock";
import { getDb, type Tx } from "@/server/lib/db";
import type { ParentSession } from "./sessions";

const COLLECTION = "childDataExportConfirmations";
const LIFETIME_MS = 30 * 60 * 1000;

type Confirmation = {
  _id: string;
  parentId: string;
  sessionId: ObjectId;
  familyId: string;
  childId: string;
  expiresAt: Date;
};

export type ChildDataReviewScope = {
  parent: ParentSession;
  sessionId: ObjectId;
  childId: string;
};

function confirmationKey(scope: ChildDataReviewScope, token: string) {
  return {
    _id: createHash("sha256").update(token).digest("hex"),
    parentId: scope.parent.userId,
    sessionId: scope.sessionId,
    familyId: scope.parent.familyId,
    childId: scope.childId,
  };
}

export async function ensureChildDataConfirmationIndexes(db: Db) {
  const collection = db.collection<Confirmation>(COLLECTION);
  await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await collection.createIndex({ childId: 1 });
}

export async function issueChildDataConfirmation(
  tx: Tx,
  scope: ChildDataReviewScope,
) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(now().getTime() + LIFETIME_MS);
  await getDb()
    .collection<Confirmation>(COLLECTION)
    .insertOne(
      { ...confirmationKey(scope, token), expiresAt },
      { session: tx },
    );
  return { token, expiresAt: expiresAt.toISOString() };
}

export async function consumeChildDataConfirmation(
  tx: Tx,
  scope: ChildDataReviewScope,
  token: string,
) {
  const { deletedCount } = await getDb()
    .collection<Confirmation>(COLLECTION)
    .deleteOne(
      { ...confirmationKey(scope, token), expiresAt: { $gt: now() } },
      { session: tx },
    );
  return deletedCount === 1;
}

export async function revokeChildDataConfirmation(
  scope: ChildDataReviewScope,
  token: string,
) {
  await getDb()
    .collection<Confirmation>(COLLECTION)
    .deleteOne(confirmationKey(scope, token));
}

export async function deleteChildDataConfirmations(tx: Tx, childId: string) {
  await getDb()
    .collection<Confirmation>(COLLECTION)
    .deleteMany({ childId }, { session: tx });
}
