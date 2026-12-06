import { ObjectId } from "mongodb";
import { beforeEach, expect, it } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { resetDatabase } from "../../../tests/integration/db";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  addBook,
  blockBookInTx,
  editBook,
  findActiveBookIds,
  readBookForAdmin,
} from "./books";
import { buildNewBookSchema } from "@/shared/catalog/new-book-schema";
import { TAG_LISTS } from "@/shared/catalog/tags";

const admin = { role: "admin" as const, userId: new ObjectId().toHexString() };
const fields = {
  title: "The Moon Garden",
  author: "A. Writer",
  year: "2001",
  noIsbn: true,
  genres: ["fantasy"],
  moods: ["calm"],
  format: "picture book",
  length: "quick read",
  ageMin: "6",
  ageMax: "8",
  readingChallenge: "reading independently",
};
const audits = () =>
  getDb()
    .collection("auditLog")
    .countDocuments({ event: "catalog.book_edited" });

beforeEach(resetDatabase);

it("saves incomplete drafts and publishes only complete ones without replacing imported fields", async () => {
  const id = await insertBook("draft", "Old", {
    seriesName: "Original series",
  });
  expect(
    await editBook(admin, {
      id,
      intent: "save",
      revision: 0,
      fields: { ...fields, moods: [] },
    }),
  ).toMatchObject({
    ok: true,
    data: {
      kind: "saved",
      book: {
        id,
        status: "draft",
        catalogRevision: 1,
        seriesName: "Original series",
        lastEditedBy: admin.userId,
      },
    },
  });
  expect(await readBookForAdmin(admin, id)).not.toHaveProperty("moods");
  expect(
    await editBook(admin, {
      id,
      intent: "publish",
      revision: 1,
      fields: { ...fields, moods: [], ageMax: "" },
    }),
  ).toMatchObject({
    ok: false,
    error: {
      code: "PUBLISH_INCOMPLETE",
      message: expect.stringMatching(/mood.*suggested age max/) as unknown,
    },
  });
  expect(await findActiveBookIds([id])).toEqual([]);
  expect(
    await editBook(admin, { id, intent: "publish", revision: 1, fields }),
  ).toMatchObject({
    ok: true,
    data: { kind: "saved", book: { id, status: "active", catalogRevision: 2 } },
  });
  expect(await findActiveBookIds([id])).toEqual([id]);
  expect(await audits()).toBe(2);
});

it("leaves an active book alone without confirmation and demotes it after confirmation", async () => {
  const id = await insertBook("active");
  const incomplete = { ...fields, genres: [] };
  expect(
    await editBook(admin, {
      id,
      intent: "save",
      revision: 0,
      fields: incomplete,
    }),
  ).toEqual({
    ok: true,
    data: { kind: "confirm-draft", revision: 0, missingTags: ["genres"] },
  });
  expect(await audits()).toBe(0);
  expect(await findActiveBookIds([id])).toEqual([id]);
  expect(
    await editBook(admin, {
      id,
      intent: "confirm-draft",
      revision: 0,
      fields: incomplete,
    }),
  ).toMatchObject({
    ok: true,
    data: { kind: "saved", book: { status: "draft", catalogRevision: 1 } },
  });
  expect(await findActiveBookIds([id])).toEqual([]);
});

it("detects a block after the editor opened and preserves block metadata on Save", async () => {
  const id = await insertBook("draft");
  await withTransaction((tx) =>
    blockBookInTx(tx, id, admin.userId, "content concern"),
  );
  expect(
    await editBook(admin, { id, intent: "save", revision: 0, fields }),
  ).toMatchObject({
    ok: true,
    data: { kind: "stale", current: { status: "blocked", catalogRevision: 1 } },
  });
  expect(
    await editBook(admin, { id, intent: "publish", revision: 1, fields }),
  ).toMatchObject({
    ok: false,
    error: { code: "INVALID_INTENT" },
  });
  expect(
    await editBook(admin, {
      id,
      intent: "save",
      revision: 1,
      fields: { ...fields, ageMin: "" },
    }),
  ).toMatchObject({
    ok: true,
    data: {
      kind: "saved",
      book: {
        status: "blocked",
        blockReason: "content concern",
        catalogRevision: 2,
      },
    },
  });
  expect(await audits()).toBe(1);
});

it("links a duplicate without updating the attempted book or writing an edit audit", async () => {
  const added = await addBook(
    admin,
    buildNewBookSchema({ tags: TAG_LISTS, now: new Date() }).parse(fields),
  );
  if (!added.ok || !("bookId" in added.data))
    throw new Error("expected a new book");
  const id = await insertBook("draft", "Original");
  expect(
    await editBook(admin, { id, intent: "save", revision: 0, fields }),
  ).toMatchObject({
    ok: true,
    data: {
      kind: "duplicate",
      existing: { id: added.data.bookId, title: fields.title },
    },
  });
  expect(await readBookForAdmin(admin, id)).toMatchObject({
    title: "Original",
    status: "draft",
  });
  expect(await audits()).toBe(0);
});
