import { MongoError, ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertShelfEntry,
} from "../../../tests/fixtures/shelf";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import {
  getFinishNote,
  listLatestNoteInterestKeys,
} from "@/server/accounts-family/parent-notes";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  confirmFinish,
  getFinishState,
  listAwaitingFinishesForFamily,
} from "./finish";
import { getShelfForChild } from "./child-shelf";
import type { ShelfEntryDocument } from "./shelf-collections";

vi.mock("@/server/lib/db", async (load) => {
  const actual = await load<typeof import("@/server/lib/db")>();
  return { ...actual, withTransaction: vi.fn(actual.withTransaction) };
});

const realDb =
  await vi.importActual<typeof import("@/server/lib/db")>("@/server/lib/db");
const shelves = () => getDb().collection<ShelfEntryDocument>("shelfEntries");

async function family() {
  const parent = {
    ...(await insertParent({ parentRole: "main" })),
    parentRole: "main" as const,
  };
  await insertConsentRecord(parent, true);
  const childId = await insertChild(parent.familyId);
  return { parent, childId };
}

async function pending() {
  const { parent, childId } = await family();
  const bookId = await insertBook("active", "Moon Garden");
  await insertShelfEntry(childId, bookId, "finished");
  const entry = await shelves().findOne({ childId, bookId });
  if (!entry) throw new Error("missing shelf fixture");
  await shelves().updateOne(
    { _id: entry._id },
    { $set: { previousCategory: "readingNow" } },
  );
  return {
    parent,
    childId,
    bookId,
    input: {
      childId,
      bookId,
      expectedEntryId: entry._id.toHexString(),
      expectedWriteVersion: 0,
      attemptId: new ObjectId().toHexString(),
    },
  };
}

beforeEach(resetDatabase);

