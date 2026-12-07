import { readFileSync } from "node:fs";
import { MongoServerError } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getMongoClient, withTransaction } from "@/server/lib/db";
import { resetClock, setClock } from "@/server/lib/clock";
import {
  buildNewBookSchema,
  type NewBook,
} from "@/shared/catalog/new-book-schema";
import { TAG_LISTS } from "@/shared/catalog/tags";
import { insertBook } from "../../../tests/fixtures/catalog";
import { resetDatabase } from "../../../tests/integration/db";
import {
  addBook,
  findActiveBookIds,
  getBooksForReview,
  listBooksForAdmin,
  listCustomTags,
  listPickerBooks,
  lockActiveBookForWrite,
  searchPickerBooks,
} from "./books";

const NOW = new Date("2026-03-01T10:00:00Z");
const ADMIN = { userId: "64b7f0f0f0f0f0f0f0f0f0f0", role: "admin" } as const;

const rawBook = {
  title: "The Moon Garden",
  author: "A. Writer",
  year: 2001,
  isbn: "9780439023481",
  noIsbn: false,
  genres: ["fantasy"],
  subjects: ["animals"],
  moods: ["calm"],
  format: "picture book",
  length: "quick read",
  ageMin: 6,
  ageMax: 8,
  readingChallenge: "reading independently",
  readingLevel: "650L",
  customTags: ["cute"],
};

/** A validated book, built the way the action builds it. */
function newBook(change: Record<string, unknown> = {}): NewBook {
  return buildNewBookSchema({ tags: TAG_LISTS, now: NOW }).parse({
    ...rawBook,
    ...change,
  });
}

const books = () => getDb().collection("books");
const audit = () => getDb().collection("auditLog");

beforeEach(async () => {
  await resetDatabase();
  setClock(() => NOW);
});
afterEach(() => {
  resetClock();
});

describe("addBook, main", () => {
  it("saves one draft book with a UUID, the entered values and the clock's time, and one audit entry", async () => {
    const result = await addBook(ADMIN, newBook());
    if (!result.ok) throw new Error(result.error.code);

    const stored = await books().find().toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      _id: result.data.bookId,
      title: "The Moon Garden",
      author: "A. Writer",
      year: 2001,
      isbn: "9780439023481",
      genres: ["fantasy"],
      subjects: ["animals"],
      moods: ["calm"],
      format: "picture book",
      length: "quick read",
      ageMin: 6,
      ageMax: 8,
      readingChallenge: "reading independently",
      readingLevel: "650L",
      customTags: ["cute"],
      status: "draft",
      createdAt: NOW,
    });
    expect(result.data.bookId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(await audit().countDocuments()).toBe(1);
  });

  it("saves a book as draft even with every required tag", async () => {
    await addBook(ADMIN, newBook());
    expect((await books().findOne({}))?.status).toBe("draft");
  });

  it("saves with no ISBN, subjects, reading level or custom tags, leaving them absent", async () => {
    const result = await addBook(
      ADMIN,
      newBook({
        isbn: "",
        noIsbn: true,
        subjects: [],
        readingLevel: "",
        customTags: [],
      }),
    );
    expect(result.ok).toBe(true);
    const stored = await books().findOne({});
    for (const field of ["isbn", "subjects", "readingLevel", "customTags"])
      expect(stored).not.toHaveProperty(field);
  });

  it("saves two books that both have no ISBN", async () => {
    const none = { isbn: "", noIsbn: true };
    expect((await addBook(ADMIN, newBook({ ...none, title: "One" }))).ok).toBe(
      true,
    );
    expect((await addBook(ADMIN, newBook({ ...none, title: "Two" }))).ok).toBe(
      true,
    );
    expect(await books().countDocuments()).toBe(2);
  });
});

describe("addBook, POST-3 audit", () => {
  it("records the admin, role, action, book ID and time, and no title, author or tag", async () => {
    const result = await addBook(ADMIN, newBook());
    if (!result.ok) throw new Error(result.error.code);
    const entries = await audit().find().toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual({
      _id: entries[0]._id,
      actorId: expect.objectContaining({}) as unknown,
      actorRole: "admin",
      event: "catalog.book_added",
      recordId: result.data.bookId,
      occurredAt: NOW,
    });
    expect(String(entries[0].actorId)).toBe(ADMIN.userId);
    const text = JSON.stringify(entries[0]);
    for (const secret of ["Moon Garden", "Writer", "cute", "fantasy"])
      expect(text).not.toContain(secret);
  });
});

