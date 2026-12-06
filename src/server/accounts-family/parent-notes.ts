import "server-only";
import { getChildForFamily } from "@/server/accounts-family/child-accounts";
import { ObjectId, type Db } from "mongodb";
import { now } from "@/server/lib/clock";
import { getDb, type Tx } from "@/server/lib/db";
import { ensureCollection } from "@/server/lib/collections";
import {
  catalogKeysForInterest,
  INTEREST_OPTIONS,
} from "@/server/recommendation/interests";
import { GENRES, SUBJECTS } from "@/shared/catalog/tags";

export type NoteState = "none" | "flagged" | "check_not_run";
export async function insertParentNote(
  tx: Tx,
  childId: string,
  text: string,
  flag: NoteState,
  bookId?: string,
): Promise<ObjectId> {
  const _id = new ObjectId();
  await getDb()
    .collection("parentNotes")
    .insertOne(
      { _id, childId, text, flag, savedAt: now(), ...(bookId && { bookId }) },
      { session: tx },
    );
  return _id;
}

/** UC-PAR-delete-kid-account: the child's parent notes, flagged or not (5a). */
export async function deleteChildRecords(
  tx: Tx,
  childId: string,
): Promise<void> {
  await getDb()
    .collection("parentNotes")
    .deleteMany({ childId }, { session: tx });
}

export async function ensureParentNoteIndexes(db: Db): Promise<void> {
  await ensureCollection(db, "parentNotes", {
    bsonType: "object",
    required: ["childId", "text", "flag", "savedAt"],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      childId: { bsonType: "string" },
      text: { bsonType: "string", minLength: 1, maxLength: 250 },
      flag: { enum: ["none", "flagged", "check_not_run"] },
      savedAt: { bsonType: "date" },
      bookId: { bsonType: "string", minLength: 1, maxLength: 100 },
      supersededAt: { bsonType: "date" },
    },
  });
  await db.collection("parentNotes").createIndex({ childId: 1 });
  await db
    .collection("parentNotes")
    .createIndex({ childId: 1, bookId: 1, savedAt: -1 });
}

/** A book's current finish note: the latest with that book and not superseded. */
const currentFinishNote = (childId: string, bookId: string) => ({
  childId,
  bookId,
  supersededAt: { $exists: false },
});

export async function getFinishNote(
  familyId: string,
  childId: string,
  bookId: string,
): Promise<string | null> {
  if (!(await getChildForFamily(familyId, childId))) return null;
  const note = await getDb()
    .collection<{ text: string }>("parentNotes")
    .findOne(currentFinishNote(childId, bookId), {
      sort: { savedAt: -1, _id: -1 },
      projection: { _id: 0, text: 1 },
    });
  return note?.text ?? null;
}

/**
 * UC-SHLF-par-finish-book 4c and 8c, inside the note edit's transaction: the book's
 * current note is deleted, unless it is flagged, in which case it is kept with
 * `supersededAt` for UC-ADM-flag-review and its open flag is left alone. Two edits at
 * once both write the current note, so they conflict and the later one wins
 * (design/shlf.md, "Two parents editing the same note: the later save wins", confirmed
 * by the developer on 2026-12-03). The caller has checked the child's family on `tx`.
 */
export async function replaceFinishNoteInTx(
  tx: Tx,
  childId: string,
  bookId: string,
): Promise<void> {
  const notes = getDb().collection("parentNotes");
  await notes.updateMany(
    { ...currentFinishNote(childId, bookId), flag: "flagged" },
    { $set: { supersededAt: now() } },
    { session: tx },
  );
  await notes.deleteMany(
    { ...currentFinishNote(childId, bookId), flag: { $ne: "flagged" } },
    { session: tx },
  );
}

/**
 * The `_id` of the book's current finish note at majority read concern, or `null`,
 * for the read-back after a note edit's unknown commit (design/shlf.md, Components).
 * The caller has checked the child's family.
 */
export async function getCurrentFinishNoteId(
  childId: string,
  bookId: string,
): Promise<ObjectId | null> {
  const note = await getDb()
    .collection("parentNotes")
    .findOne(currentFinishNote(childId, bookId), {
      sort: { savedAt: -1, _id: -1 },
      projection: { _id: 1 },
      readConcern: { level: "majority" },
    });
  return note?._id instanceof ObjectId ? note._id : null;
}

const noteKeys = new Map<string, readonly string[]>([
  ...[...GENRES, ...SUBJECTS].map((key) => [key, [key]] as const),
  ...INTEREST_OPTIONS.map(
    ({ key, label }) =>
      [label.toLowerCase(), catalogKeysForInterest(key)] as const,
  ),
]);

const notePhrases = [...noteKeys.keys()]
  .sort((first, second) => second.length - first.length)
  .map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

const notePattern = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${notePhrases})(?![\\p{L}\\p{N}])`,
  "giu",
);

/** Projects only known interest keys from the latest profile note (OI-2, OI-76). */
export async function listLatestNoteInterestKeys(
  childId: string,
  tx?: Tx,
): Promise<string[]> {
  const note = await getDb()
    .collection<{ text: string }>("parentNotes")
    .findOne(
      { childId, bookId: { $exists: false } },
      { sort: { savedAt: -1, _id: 1 }, projection: { text: 1 }, session: tx },
    );
  if (!note) return [];

  const keys = new Set<string>();
  for (const match of note.text.matchAll(notePattern)) {
    for (const key of noteKeys.get(match[0].toLowerCase()) ?? []) {
      keys.add(key);
      if (keys.size === 3) return [...keys];
    }
  }
  return [...keys];
}

/** The stored fields used by the parent data review, inside its snapshot. */
export async function readParentNotesForParent(
  familyId: string,
  childId: string,
  tx: Tx,
) {
  if (!(await getChildForFamily(familyId, childId, tx))) return [];
  return getDb()
    .collection("parentNotes")
    .find(
      { childId },
      {
        session: tx,
        projection: {
          _id: 0,
          text: 1,
          flag: 1,
          savedAt: 1,
          bookId: 1,
          supersededAt: 1,
        },
      },
    )
    .toArray();
}
