import "server-only";
import { ObjectId } from "mongodb";
import { getDb, type Tx } from "@/server/lib/db";
import { deletePasswordResetOf } from "./password-resets";
import { deleteSessionsOfUser } from "./sessions";
import { clearSignInAttempts } from "./sign-in-throttle";

// Main Parent accounts in Identity & Access's `users` collection (UC-PAR-onboarding).
// The fields requireParent() reads (role, parentRole, familyId), plus the name, the
// lowercased email and the scrypt hash. Names and emails are never logged (§8.2.7).

const USERS = "users";

type ParentUser = {
  _id: ObjectId;
  role: "parent";
  parentRole: "main" | "sub";
  familyId: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
};

/** Thrown when the unique email index refuses the insert (4a). */
export class EmailTakenError extends Error {}

export async function insertMainParent(
  tx: Tx,
  fields: {
    name: string;
    email: string;
    passwordHash: string;
    familyId: string;
  },
): Promise<string> {
  const _id = new ObjectId();
  try {
    await getDb()
      .collection<ParentUser>(USERS)
      .insertOne(
        {
          _id,
          role: "parent",
          parentRole: "main",
          familyId: new ObjectId(fields.familyId),
          name: fields.name,
          email: fields.email,
          passwordHash: fields.passwordHash,
        },
        { session: tx },
      );
  } catch (err) {
    if (isDuplicateEmail(err)) throw new EmailTakenError();
    throw err;
  }
  return _id.toHexString();
}

export type ParentCredential = {
  userId: string;
  familyId: string;
  parentRole: "main" | "sub";
  passwordHash: string;
};

/**
 * A parent's sign-in record by lowercased email: IDs, role and hash, nothing else.
 * Any other kind of user with that email (an admin) is not a parent and is not found.
 */
export async function findParentByEmail(
  email: string,
  tx?: Tx,
): Promise<ParentCredential | null> {
  const user = await getDb()
    .collection<ParentUser>(USERS)
    .findOne(
      { email, role: "parent" },
      {
        projection: { _id: 1, familyId: 1, parentRole: 1, passwordHash: 1 },
        ...(tx && { session: tx }),
      },
    );
  if (!user?.passwordHash) return null;
  return {
    userId: user._id.toHexString(),
    familyId: user.familyId.toHexString(),
    parentRole: user.parentRole,
    passwordHash: user.passwordHash,
  };
}

/**
 * Password reset (OI-44): replaces a Main Parent's hash inside the reset transaction.
 * Returns their email, the sign-in throttle's key, or null when no Main Parent matched.
 */
export async function replaceMainParentPassword(
  tx: Tx,
  userId: string,
  passwordHash: string,
): Promise<string | null> {
  const user = await getDb()
    .collection<ParentUser>(USERS)
    .findOneAndUpdate(
      { _id: new ObjectId(userId), role: "parent", parentRole: "main" },
      { $set: { passwordHash } },
      { projection: { email: 1 }, session: tx },
    );
  return user?.email ?? null;
}

/**
 * The signed-in Main Parent's own credential, read by the session's user ID, for a
 * password re-check (UC-PAR-delete-kid-account step 3): the lowercased email, which is
 * the sign-in throttle's account key, and the hash. Neither is ever logged (§8.2.7).
 * The read also requires the Main Parent role and the session's family, so an account
 * whose role or family changed after the session check gets null (review of #125).
 */
export async function getParentCredential(
  userId: string,
  familyId: string,
): Promise<{ email: string; passwordHash: string } | null> {
  const user = await getDb()
    .collection<ParentUser>(USERS)
    .findOne(
      {
        _id: new ObjectId(userId),
        role: "parent",
        parentRole: "main",
        familyId: new ObjectId(familyId),
      },
      { projection: { email: 1, passwordHash: 1 } },
    );
  if (!user?.email || !user.passwordHash) return null;
  return { email: user.email, passwordHash: user.passwordHash };
}

export type ParentAccount = {
  userId: string;
  familyId: string;
  parentRole: "main" | "sub";
};

