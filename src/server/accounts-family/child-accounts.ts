import "server-only";
import { randomUUID } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { insertChildIdentity } from "@/server/child-identity/child-identity";
import {
  generateChildPassword,
  insertChildCredential,
  UsernameTakenError,
} from "@/server/identity-access/child-credentials";
import { hashPassword } from "@/server/identity-access/passwords";
import type { ParentSession } from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { now } from "@/server/lib/clock";
import { ensureCollection } from "@/server/lib/collections";
import { getDb, withTransaction, type Tx } from "@/server/lib/db";
import { logUnexpectedError } from "@/server/lib/log";
import type { AvatarKey } from "./avatars";
import { CONSENT_RECORDS } from "./consent-record-schema";

import { insertParentNote, type NoteState } from "./parent-notes";
import {
  screenNote,
  type ScreenResult,
} from "@/server/safety-flagging/screen-note";
import { insertNoteFlag } from "@/server/safety-flagging/note-flags";
import { appendNoteFlagAudit } from "@/server/audit/audit-log";

// Accounts & Family's child accounts: the opaque child ID, family, nickname and avatar,
// which is all other components hold about a child (KD-pii-segregation).

const CHILDREN = "children";

class ConsentNotConfirmedError extends Error {}

export type NewChild = {
  nickname: string;
  age: number;
  grade: string;
  username: string;
  readingLevel?: { scale: string; value: string };
  avatar: AvatarKey;
  note?: string;
};

export type CreatedChild = {
  childId: string;
  username: string;
  password: string;
};

export async function isConsentConfirmed(
  familyId: string,
  tx?: Tx,
): Promise<boolean> {
  const record = await getDb()
    .collection(CONSENT_RECORDS)
    .findOne(
      {
        familyId: new ObjectId(familyId),
        confirmedAt: { $type: "date" },
        revokedAt: { $exists: false },
      },
      { projection: { _id: 1 }, session: tx },
    );
  return record !== null;
}

/**
 * Creates the child account, its identity record and its credential in one transaction
 * (architecture §8.2.8), so nothing is left behind if any write fails (5a, 6a). The
 * plaintext password is returned for the credentials screen and never stored.
 */
export async function createChild(
  parent: ParentSession,
  child: NewChild,
): Promise<
  ActionResult<
    CreatedChild,
    "USERNAME_TAKEN" | "SAVE_FAILED" | "CONSENT_NOT_CONFIRMED"
  >
> {
  try {
    const password = generateChildPassword();
    const passwordHash = await hashPassword(password);
    const childId = randomUUID();
    const text = child.note;
    let screening: ScreenResult | undefined;
    let state: NoteState = "none";
    if (text) {
      try {
        screening = screenNote(text);
        state = screening.state;
      } catch {
        state = "check_not_run";
      }
    }

    await withTransaction(async (tx) => {
      // Write the same record revocation updates. Snapshot reads alone would allow
      // a revoke/create write skew; a conflicting write makes MongoDB retry, then
      // this conditional update refuses revoked or missing consent.
      const consent = await getDb()
        .collection(CONSENT_RECORDS)
        .updateOne(
          {
            familyId: new ObjectId(parent.familyId),
            confirmedAt: { $type: "date" },
            revokedAt: { $exists: false },
          },
          { $inc: { childCreationVersion: 1 } },
          { session: tx },
        );
      if (consent.matchedCount !== 1) throw new ConsentNotConfirmedError();
      await getDb()
        .collection<{
          _id: string;
          familyId: ObjectId;
          nickname: string;
          avatar: AvatarKey;
          createdAt: Date;
        }>(CHILDREN)
        .insertOne(
          {
            _id: childId,
            familyId: new ObjectId(parent.familyId),
            nickname: child.nickname,
            avatar: child.avatar,
            createdAt: now(),
          },
          { session: tx },
        );
      await insertChildIdentity(tx, {
        childId,
        age: child.age,
        grade: child.grade,
        readingLevel: child.readingLevel,
      });
      await insertChildCredential(tx, {
        childId,
        username: child.username,
        passwordHash,
      });
      if (text) {
        const noteId = await insertParentNote(tx, childId, text, state);
        if (screening?.state === "flagged") {
          const flagId = await insertNoteFlag(tx, noteId, childId, screening);
          await appendNoteFlagAudit(tx, parent.userId, childId, flagId);
        }
      }
    });

    return ok({ childId, username: child.username, password });
  } catch (err) {
    if (err instanceof ConsentNotConfirmedError) {
      return fail(
        "CONSENT_NOT_CONFIRMED",
        "Your family's consent must be confirmed before adding a child.",
      );
    }
    if (err instanceof UsernameTakenError) {
      return fail(
        "USERNAME_TAKEN",
        "That username is already taken. Please choose another.",
      );
    }
    const errorId = logUnexpectedError("createChild", err);
    return fail(
      "SAVE_FAILED",
      "We couldn't create the account. Nothing was saved; please try again.",
      errorId,
    );
  }
}

export async function ensureAccountsFamilyIndexes(db: Db): Promise<void> {
  await ensureCollection(db, CHILDREN, {
    bsonType: "object",
    required: ["_id", "familyId", "nickname", "avatar", "createdAt"],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "string", pattern: "^[0-9a-f-]{36}$" },
      familyId: { bsonType: "objectId" },
      nickname: { bsonType: "string", minLength: 1 },
      avatar: { bsonType: "string" },
      createdAt: { bsonType: "date" },
      // lockChildForWrite's counter; absent means 0 (architecture §8.2.8).
      writeVersion: { bsonType: ["int", "long"] },
    },
  });
  await db
    .collection(CHILDREN)
    .createIndex({ familyId: 1 }, { name: "familyId" });
}

