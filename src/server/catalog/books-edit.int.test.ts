import { ClientSession, MongoNetworkTimeoutError, ObjectId } from "mongodb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { resetDatabase } from "../../../tests/integration/db";
import { resetClock, setClock } from "@/server/lib/clock";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  addBook,
  blockBookInTx,
  editBook,
  findActiveBookIds,
  lockActiveBookForWrite,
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
afterEach(() => {
  resetClock();
  vi.restoreAllMocks();
});

it("saves incomplete drafts and publishes only complete ones without replacing imported fields", async () => {
  const id = await insertBook("draft", "Old", {
    seriesName: "Original series",
  });
  expect(await readBookForAdmin(admin, id)).not.toHaveProperty(
    "catalogRevision",
  );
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

it("refuses to return a blocked or draft book to draft even with missing tags", async () => {
  for (const status of ["blocked", "draft"] as const) {
    const id = await insertBook(status);
    const before = await readBookForAdmin(admin, id);
    expect(
      await editBook(admin, {
        id,
        intent: "confirm-draft",
        revision: 0,
        fields: { ...fields, genres: [] },
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_INTENT" } });
    expect(await readBookForAdmin(admin, id)).toEqual(before);
  }
  expect(await audits()).toBe(0);
});

it("clears stored optional fields and writes an audit for the edited book at the app clock time", async () => {
  const id = await insertBook("draft", "Before edit", {
    subjects: ["animals"],
    readingLevel: "650L",
    customTags: ["cute"],
  });
  const at = new Date("2026-03-01T10:00:00Z");
  setClock(() => at);
  await expect(
    editBook(admin, {
      id,
      intent: "save",
      revision: 0,
      fields: {
        ...fields,
        genres: [],
        subjects: [],
        format: "",
        readingLevel: "",
        customTags: [],
      },
    }),
  ).resolves.toMatchObject({ ok: true, data: { kind: "saved" } });
  const stored = await getDb()
    .collection<{ _id: string }>("books")
    .findOne({ _id: id });
  expect(stored).toMatchObject({
    _id: id,
    title: fields.title,
    lastEditedAt: at,
    lastEditedBy: admin.userId,
    catalogRevision: 1,
  });
  for (const key of [
    "genres",
    "subjects",
    "format",
    "readingLevel",
    "customTags",
  ])
    expect(stored).not.toHaveProperty(key);
  const entries = await getDb()
    .collection<{ actorId: ObjectId; event: string }>("auditLog")
    .find({ event: "catalog.book_edited" })
    .toArray();
  expect(entries).toMatchObject([{ recordId: id, actorRole: "admin" }]);
  expect(entries[0]?.actorId.toHexString()).toBe(admin.userId);
});

it("returns BOOK_NOT_FOUND for a missing book without writing an audit", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  await expect(
    editBook(admin, { id, intent: "save", revision: 0, fields }),
  ).resolves.toMatchObject({
    ok: false,
    error: { code: "BOOK_NOT_FOUND" },
  });
  expect(await audits()).toBe(0);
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

it.each([
  ["active", "publish"],
  ["blocked", "publish"],
  ["draft", "confirm-draft"],
  ["blocked", "confirm-draft"],
  ["active", "confirm-draft"],
] as const)(
  "refuses %s + %s with complete fields and writes nothing",
  async (status, intent) => {
    const id = await insertBook(status);
    const before = await readBookForAdmin(admin, id);
    expect(
      await editBook(admin, { id, intent, revision: 0, fields }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_INTENT" },
    });
    expect(await readBookForAdmin(admin, id)).toEqual(before);
    expect(await audits()).toBe(0);
  },
);

it("clearing an ISBN lets a different book take its unique key", async () => {
  const isbn = "9780439023481";
  const first = await insertBook("draft", "First", { isbn });
  const second = await insertBook("draft", "Second");
  expect(
    await editBook(admin, { id: first, intent: "save", revision: 0, fields }),
  ).toMatchObject({
    ok: true,
    data: { kind: "saved" },
  });
  expect(await readBookForAdmin(admin, first)).not.toHaveProperty("isbn");
  expect(
    await editBook(admin, {
      id: second,
      intent: "save",
      revision: 0,
      fields: { ...fields, title: "Second", noIsbn: false, isbn },
    }),
  ).toMatchObject({
    ok: true,
    data: { kind: "saved", book: { isbn } },
  });
});

it("an active-only write does not stale the editor's Catalog revision", async () => {
  const id = await insertBook("active");
  await expect(
    withTransaction((tx) => lockActiveBookForWrite(tx, id)),
  ).resolves.toBe(true);
  expect(
    await editBook(admin, { id, intent: "save", revision: 0, fields }),
  ).toMatchObject({
    ok: true,
    data: { kind: "saved", book: { catalogRevision: 1 } },
  });
  expect(await audits()).toBe(1);
});

it("competing saves with one revision write one edit and one audit", async () => {
  const id = await insertBook("draft");
  const results = await Promise.all(
    ["First edit", "Second edit"].map((title) =>
      editBook(admin, {
        id,
        intent: "save",
        revision: 0,
        fields: { ...fields, title },
      }),
    ),
  );
  const saved = results.find((r) => r.ok && r.data.kind === "saved");
  const stale = results.find((r) => r.ok && r.data.kind === "stale");
  expect(saved).toMatchObject({ data: { book: { catalogRevision: 1 } } });
  expect(stale).toMatchObject({
    data: { current: await readBookForAdmin(admin, id) },
  });
  expect(await audits()).toBe(1);
});

it("serializes demotion and an active-only write on the same book", async () => {
  const id = await insertBook("active");
  const [edit, locked] = await Promise.all([
    editBook(admin, {
      id,
      intent: "confirm-draft",
      revision: 0,
      fields: { ...fields, moods: [] },
    }),
    withTransaction((tx) => lockActiveBookForWrite(tx, id)),
  ]);
  expect(edit).toMatchObject({ ok: true, data: { kind: "saved" } });
  expect(await readBookForAdmin(admin, id)).toMatchObject({
    status: "draft",
    catalogRevision: 1,
  });
  const stored = await getDb()
    .collection<{ _id: string; writeVersion?: number }>("books")
    .findOne({ _id: id });
  expect(stored?.writeVersion ?? 0).toBe(locked ? 1 : 0);
  await expect(
    withTransaction((tx) => lockActiveBookForWrite(tx, id)),
  ).resolves.toBe(false);
  expect(await audits()).toBe(1);
});

it.each([true, false])(
  "reports a committed edit as unconfirmed (driver label: %s) and refuses the old revision",
  async (labelled) => {
    const id = await insertBook("draft");
    // eslint-disable-next-line @typescript-eslint/unbound-method -- the spy calls it with its session
    const real = ClientSession.prototype.withTransaction;
    vi.spyOn(ClientSession.prototype, "withTransaction").mockImplementationOnce(
      async function (
        this: ClientSession,
        ...args: Parameters<ClientSession["withTransaction"]>
      ) {
        await real.apply(this, args);
        const error = new MongoNetworkTimeoutError("commit response lost");
        if (labelled) error.addErrorLabel("UnknownTransactionCommitResult");
        throw error;
      },
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const request = { id, intent: "save" as const, revision: 0, fields };
    const result = await editBook(admin, request);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "SAVE_OUTCOME_UNKNOWN" },
    });
    const persisted = await readBookForAdmin(admin, id);
    expect(persisted).toMatchObject({
      title: fields.title,
      catalogRevision: 1,
    });
    expect(await editBook(admin, request)).toEqual({
      ok: true,
      data: { kind: "stale", current: persisted },
    });
    expect(await audits()).toBe(1);
  },
);