describe("addBook, 4d custom tags", () => {
  it("keeps one stored tag for Friend, ' friend ' and FRIEND, and lists it once", async () => {
    await addBook(
      ADMIN,
      newBook({ customTags: ["Friend", " friend "], isbn: "", noIsbn: true }),
    );
    await addBook(
      ADMIN,
      newBook({
        title: "Another",
        customTags: ["FRIEND", "Zebra"],
        isbn: "",
        noIsbn: true,
      }),
    );
    const stored = await books().find({ title: "The Moon Garden" }).toArray();
    expect(stored[0].customTags).toEqual(["friend"]);
    expect(await listCustomTags(ADMIN)).toEqual(["friend", "zebra"]);
  });
});

describe("listCustomTags", () => {
  it("returns each distinct tag once, sorted, whatever order the books were added in", async () => {
    await insertBook("draft", "One", { customTags: ["zebra", "mango"] });
    await insertBook("blocked", "Two", { customTags: ["apple", "mango"] });
    await insertBook("active", "Three", {});
    expect(await listCustomTags(ADMIN)).toEqual(["apple", "mango", "zebra"]);
  });
});

describe("addBook, 5a duplicates", () => {
  it("reports a second book with the same ISBN, entered as ISBN-10 then ISBN-13, and adds nothing", async () => {
    await addBook(ADMIN, newBook({ isbn: "0439023483" }));
    const second = await addBook(
      ADMIN,
      newBook({ title: "Other Title", isbn: "9780439023481" }),
    );
    expect(second).toMatchObject({
      ok: false,
      error: { code: "BOOK_ALREADY_EXISTS" },
    });
    if (!second.ok) {
      expect(second.error.message).toContain("The Moon Garden");
      expect(second.error.message).toContain("A. Writer");
      expect(second.error.message).toContain("2001");
      expect(second.error.message).toContain("draft");
    }
    expect(await books().countDocuments()).toBe(1);
    expect(await audit().countDocuments()).toBe(1);
  });

  it.each([
    ["case", "THE MOON GARDEN", "a. writer"],
    ["accents", "The Moön Gården", "Á. Writer"],
    ["punctuation", "The Moon Garden!", "A Writer"],
    ["extra spaces", "  The   Moon  Garden ", "A.   Writer"],
  ])(
    "reports the same title and author differing in %s",
    async (_n, title, author) => {
      await addBook(ADMIN, newBook({ isbn: "", noIsbn: true }));
      const second = await addBook(
        ADMIN,
        newBook({ title, author, isbn: "", noIsbn: true }),
      );
      expect(second).toMatchObject({
        ok: false,
        error: { code: "BOOK_ALREADY_EXISTS" },
      });
      expect(await books().countDocuments()).toBe(1);
    },
  );

  it("reports a book that matches a blocked book, which stays blocked", async () => {
    await insertBook("blocked", "The Moon Garden", {
      author: "A. Writer",
      matchKey: "the moon garden\u001fa writer",
    });
    const result = await addBook(ADMIN, newBook({ isbn: "", noIsbn: true }));
    expect(result).toMatchObject({
      ok: false,
      error: { code: "BOOK_ALREADY_EXISTS" },
    });
    if (!result.ok) expect(result.error.message).toContain("blocked");
    expect(await books().countDocuments()).toBe(1);
    expect((await books().findOne({}))?.status).toBe("blocked");
    expect(await audit().countDocuments()).toBe(0);
  });

  it("leaves exactly one book and one audit entry when two admins add one book at once", async () => {
    for (let round = 0; round < 3; round++) {
      await resetDatabase();
      const results = await Promise.all([
        addBook(ADMIN, newBook()),
        addBook(ADMIN, newBook()),
      ]);
      const winners = results.filter((r) => r.ok);
      const losers = results.filter((r) => !r.ok);
      expect(winners).toHaveLength(1);
      expect(losers).toHaveLength(1);
      expect(losers[0]).toMatchObject({
        error: { code: "BOOK_ALREADY_EXISTS" },
      });
      expect(await books().countDocuments()).toBe(1);
      expect(await audit().countDocuments()).toBe(1);
    }
  });
});

