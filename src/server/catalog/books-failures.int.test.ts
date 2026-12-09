import { MongoServerError } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/lib/db";
import { resetClock, setClock } from "@/server/lib/clock";
import { buildNewBookSchema } from "@/shared/catalog/new-book-schema";
import { TAG_LISTS } from "@/shared/catalog/tags";
import { insertBook } from "../../../tests/fixtures/catalog";
import { resetDatabase } from "../../../tests/integration/db";

// UC-ADM-add-content 6a and the 5a "both keys" row. The in-memory server cannot be made
// to fail on demand, so these tests reach failures through the two seams the design names:
// booksCollection(db), wrapped in a Proxy whose insertOne throws, and appendAudit.

const hooks = vi.hoisted(
  (): {
    insertError?: Error;
    updateError?: Error;
    findError?: Error;
    auditError?: Error;
    auditThenError?: Error;
  } => ({}),
);

vi.mock("./books-collection", async (importOriginal) => {
  const original = await importOriginal<typeof import("./books-collection")>();
  return {
    ...original,
    booksCollection: (db: Parameters<typeof original.booksCollection>[0]) => {
      const real = original.booksCollection(db);
      return new Proxy(real, {
        get(target, property) {
          const failure = hooks.insertError;
          if (property === "insertOne" && failure)
            return () => Promise.reject(failure);
          const updateFailure = hooks.updateError;
          if (property === "findOneAndUpdate" && updateFailure)
            return () => Promise.reject(updateFailure);
          const lookupFailure = hooks.findError;
          if (property === "findOne" && lookupFailure)
            return () => Promise.reject(lookupFailure);
          const value = Reflect.get(target, property) as unknown;
          return typeof value === "function"
            ? (value as (...args: unknown[]) => unknown).bind(target)
            : value;
        },
      });
    },
  };
});

vi.mock("@/server/audit/audit-log", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/server/audit/audit-log")>();
  return {
    ...original,
    appendAudit: async (...args: Parameters<typeof original.appendAudit>) => {
      if (hooks.auditError !== undefined) throw hooks.auditError;
      await original.appendAudit(...args);
      // The entry is really written, then the add fails: it must roll back with the book.
      if (hooks.auditThenError !== undefined) throw hooks.auditThenError;
    },
  };
});

const { addBook, editBook, readBookForAdmin } = await import("./books");

const NOW = new Date("2026-03-01T10:00:00Z");
const ADMIN = { userId: "64b7f0f0f0f0f0f0f0f0f0f0", role: "admin" } as const;

function newBook(change: Record<string, unknown> = {}) {
  return buildNewBookSchema({ tags: TAG_LISTS, now: NOW }).parse({
    title: "The Moon Garden",
    author: "A. Writer",
    year: 2001,
    isbn: "9780439023481",
    noIsbn: false,
    genres: ["fantasy"],
    moods: ["calm"],
    format: "picture book",
    length: "quick read",
    ageMin: 6,
    ageMax: 8,
    readingChallenge: "reading independently",
    customTags: ["cute"],
    ...change,
  });
}

const books = () => getDb().collection("books");
const audit = () => getDb().collection("auditLog");

beforeEach(async () => {
  await resetDatabase();
  setClock(() => NOW);
  hooks.insertError = undefined;
  hooks.updateError = undefined;
  hooks.findError = undefined;
  hooks.auditError = undefined;
  hooks.auditThenError = undefined;
});
afterEach(() => {
  resetClock();
});