describe("parent finish confirmation", () => {
  it("lists only this family's active, unconfirmed Finished books, oldest first", async () => {
    const { parent, childId } = await family();
    const foreign = await family();
    const first = await insertBook("active", "First");
    const second = await insertBook("active", "Second");
    const blocked = await insertBook("blocked", "Blocked");
    const confirmed = await insertBook("active", "Confirmed");
    const reading = await insertBook("active", "Reading");
    await insertShelfEntry(childId, second, "finished", new Date("2026-12-01"));
    await insertShelfEntry(childId, first, "finished", new Date("2026-11-30"));
    await insertShelfEntry(childId, blocked, "finished");
    await insertShelfEntry(childId, confirmed, "finished");
    await insertFinishConfirmation(childId, confirmed);
    await insertShelfEntry(childId, reading, "readingNow");
    await insertShelfEntry(foreign.childId, second, "finished");
    // Someone else having confirmed the same Catalog book does not clear this child's prompt.
    await insertFinishConfirmation(foreign.childId, second);
    const expected = (bookId: string, title: string) => ({
      childId,
      bookId,
      title,
      nickname: "Starfish",
      avatar: "1-1",
    });
    expect(await listAwaitingFinishesForFamily(parent.familyId)).toEqual([
      expected(first, "First"),
      expected(second, "Second"),
    ]);
    expect(
      await getFinishState(foreign.parent.familyId, childId, first),
    ).toBeNull();
    expect(await getFinishState(parent.familyId, childId, blocked)).toEqual({
      kind: "unavailable",
    });
  });

  it("confirms an old entry, enables rating and does not write again on replay", async () => {
    const { parent, childId, bookId, input } = await pending();
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({
      kind: "awaiting",
      expectedEntryId: input.expectedEntryId,
      expectedWriteVersion: 0,
    });
    expect(await confirmFinish(parent, input, null)).toEqual({
      ok: true,
      data: { state: "confirmed" },
    });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: true,
    });
    const entry = await shelves().findOne({ childId, bookId });
    expect(entry).toMatchObject({ category: "finished", writeVersion: 1 });
    expect(entry).not.toHaveProperty("previousCategory");
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
    expect(
      await getDb().collection("parentNotes").countDocuments({ childId }),
    ).toBe(0);
    expect(await listAwaitingFinishesForFamily(parent.familyId)).toEqual([]);
    const shelf = await getShelfForChild(childId);
    const book = shelf.categories
      .find((group) => group.category === "finished")
      ?.entries.find((entry) => entry.bookId === bookId);
    expect(book?.confirmed).toBe(true);
    expect(book?.actions).toContain("rate");
  });

  it("stores and flags a book note without replacing the profile recommendation signal", async () => {
    const { parent, childId, bookId, input } = await pending();
    await getDb()
      .collection("parentNotes")
      .insertOne({
        childId,
        text: "fantasy",
        flag: "none",
        savedAt: new Date("2026-10-01"),
      });
    const result = await confirmFinish(
      parent,
      { ...input, note: "mystery" },
      {
        state: "flagged",
        passages: [{ start: 0, end: 7, category: "fixture" }],
        version: "test",
      },
    );
    expect(result).toMatchObject({ ok: true });
    expect(await getFinishNote(parent.familyId, childId, bookId)).toBe(
      "mystery",
    );
    expect(await listLatestNoteInterestKeys(childId)).toEqual(["fantasy"]);
    expect(
      await getDb().collection("noteFlags").findOne({ childId }),
    ).toMatchObject({ status: "open" });
    expect(
      await getDb()
        .collection("auditLog")
        .findOne({ childId, event: "parent-note-flagged" }),
    ).not.toBeNull();
  });

  it("keeps the book note when the configured screening cannot run", async () => {
    const { parent, childId, bookId, input } = await pending();
    expect(
      await confirmFinish(
        parent,
        { ...input, note: "Try more sea stories" },
        null,
      ),
    ).toMatchObject({ ok: true });
    expect(
      await getDb().collection("parentNotes").findOne({ childId, bookId }),
    ).toMatchObject({ flag: "check_not_run" });
    expect(
      await getDb().collection("noteFlags").countDocuments({ childId }),
    ).toBe(0);
  });

  it("refuses another family's parent and an out-and-back stale snapshot", async () => {
    const { parent, childId, bookId, input } = await pending();
    const foreign = await family();
    expect(await confirmFinish(foreign.parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
    await shelves().updateOne(
      { childId, bookId },
      { $set: { writeVersion: 2 } },
    );
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "FINISH_NOT_WAITING" },
    });
    expect(
      await getDb()
        .collection("finishConfirmations")
        .countDocuments({ childId }),
    ).toBe(0);
  });

  it("refuses a consent revocation and a book set to draft before save", async () => {
    const { parent, childId, bookId, input } = await pending();
    const consent = getDb().collection("consentRecords");
    const familyKey = { familyId: new ObjectId(parent.familyId) };
    await consent.updateOne(familyKey, { $set: { revokedAt: new Date() } });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    await consent.updateOne(familyKey, { $unset: { revokedAt: "" } });
    await getDb()
      .collection<{ _id: string }>("books")
      .updateOne({ _id: bookId }, { $set: { status: "draft" } });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: false,
      error: { code: "BOOK_NOT_AVAILABLE" },
    });
    expect(await shelves().findOne({ childId, bookId })).not.toHaveProperty(
      "writeVersion",
    );
  });

  it("verifies an unknown commit using the attempt's own receipt", async () => {
    const { parent, input } = await pending();
    vi.mocked(withTransaction).mockImplementationOnce(async (work) => {
      await realDb.withTransaction(work);
      const error = new MongoError("test commit result");
      error.addErrorLabel("UnknownTransactionCommitResult");
      throw error;
    });
    expect(await confirmFinish(parent, input, null)).toMatchObject({
      ok: true,
    });
    expect(
      await confirmFinish(
        parent,
        { ...input, attemptId: new ObjectId().toHexString() },
        null,
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "FINISH_ALREADY_DECIDED" },
    });
  });
});