describe("Catalog reads", () => {
  it("lists every status, blocked included, newest first, ties in a stable order", async () => {
    const created = (iso: string) => ({ createdAt: new Date(iso) });
    const old = await insertBook(
      "active",
      "Old",
      created("2026-01-01T00:00:00Z"),
    );
    const blocked = await insertBook(
      "blocked",
      "Blocked",
      created("2026-02-01T00:00:00Z"),
    );
    const tieA = await insertBook(
      "draft",
      "Tie A",
      created("2026-03-01T00:00:00Z"),
    );
    const tieB = await insertBook(
      "draft",
      "Tie B",
      created("2026-03-01T00:00:00Z"),
    );

    const rows = await listBooksForAdmin(ADMIN);
    const [firstTie, secondTie] = [tieA, tieB].sort();
    expect(rows.map((row) => row.id)).toEqual([
      firstTie,
      secondTie,
      blocked,
      old,
    ]);
    expect(rows[0]).toMatchObject({
      id: firstTie,
      title: expect.stringMatching(/^Tie [AB]$/) as unknown,
      author: "A. Writer",
      year: 2001,
      status: "draft",
    });
    expect(rows.map((row) => row.status)).toContain("blocked");
  });

  it("returns every stored field of a book from the admin list", async () => {
    const id = await insertBook("active", "Full", {
      isbn: "9780439023481",
      subjects: ["animals"],
      readingLevel: "650L",
      seriesName: "Moon books",
      customTags: ["secret"],
    });
    const stored = await books().findOne({ _id: id as never });
    const { _id, ...fields } = stored as unknown as { _id: string };

    expect(await listBooksForAdmin(ADMIN)).toEqual([{ id: _id, ...fields }]);
  });

  it("returns custom tags and reading level from no read for a child, a parent or a search, only the admin list", async () => {
    const id = await insertBook("active", "Tagged", {
      customTags: ["secret"],
      readingLevel: "650L",
    });
    const picker = await listPickerBooks();
    const search = await searchPickerBooks("Tagged", [], 20);
    const found = await findActiveBookIds([id]);
    expect(found).toEqual([id]);
    expect(search.map((book) => book.id)).toEqual([id]);
    expect(JSON.stringify([picker, search])).not.toMatch(
      /secret|650L|customTags|readingLevel/,
    );
    // The admin list is the one read that returns them.
    expect(JSON.stringify(await listBooksForAdmin(ADMIN))).toMatch(
      /secret.*650L|650L.*secret/,
    );
  });
});

describe("searchPickerBooks (UC-REC-kid-onboarding step 4, #176)", () => {
  const ids = (found: { id: string }[]) => found.map((book) => book.id);

  it("4, search: matches the title or the author, any case, anywhere in it; active books only, by title then ID", async () => {
    const inTitle = await insertBook("active", "The Harbor Cat");
    const atStart = await insertBook("active", "harbor Lights");
    const byAuthor = await insertBook("active", "Snow Day", {
      author: "Mia HARBORSIDE",
    });
    await insertBook("active", "Unrelated");
    await insertBook("draft", "Harbor Draft");
    await insertBook("blocked", "Harbor Blocked");

    const found = await searchPickerBooks("hArBoR", [], 20);

    // No collation: capitals sort before lowercase (design/rec.md).
    expect(ids(found)).toEqual([byAuthor, inTitle, atStart]);
    expect(found[0]).toEqual({
      id: byAuthor,
      title: "Snow Day",
      author: "Mia HARBORSIDE",
    });
  });

  it("4, search: ties on the title are in ID order, and 25 matches give 20", async () => {
    const all = await Promise.all(
      Array.from({ length: 25 }, () => insertBook("active", "Same Title")),
    );

    const found = await searchPickerBooks("same", [], 20);

    expect(ids(found)).toEqual([...all].sort().slice(0, 20));
  });

  it("4, search: returns the series name when the book has one", async () => {
    const id = await insertBook("active", "Owl Night", {
      seriesName: "Night Owls",
    });

    expect(await searchPickerBooks("owl", [], 20)).toEqual([
      { id, title: "Owl Night", author: "A. Writer", seriesName: "Night Owls" },
    ]);
  });

  it("4a: leaves out the IDs it is given and nothing else", async () => {
    const kept = await insertBook("active", "Fox Tale");
    const excluded = await insertBook("active", "Fox Den");

    expect(ids(await searchPickerBooks("fox", [excluded], 20))).toEqual([kept]);
  });

  it("4, literal text: .*, ( and \\ match only books that hold them as typed, and throw nothing", async () => {
    const dots = await insertBook("active", "Why.* Not");
    const paren = await insertBook("active", "Cats (and Dogs)");
    const slash = await insertBook("active", "Back\\slash");
    await insertBook("active", "Plain Book");

    expect(ids(await searchPickerBooks(".*", [], 20))).toEqual([dots]);
    expect(ids(await searchPickerBooks("(", [], 20))).toEqual([paren]);
    expect(ids(await searchPickerBooks("\\", [], 20))).toEqual([slash]);
  });

  it("4: no match is an empty list", async () => {
    await insertBook("active", "Moon Garden");

    expect(await searchPickerBooks("zebra", [], 20)).toEqual([]);
  });
});

