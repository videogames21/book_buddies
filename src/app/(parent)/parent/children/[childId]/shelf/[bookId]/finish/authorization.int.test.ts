import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { auth } from "@/server/identity-access/auth";
import { getDb } from "@/server/lib/db";
import { getFinishState } from "@/server/shelf/finish";
import { FINISH_CONFIRMATIONS } from "@/server/shelf/shelf-collections";
import { insertBook } from "../../../../../../../../../tests/fixtures/catalog";
import { insertChild } from "../../../../../../../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../../../../../../../tests/fixtures/family";
import { insertShelfEntry } from "../../../../../../../../../tests/fixtures/shelf";
import { insertUserWithRole } from "../../../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../../../tests/integration/db";
import {
  confirmFinish as confirmFinishAction,
  declineFinish as declineFinishAction,
  loadFinish,
  saveFinishNote as saveFinishNoteAction,
} from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const signInAs = (userId: string | null) =>
  mockedAuth.mockResolvedValue(userId ? { user: { id: userId } } : null);

describe("parent finish action authorization", () => {
  let parent: Awaited<ReturnType<typeof insertConsentedMainParent>>;
  let foreignParent: Awaited<ReturnType<typeof insertConsentedMainParent>>;
  let childId: string;
  let foreignChildId: string;
  let bookId: string;

  beforeEach(async () => {
    await resetDatabase();
    parent = await insertConsentedMainParent();
    foreignParent = await insertConsentedMainParent();
    childId = await insertChild(parent.familyId);
    foreignChildId = await insertChild(foreignParent.familyId);
    bookId = await insertBook("active");
    await insertShelfEntry(childId, bookId, "finished");
    signInAs(parent.userId);
  });

  it("loading gives the same answer for another family and unknown or malformed IDs", async () => {
    for (const ids of [
      { childId: foreignChildId, bookId },
      { childId: randomUUID(), bookId },
      { childId: "not/a/child", bookId },
      { childId, bookId: randomUUID() },
      { childId, bookId: "not/a/book" },
    ]) {
      expect(await loadFinish(ids.childId, ids.bookId)).toMatchObject({
        ok: false,
        error: { code: "FINISH_NOT_FOUND" },
      });
    }
  });

  it("loading gives the awaiting state with a new attempt ID each time", async () => {
    const first = await loadFinish(childId, bookId);
    const second = await loadFinish(childId, bookId);

    expect(first).toMatchObject({
      ok: true,
      data: { state: { kind: "awaiting" } },
    });
    if (!first.ok || !second.ok) throw new Error("Expected both reads");
    expect(first.data.attemptId).toMatch(/^[0-9a-f]{24}$/);
    expect(second.data.attemptId).not.toBe(first.data.attemptId);
  });

  it.each(["child", "admin"] as const)(
    "loading refuses a %s session",
    async (role) => {
      const user = await insertUserWithRole(role);
      signInAs(user.userId);

      expect(await loadFinish(childId, bookId)).toMatchObject({
        ok: false,
        error: { code: "NOT_A_PARENT" },
      });
    },
  );

  it("loading refuses a request with no session", async () => {
    signInAs(null);

    expect(await loadFinish(childId, bookId)).toMatchObject({
      ok: false,
      error: { code: "NOT_SIGNED_IN" },
    });
  });

  it("the action refuses another family's child without writing", async () => {
    signInAs(foreignParent.userId);

    const result = await confirmFinishAction(null, await finishForm());

    expect(result).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
    await expectNoConfirmationWrites();
  });

  it.each(["unknown", "malformed"] as const)(
    "the action refuses an %s child ID",
    async (kind) => {
      const form = await finishForm();
      form.set("childId", kind === "unknown" ? randomUUID() : "not/a/child");

      const result = await confirmFinishAction(null, form);

      expect(result).toMatchObject({
        ok: false,
        error: { code: "CHILD_NOT_FOUND" },
      });
      await expectNoConfirmationWrites();
    },
  );

  it.each(["unknown", "malformed"] as const)(
    "the action refuses an %s book ID",
    async (kind) => {
      const form = await finishForm();
      form.set("bookId", kind === "unknown" ? randomUUID() : "not/a/book");

      const result = await confirmFinishAction(null, form);

      expect(result).toMatchObject({
        ok: false,
        error: { code: "BOOK_NOT_AVAILABLE" },
      });
      await expectNoConfirmationWrites();
    },
  );

  it.each(["child", "admin"] as const)(
    "the action checks for a %s session before malformed form data",
    async (role) => {
      const user = await insertUserWithRole(role);
      signInAs(user.userId);
      const malformed = new FormData();
      malformed.set("note", "not saved");

      const result = await confirmFinishAction(null, malformed);

      expect(result).toMatchObject({
        ok: false,
        error: { code: "NOT_A_PARENT" },
      });
      await expectNoConfirmationWrites();
    },
  );

  it("the action checks for no session before malformed form data", async () => {
    signInAs(null);
    const malformed = new FormData();
    malformed.set("note", "not saved");

    const result = await confirmFinishAction(null, malformed);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "NOT_SIGNED_IN" },
    });
    await expectNoConfirmationWrites();
  });

  it("the decline action refuses another family's child without writing", async () => {
    signInAs(foreignParent.userId);

    const result = await declineFinishAction(null, await finishForm());

    expect(result).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
    await expectNoConfirmationWrites();
    expect(await getDb().collection("childNotices").countDocuments()).toBe(0);
  });

  it.each([
    ["child", "NOT_A_PARENT"],
    ["admin", "NOT_A_PARENT"],
    [null, "NOT_SIGNED_IN"],
  ] as const)(
    "the decline action checks a %s session before malformed form data",
    async (role, code) => {
      if (role) signInAs((await insertUserWithRole(role)).userId);
      else signInAs(null);

      const result = await declineFinishAction(null, new FormData());

      expect(result).toMatchObject({ ok: false, error: { code } });
      await expectNoConfirmationWrites();
      expect(await getDb().collection("childNotices").countDocuments()).toBe(0);
    },
  );

  it("the decline action moves the family's own awaiting book back", async () => {
    const result = await declineFinishAction(null, await finishForm());

    expect(result).toEqual({ ok: true, data: { state: "declined" } });
    expect(
      await getDb().collection("shelfEntries").findOne({ childId, bookId }),
    ).toMatchObject({ category: "readingNow" });
    expect(await getDb().collection("childNotices").countDocuments()).toBe(1);
  });

  it("the note action refuses another family's child and any non-parent session", async () => {
    await getDb().collection(FINISH_CONFIRMATIONS).insertOne({
      childId,
      bookId,
      confirmedByParentId: new ObjectId(),
      confirmedAt: new Date(),
    });
    const note = new FormData();
    note.set("childId", childId);
    note.set("bookId", bookId);
    note.set("note", "This note must not be saved by a refusal.");

    signInAs(foreignParent.userId);
    expect(await saveFinishNoteAction(null, note)).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
    for (const role of ["child", "admin"] as const) {
      signInAs((await insertUserWithRole(role)).userId);
      expect(await saveFinishNoteAction(null, new FormData())).toMatchObject({
        ok: false,
        error: { code: "NOT_A_PARENT" },
      });
    }
    signInAs(null);
    expect(await saveFinishNoteAction(null, new FormData())).toMatchObject({
      ok: false,
      error: { code: "NOT_SIGNED_IN" },
    });
    expect(await getDb().collection("parentNotes").countDocuments()).toBe(0);

    signInAs(parent.userId);
    expect(await saveFinishNoteAction(null, note)).toEqual({
      ok: true,
      data: { saved: true },
    });
    expect(await getDb().collection("parentNotes").countDocuments()).toBe(1);
  });

  it("confirms a whitespace-only note without creating a book note", async () => {
    const form = await finishForm();
    form.set("note", " \t\n ");

    const result = await confirmFinishAction(null, form);

    expect(result).toEqual({ ok: true, data: { state: "confirmed" } });
    expect(await getDb().collection("parentNotes").countDocuments()).toBe(0);
    expect(
      await getDb().collection(FINISH_CONFIRMATIONS).countDocuments(),
    ).toBe(1);
    expect(
      await getFinishState(parent.familyId, childId, bookId),
    ).toMatchObject({
      kind: "confirmed",
      note: null,
    });
  });

  async function finishForm(): Promise<FormData> {
    const fields = await getFinishState(parent.familyId, childId, bookId);
    if (fields?.kind !== "awaiting") {
      throw new Error("Missing awaiting finish test fixture");
    }
    const form = new FormData();
    form.set("childId", childId);
    form.set("bookId", bookId);
    form.set("expectedEntryId", fields.expectedEntryId);
    form.set("expectedWriteVersion", String(fields.expectedWriteVersion));
    form.set("attemptId", randomUUID().replaceAll("-", "").slice(0, 24));
    form.set("note", "This note must not be saved by a refusal.");
    return form;
  }

  async function expectNoConfirmationWrites(): Promise<void> {
    const db = getDb();
    expect(await db.collection(FINISH_CONFIRMATIONS).countDocuments()).toBe(0);
    expect(await db.collection("parentNotes").countDocuments()).toBe(0);
    const entry = await db
      .collection("shelfEntries")
      .findOne({ childId, bookId });
    expect(entry).toMatchObject({ childId, bookId, category: "finished" });
    expect(entry?.writeVersion ?? 0).toBe(0);
  }
});