/**
 * UC-PAR-delete-kid-account step 5: deletes the child account where both its ID and the
 * family match, inside the deletion's transaction. Returns whether one was deleted, so
 * a double submit or another family's child finds nothing.
 */
export async function deleteChildForFamily(
  tx: Tx,
  familyId: string,
  childId: string,
): Promise<boolean> {
  const { deletedCount } = await getDb()
    .collection<{ _id: string; familyId: ObjectId }>(CHILDREN)
    .deleteOne(
      { _id: childId, familyId: new ObjectId(familyId) },
      { session: tx },
    );
  return deletedCount === 1;
}

/**
 * UC-PAR-delete-kid-account 5b: whether the child account still exists, read at
 * majority read concern, so a read after a failover cannot see a deletion that a
 * majority has not acknowledged (review of #125). Callers authenticate first.
 */
export async function childAccountExists(
  familyId: string,
  childId: string,
): Promise<boolean> {
  const child = await getDb()
    .collection<{ _id: string; familyId: ObjectId }>(CHILDREN, {
      readConcern: { level: "majority" },
    })
    .findOne(
      { _id: childId, familyId: new ObjectId(familyId) },
      { projection: { _id: 1 } },
    );
  return child !== null;
}

/** Whether the family has at least one child. Callers authenticate first. */
export async function familyHasChild(familyId: string): Promise<boolean> {
  const child = await getDb()
    .collection(CHILDREN)
    .findOne({ familyId: new ObjectId(familyId) }, { projection: { _id: 1 } });
  return child !== null;
}

/**
 * Family-scoped summary only. Pages authenticate before calling this function. With `tx`
 * the read joins that transaction's snapshot (UC-PAR-report-book).
 */
export async function getChildForFamily(
  familyId: string,
  childId: string,
  tx?: Tx,
) {
  return getDb()
    .collection<{
      _id: string;
      nickname: string;
      avatar: AvatarKey;
      familyId: ObjectId;
      createdAt: Date;
    }>(CHILDREN)
    .findOne(
      { _id: childId, familyId: new ObjectId(familyId) },
      {
        projection: { _id: 1, nickname: 1, avatar: 1 },
        session: tx,
      },
    );
}

/** The data-rights view includes creation time, which the general child summary omits. */
export async function readChildAccountForParent(
  familyId: string,
  childId: string,
  tx: Tx,
) {
  return getDb()
    .collection<{
      _id: string;
      nickname: string;
      avatar: AvatarKey;
      familyId: ObjectId;
      createdAt: Date;
    }>(CHILDREN)
    .findOne(
      { _id: childId, familyId: new ObjectId(familyId) },
      {
        projection: { _id: 0, nickname: 1, avatar: 1, createdAt: 1 },
        session: tx,
      },
    );
}

/**
 * The conditional write every transaction that inserts a record for a child makes first
 * (architecture §8.2.8). It writes the document a child deletion deletes, so the two
 * conflict and a write racing the deletion fails instead of leaving an orphan. Returns
 * whether a child matched; callers answer `CHILD_NOT_FOUND` when it did not. Callers
 * check the child's family first.
 */
export async function lockChildForWrite(
  tx: Tx,
  childId: string,
): Promise<boolean> {
  const result = await getDb()
    .collection<{ _id: string; writeVersion?: number }>(CHILDREN)
    .updateOne(
      { _id: childId },
      { $inc: { writeVersion: 1 } },
      { session: tx },
    );
  return result.matchedCount === 1;
}

/** The family of the authenticated child, for the quiz's consent check. */
export async function getFamilyIdForChild(
  childId: string,
  tx?: Tx,
): Promise<string | null> {
  const child = await getDb()
    .collection<{ _id: string; familyId: ObjectId }>(CHILDREN)
    .findOne(
      { _id: childId },
      { projection: { _id: 0, familyId: 1 }, session: tx },
    );
  return child?.familyId.toHexString() ?? null;
}

/**
 * Every child in the family, by nickname and avatar only, oldest account first. Pages
 * authenticate before calling this function, as for `getChildForFamily`.
 */
export async function listChildrenForFamily(familyId: string) {
  return getDb()
    .collection<{
      _id: string;
      nickname: string;
      avatar: AvatarKey;
      familyId: ObjectId;
      createdAt: Date;
    }>(CHILDREN)
    .find(
      { familyId: new ObjectId(familyId) },
      { projection: { _id: 1, nickname: 1, avatar: 1 } },
    )
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
}

/**
 * How many child accounts the family has, and nothing about them: the admin's lookup and
 * account page show the count only (`BR-admin-limited-view`, UC-ADM-reinstate-account).
 */
export async function countChildrenForFamily(
  familyId: string,
): Promise<number> {
  return getDb()
    .collection(CHILDREN)
    .countDocuments({ familyId: new ObjectId(familyId) });
}

/**
 * The nickname and avatar of one child and nothing else, so a child's own session may
 * read it (§8.2.11). Callers pass the child ID from that session.
 */
export async function getChildDisplay(childId: string) {
  return getDb()
    .collection<{ _id: string; nickname: string; avatar: AvatarKey }>(CHILDREN)
    .findOne(
      { _id: childId },
      { projection: { _id: 0, nickname: 1, avatar: 1 } },
    );
}

/**
 * The one place that decides whether a child account may sign in (design/shlf.md): the
 * child exists and the family's consent is confirmed and not revoked. Sign-in calls it
 * only after a correct password.
 */
export async function childMaySignIn(childId: string): Promise<boolean> {
  const child = await getDb()
    .collection<{ _id: string; familyId: ObjectId }>(CHILDREN)
    .findOne({ _id: childId }, { projection: { familyId: 1 } });
  return child !== null && isConsentConfirmed(child.familyId.toHexString());
}