describe("6a saving fails", () => {
  it("returns SAVE_FAILED with an error ID and leaves no book and no audit entry when the insert throws", async () => {
    hooks.insertError = new Error("disk on fire: The Moon Garden");
    const result = await addBook(ADMIN, newBook());
    expect(result).toMatchObject({
      ok: false,
      error: { code: "SAVE_FAILED", errorId: expect.any(String) as unknown },
    });
    if (!result.ok) expect(result.error.message).not.toMatch(/disk on fire/);
    expect(await books().countDocuments()).toBe(0);
    expect(await audit().countDocuments()).toBe(0);
  });

  it("leaves no book when the audit append fails after the insert", async () => {
    hooks.auditError = new Error("audit down");
    const result = await addBook(ADMIN, newBook());
    expect(result).toMatchObject({ ok: false, error: { code: "SAVE_FAILED" } });
    expect(await books().countDocuments()).toBe(0);
    expect(await audit().countDocuments()).toBe(0);
  });

  it("rolls back an audit entry that was already written when the add then fails", async () => {
    hooks.auditThenError = new Error("fails after the audit write");
    const result = await addBook(ADMIN, newBook());
    expect(result).toMatchObject({ ok: false, error: { code: "SAVE_FAILED" } });
    expect(await books().countDocuments()).toBe(0);
    expect(await audit().countDocuments()).toBe(0);
  });

  it("returns BOOK_ALREADY_EXISTS without a summary when the duplicate lookup fails", async () => {
    hooks.insertError = new MongoServerError({
      message: "E11000 duplicate key",
      code: 11000,
      keyPattern: { isbn: 1 },
    });
    hooks.findError = new Error("lookup down");
    expect(await addBook(ADMIN, newBook())).toMatchObject({
      ok: false,
      error: {
        code: "BOOK_ALREADY_EXISTS",
        message: "This book is already in the catalog.",
      },
    });
  });

  it("logs the error ID but no title, author or tag", async () => {
    hooks.insertError = new Error(
      "The Moon Garden by A. Writer, cute, fantasy",
    );
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await addBook(ADMIN, newBook());
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("errorId");
    for (const secret of ["Moon Garden", "Writer", "cute", "fantasy"])
      expect(logged).not.toContain(secret);
    spy.mockRestore();
  });
});

describe("5a both keys disagree", () => {
  function duplicate(keyPattern: Record<string, number>) {
    return new MongoServerError({
      message: "E11000 duplicate key",
      code: 11000,
      keyPattern,
    });
  }

  async function setUp() {
    // Book A has the new book's ISBN; book B has its title and author.
    await insertBook("active", "Book A", {
      author: "Author A",
      isbn: "9780439023481",
    });
    await insertBook("blocked", "The Moon Garden", {
      author: "A. Writer",
      matchKey: "the moon garden\u001fa writer",
    });
  }

  it.each([
    ["isbn", { isbn: 1 }, "Book A"],
    ["matchKey", { matchKey: 1 }, "The Moon Garden"],
    ["both", { isbn: 1, matchKey: 1 }, "Book A"],
  ])(
    "reports the book the %s keyPattern names (both: the ISBN's)",
    async (_name, keyPattern, title) => {
      await setUp();
      hooks.insertError = duplicate(keyPattern);
      const result = await addBook(ADMIN, newBook());
      expect(result).toMatchObject({
        ok: true,
        data: {
          kind: "duplicate",
          existing: { id: expect.any(String) as unknown, title },
        },
      });
    },
  );

  it("is BOOK_ALREADY_EXISTS when the duplicate summary is unavailable", async () => {
    hooks.insertError = duplicate({ isbn: 1 });
    expect(await addBook(ADMIN, newBook())).toMatchObject({
      ok: false,
      error: { code: "BOOK_ALREADY_EXISTS" },
    });
  });
});

it("returns the edit duplicate error when the conflicting book is unavailable", async () => {
  const id = await insertBook("draft", "Before edit");
  const before = await readBookForAdmin(ADMIN, id);
  hooks.updateError = new MongoServerError({
    message: "E11000 duplicate key",
    code: 11000,
    keyPattern: { isbn: 1 },
  });
  await expect(
    editBook(ADMIN, {
      id,
      revision: 0,
      intent: "save",
      fields: { ...newBook(), noIsbn: false },
    }),
  ).resolves.toMatchObject({
    ok: false,
    error: { code: "BOOK_ALREADY_EXISTS" },
  });
  expect(await readBookForAdmin(ADMIN, id)).toEqual(before);
  expect(await audit().countDocuments({ event: "catalog.book_edited" })).toBe(
    0,
  );
});

it("rolls back both an edit and its audit if the audit append fails", async () => {
  const id = await insertBook("draft", "Before edit");
  const before = await readBookForAdmin(ADMIN, id);
  hooks.auditThenError = new Error("audit append failed");
  const fields = { ...newBook({ title: "Attempted edit" }), noIsbn: false };
  expect(
    await editBook(ADMIN, { id, revision: 0, intent: "save", fields }),
  ).toMatchObject({
    ok: false,
    error: { code: "SAVE_FAILED" },
  });
  expect(await readBookForAdmin(ADMIN, id)).toEqual(before);
  expect(await audit().countDocuments({ event: "catalog.book_edited" })).toBe(
    0,
  );
});