describe("lockActiveBookForWrite (OI-58)", () => {
  it("matches an active book once per call and changes nothing else", async () => {
    const id = await insertBook("active");
    const before = await books().findOne({ _id: id as never });

    const first = await withTransaction((tx) => lockActiveBookForWrite(tx, id));
    const second = await withTransaction((tx) =>
      lockActiveBookForWrite(tx, id),
    );

    expect([first, second]).toEqual([true, true]);
    expect(await books().findOne({ _id: id as never })).toEqual({
      ...before,
      writeVersion: 2,
    });
  });

  it("matches no draft, blocked or unknown book, and writes nothing to them", async () => {
    const draft = await insertBook("draft", "Draft");
    const blocked = await insertBook("blocked", "Blocked");
    for (const id of [draft, blocked, "no-such-book"]) {
      expect(
        await withTransaction((tx) => lockActiveBookForWrite(tx, id)),
      ).toBe(false);
    }
    expect(
      await books().countDocuments({ writeVersion: { $exists: true } }),
    ).toBe(0);
  });

  it("conflicts with a block written in another open transaction", async () => {
    const id = await insertBook("active");
    const blocker = getMongoClient().startSession();
    try {
      blocker.startTransaction();
      await books().updateOne(
        { _id: id as never },
        { $set: { status: "blocked" } },
        { session: blocker },
      );
      // The lock in its own transaction meets the uncommitted block: a write conflict.
      const locker = getMongoClient().startSession();
      try {
        locker.startTransaction();
        const error: unknown = await lockActiveBookForWrite(locker, id).then(
          () => null,
          (err: unknown) => err,
        );
        expect(
          error instanceof MongoServerError &&
            error.hasErrorLabel("TransientTransactionError"),
        ).toBe(true);
        await locker.abortTransaction().catch(() => undefined);
      } finally {
        await locker.endSession();
      }
      await blocker.commitTransaction();
    } finally {
      await blocker.endSession();
    }
    // Once the block has committed, the lock matches nothing.
    expect(await withTransaction((tx) => lockActiveBookForWrite(tx, id))).toBe(
      false,
    );
  });
});

describe("Admin boundary", () => {
  it("adds a book without reading or writing any other collection", async () => {
    await addBook(ADMIN, newBook());
    const names = (await getDb().listCollections().toArray()).map(
      (c) => c.name,
    );
    for (const name of names) {
      if (name === "books" || name === "auditLog") continue;
      expect(await getDb().collection(name).countDocuments()).toBe(0);
    }
  });

  it("imports no child, parent or family code", () => {
    for (const file of ["books.ts", "books-collection.ts", "insert-error.ts"]) {
      const source = readFileSync(`src/server/catalog/${file}`, "utf8");
      expect(source).not.toMatch(
        /accounts-family|child-identity|recommendation|safety-flagging/,
      );
    }
  });
});

describe("Logging", () => {
  it("logs nothing about a successful add", async () => {
    const spies = (["log", "info", "warn", "error"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    await addBook(ADMIN, newBook());
    await addBook(ADMIN, newBook()); // a duplicate
    const logged = JSON.stringify(spies.flatMap((spy) => spy.mock.calls));
    for (const secret of ["Moon Garden", "Writer", "cute", "fantasy"])
      expect(logged).not.toContain(secret);
    spies.forEach((spy) => {
      spy.mockRestore();
    });
  });
});

describe("getBooksForReview (UC-REC-parent-review)", () => {
  it("returns the title, author and tags of the active books only, and no private field", async () => {
    const active = await insertBook("active", "Kept", {
      subjects: ["animals"],
      readingLevel: "650L",
      customTags: ["secret"],
    });
    const draft = await insertBook("draft", "Draft");
    const blocked = await insertBook("blocked", "Blocked");

    const found = await getBooksForReview([active, draft, blocked, "missing"]);

    expect(found).toEqual([
      {
        id: active,
        title: "Kept",
        author: "A. Writer",
        genres: ["fantasy"],
        subjects: ["animals"],
        moods: ["calm"],
        length: "quick read",
      },
    ]);
    expect(JSON.stringify(found)).not.toMatch(/secret|650L/);
    expect(await getBooksForReview([])).toEqual([]);
  });

  it("with an age, keeps only books whose band contains it, inclusive; without one, every active book", async () => {
    const sixToEight = await insertBook("active", "Six to eight");
    const nineToEleven = await insertBook("active", "Nine to eleven", {
      ageMin: 9,
      ageMax: 11,
    });
    const ids = [sixToEight, nineToEleven];
    const titles = async (age?: number) =>
      (await getBooksForReview(ids, age === undefined ? {} : { age }))
        .map((book) => book.title)
        .sort();

    expect(await titles()).toEqual(["Nine to eleven", "Six to eight"]);
    expect(await titles(6)).toEqual(["Six to eight"]);
    expect(await titles(8)).toEqual(["Six to eight"]);
    expect(await titles(9)).toEqual(["Nine to eleven"]);
    expect(await titles(12)).toEqual([]);
  });
});
