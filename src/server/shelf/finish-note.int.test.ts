import { beforeEach, describe, expect, it } from "vitest";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../tests/fixtures/family";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import {
  getCurrentFinishNoteId,
  getFinishNote,
  insertParentNote,
  replaceFinishNoteInTx,
} from "@/server/accounts-family/parent-notes";
import { getDb, withTransaction } from "@/server/lib/db";
import { insertNoteFlag } from "@/server/safety-flagging/note-flags";

const BOOK = "book-finish-note";
const OTHER_BOOK = "book-other-note";

async function family() {
  const parent = await insertParent({ parentRole: "main" });
  await insertConsentRecord({ ...parent, parentRole: "main" }, true);
  const childId = await insertChild(parent.familyId);
  return { familyId: parent.familyId, childId };
}

const screening = {
  state: "flagged" as const,
  version: "test",
  passages: [{ start: 0, end: 7, category: "test" }],
};

const notes = () => getDb().collection("parentNotes");

beforeEach(resetDatabase);

describe("finish note replacement (UC-SHLF-par-finish-book 4c, 8c)", () => {
  it("deletes an unflagged current note and leaves other books' and the profile note", async () => {
    const { familyId, childId } = await family();
    const [profile, current, other] = await withTransaction(async (tx) => [
      await insertParentNote(tx, childId, "fantasy", "none"),
      await insertParentNote(tx, childId, "Loved the dragons", "none", BOOK),
      await insertParentNote(tx, childId, "Try more", "none", OTHER_BOOK),
    ]);
    expect(await getCurrentFinishNoteId(childId, BOOK)).toEqual(current);

    await withTransaction((tx) => replaceFinishNoteInTx(tx, childId, BOOK));

    expect(await notes().findOne({ _id: current })).toBeNull();
    expect(await notes().findOne({ _id: profile })).not.toBeNull();
    expect(await notes().findOne({ _id: other })).not.toBeNull();
    expect(await getFinishNote(familyId, childId, BOOK)).toBeNull();
    expect(await getCurrentFinishNoteId(childId, BOOK)).toBeNull();
  });

  it("keeps a flagged current note with supersededAt and its flag untouched", async () => {
    const { familyId, childId } = await family();
    const { flagged, flagId } = await withTransaction(async (tx) => {
      const noteId = await insertParentNote(
        tx,
        childId,
        "flagged text",
        "flagged",
        BOOK,
      );
      return {
        flagged: noteId,
        flagId: await insertNoteFlag(tx, noteId, childId, screening),
      };
    });
    const flag = await getDb().collection("noteFlags").findOne({ _id: flagId });

    await withTransaction(async (tx) => {
      await replaceFinishNoteInTx(tx, childId, BOOK);
      await insertParentNote(tx, childId, "new text", "none", BOOK);
    });

    expect(await notes().findOne({ _id: flagged })).toMatchObject({
      text: "flagged text",
      flag: "flagged",
      supersededAt: expect.any(Date) as Date,
    });
    expect(await getFinishNote(familyId, childId, BOOK)).toBe("new text");
    expect(await getCurrentFinishNoteId(childId, BOOK)).not.toEqual(flagged);
    expect(flag).toMatchObject({ status: "open" });
    expect(
      await getDb().collection("noteFlags").findOne({ _id: flagId }),
    ).toEqual(flag);

    // A later edit leaves the superseded note as it was.
    await withTransaction((tx) => replaceFinishNoteInTx(tx, childId, BOOK));
    expect(await notes().countDocuments({ childId, bookId: BOOK })).toBe(1);
    expect(await getCurrentFinishNoteId(childId, BOOK)).toBeNull();
  });

  it("writes nothing if the transaction aborts", async () => {
    const { childId } = await family();
    const current = await withTransaction((tx) =>
      insertParentNote(tx, childId, "kept", "none", BOOK),
    );

    await expect(
      withTransaction(async (tx) => {
        await replaceFinishNoteInTx(tx, childId, BOOK);
        throw new Error("abort");
      }),
    ).rejects.toThrow("abort");

    expect(await getCurrentFinishNoteId(childId, BOOK)).toEqual(current);
  });
});