/**
 * One parent by user ID: the family and Main or Sub, nothing else. For the suspension
 * checks and the admin's account page (UC-ADM-reinstate-account), which need the
 * family before anything else is read. Only a user whose role is "parent" and whose
 * parent role is "main" or "sub" is returned; anything else (an admin, a child's user,
 * an ID that is not a user ID) is null (design/adm.md, suspend-parent-account).
 */
export async function getParentForAdmin(
  userId: string,
  tx?: Tx,
): Promise<ParentAccount | null> {
  if (!/^[0-9a-f]{24}$/.test(userId)) return null;
  const user = await getDb()
    .collection<ParentUser>(USERS)
    .findOne(
      {
        _id: new ObjectId(userId),
        role: "parent",
        parentRole: { $in: ["main", "sub"] },
      },
      { projection: { familyId: 1, parentRole: 1 }, session: tx },
    );
  if (!user) return null;
  return {
    userId,
    familyId: user.familyId.toHexString(),
    parentRole: user.parentRole,
  };
}

/**
 * Every parent of the family, by ID and role only, for the reinstatement notices
 * (UC-ADM-reinstate-account step 7) and the suspension page. Joins the caller's
 * transaction when given one.
 */
export async function listParentIdsForFamily(
  familyId: string,
  tx?: Tx,
): Promise<{ userId: string; parentRole: "main" | "sub" }[]> {
  const parents = await getDb()
    .collection<ParentUser>(USERS)
    .find(
      { familyId: new ObjectId(familyId), role: "parent" },
      { projection: { _id: 1, parentRole: 1 }, session: tx },
    )
    .sort({ _id: 1 })
    .toArray();
  return parents.map((parent) => ({
    userId: parent._id.toHexString(),
    parentRole: parent.parentRole,
  }));
}

/** What the admin's lookup shows of a parent (`BR-admin-limited-view`), never a child. */
export type ParentMatch = {
  userId: string;
  familyId: string;
  parentRole: "main" | "sub";
  name?: string;
  email?: string;
  username?: string;
};

const MAX_PARENT_MATCHES = 20;

// The fields the admin's reads project. A Sub Parent (UC-PAR-create-sub-parent-account)
// may have a username and no email or name, so each is optional here.
type ParentLookupUser = {
  _id: ObjectId;
  role: "parent";
  parentRole: "main" | "sub";
  familyId: ObjectId;
  name?: string;
  email?: string;
  username?: string;
};

/**
 * UC-ADM-reinstate-account step 1: parents whose user ID, email, username or full name is
 * exactly the query, ignoring case and surrounding spaces. Emails and usernames are
 * stored lowercased, so those compare to the lowercased query and use their indexes; the
 * name compares case-insensitively through a collation and has no index (design/adm.md,
 * Open questions & risks). Only a Main or Sub Parent matches. Never logged (§8.2.7).
 */
export async function findParentsForAdmin(
  query: string,
): Promise<ParentMatch[]> {
  const q = query.trim();
  if (!q) return [];
  const users = getDb().collection<ParentLookupUser>(USERS);
  const parentsOnly = {
    role: "parent" as const,
    parentRole: { $in: ["main" as const, "sub" as const] },
  };
  const projection = {
    familyId: 1,
    parentRole: 1,
    name: 1,
    email: 1,
    username: 1,
  };
  const lower = q.toLowerCase();
  const [byKey, byName] = await Promise.all([
    users
      .find(
        {
          ...parentsOnly,
          $or: [
            { email: lower },
            { username: lower },
            ...(/^[0-9a-f]{24}$/.test(lower)
              ? [{ _id: new ObjectId(lower) }]
              : []),
          ],
        },
        { projection },
      )
      .limit(MAX_PARENT_MATCHES)
      .toArray(),
    users
      .find({ ...parentsOnly, name: q }, { projection })
      .collation({ locale: "en", strength: 2 })
      .limit(MAX_PARENT_MATCHES)
      .toArray(),
  ]);
  const seen = new Set<string>();
  const matches: ParentMatch[] = [];
  for (const user of [...byKey, ...byName]) {
    const userId = user._id.toHexString();
    if (seen.has(userId)) continue;
    seen.add(userId);
    matches.push({
      userId,
      familyId: user.familyId.toHexString(),
      parentRole: user.parentRole,
      ...(user.name !== undefined && { name: user.name }),
      ...(user.email !== undefined && { email: user.email }),
      ...(user.username !== undefined && { username: user.username }),
    });
  }
  return matches.slice(0, MAX_PARENT_MATCHES);
}

/**
 * A parent of the given family, by user ID: the name and Main or Sub, for the
 * reinstatement notices a parent of that family reads (UC-ADM-reinstate-account step 7).
 * Scoped to the reader's family, so another family's parent is null.
 */
export async function getParentNameForFamily(
  familyId: string,
  userId: string,
): Promise<{ name?: string; parentRole: "main" | "sub" } | null> {
  const user = await getDb()
    .collection<ParentLookupUser>(USERS)
    .findOne(
      {
        _id: new ObjectId(userId),
        familyId: new ObjectId(familyId),
        role: "parent",
        parentRole: { $in: ["main", "sub"] },
      },
      { projection: { name: 1, parentRole: 1 } },
    );
  if (!user) return null;
  return {
    parentRole: user.parentRole,
    ...(user.name !== undefined && { name: user.name }),
  };
}

/** Used by notifications, which must never be sent to a removed or different role. */
export async function parentRecipientExists(
  tx: Tx,
  recipientId: ObjectId,
): Promise<boolean> {
  const user = await getDb()
    .collection(USERS)
    .findOne(
      { _id: recipientId, role: "parent" },
      { session: tx, projection: { _id: 1 } },
    );
  return user !== null;
}

/** A parent's own address, to email them; never logged (§8.2.7). */
export async function findParentEmail(userId: string): Promise<string | null> {
  const user = await getDb()
    .collection<ParentUser>(USERS)
    .findOne(
      { _id: new ObjectId(userId), role: "parent" },
      { projection: { email: 1 } },
    );
  return user?.email ?? null;
}

/**
 * An admin's sign-in record by lowercased email: ID and hash only. Admin accounts are
 * made by hand with a passwordHash; they share the parent sign-in page (developer
 * decision 2026-11-24).
 */
export async function findAdminByEmail(
  email: string,
): Promise<{ userId: string; passwordHash: string } | null> {
  const user = await getDb()
    .collection<{ passwordHash?: string }>(USERS)
    .findOne(
      { email, role: "admin" },
      { projection: { _id: 1, passwordHash: 1 } },
    );
  if (!user?.passwordHash) return null;
  return { userId: user._id.toHexString(), passwordHash: user.passwordHash };
}

/**
 * Deletes a parent's user document (name, email, hash), all their sessions, any
 * password reset record and the sign-in throttle row keyed by their email.
 */
export async function deleteParentAccount(
  tx: Tx,
  userId: string,
): Promise<void> {
  const user = await getDb()
    .collection<ParentUser>(USERS)
    .findOneAndDelete(
      { _id: new ObjectId(userId) },
      { projection: { email: 1 }, session: tx },
    );
  await deleteSessionsOfUser(userId, tx);
  await deletePasswordResetOf(userId, tx);
  if (user?.email) await clearSignInAttempts(user.email, tx);
}

function isDuplicateEmail(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: unknown }).code === 11000 &&
    "email" in ((err as { keyPattern?: object }).keyPattern ?? {})
  );
}

export async function getSubParentReauthCredential(
  userId: string,
  familyId: string,
) {
  const user = await getDb()
    .collection<{ username?: string; passwordHash?: string }>(USERS)
    .findOne(
      {
        _id: new ObjectId(userId),
        role: "parent",
        parentRole: "sub",
        familyId: new ObjectId(familyId),
      },
      { projection: { _id: 0, username: 1, passwordHash: 1 } },
    );
  if (!user?.username || !user.passwordHash) return null;
  return {
    key: `username:${user.username.toLowerCase()}`,
    passwordHash: user.passwordHash,
  };
}
