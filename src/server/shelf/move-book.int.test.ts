import { MongoError, ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertRating,
  insertShelfEntry,
} from "../../../tests/fixtures/shelf";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import type { ChildSession } from "@/server/identity-access/sessions";
import { SHELF_CATEGORIES, type ShelfCategory } from "./shelf-collections";

vi.mock("@/server/lib/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/lib/db")>();
  return { ...real, withTransaction: vi.fn(real.withTransaction) };
});

const { getMovableBook, moveShelfBook } = await import("./move-book");
const { getShelfForChild } = await import("./child-shelf");
const { getShelfForParent } = await import("./parent-shelf");
const { recordRating } = await import("./ratings");
const { removeBookForParent } = await import("./parent-removal");
const { deleteChildRecords, ensureShelfIndexes } =
  await import("./shelf-collections");
const { getDb, withTransaction } = await import("@/server/lib/db");
const realDb =
  await vi.importActual<typeof import("@/server/lib/db")>("@/server/lib/db");
const { setClock, resetClock } = await import("@/server/lib/clock");

const AT = new Date("2026-11-30T14:00:00Z");

type Family = {
  parent: { userId: string; familyId: string; parentRole: "main" };
};

async function consentedChild(
  nickname = "Starfish",
): Promise<Family & { session: ChildSession; childId: string }> {
  const parent = await insertParent({ parentRole: "main" });
  await insertConsentRecord(parent, true);
  const childId = await insertChild(parent.familyId, { nickname });
  return {
    parent: parent as Family["parent"],
    childId,
    session: {
      userId: new ObjectId().toHexString(),
      childId,
      sessionId: new ObjectId(),
    },
  };
}

const entryOf = (childId: string, bookId: string) =>
  getDb().collection("shelfEntries").findOne({ childId, bookId });
const move = (session: ChildSession, bookId: string, category: ShelfCategory) =>
  moveShelfBook(session, { bookId, category });

async function versions(childId: string, familyId: string) {
  const [child, consent] = await Promise.all([
    getDb()
      .collection<{ _id: string; writeVersion?: number }>("children")
      .findOne({ _id: childId }),
    getDb()
      .collection<{ familyId: ObjectId; consentWriteVersion?: number }>(
        "consentRecords",
      )
      .findOne({ familyId: new ObjectId(familyId) }),
  ]);
  return {
    child: child?.writeVersion ?? 0,
    consent: consent?.consentWriteVersion ?? 0,
  };
}

beforeEach(async () => {
  await resetDatabase();
  vi.mocked(withTransaction).mockClear();
  setClock(() => AT);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  resetClock();
  vi.restoreAllMocks();
});

describe("move page data and authorization", () => {
  it("reads only the child's active book, with an exact URL-safe Catalog ID", async () => {
    const { session, childId } = await consentedChild();
    const other = await consentedChild("Otter");
    // Use a legal but unusual opaque ID as the real key, including URL delimiters.
    const exactId = "catalog / one:?#%";
    await insertBook("active", "An Exact ID", { _id: exactId });
    await insertShelfEntry(childId, exactId, "finished");

    expect(await getMovableBook(session, exactId)).toEqual({
      ok: true,
      data: {
        bookId: exactId,
        title: "An Exact ID",
        category: "finished",
        awaitingConfirmation: true,
      },
    });
    expect(await getMovableBook(other.session, exactId)).toMatchObject({
      ok: false,
      error: { code: "NOT_ON_SHELF" },
    });
  });

  it("does not disclose missing, foreign, draft or blocked book reasons in the result payload", async () => {
    const { session, childId } = await consentedChild();
    for (const status of ["draft", "blocked"] as const) {
      const bookId = await insertBook(status, `A ${status} book`);
      await insertShelfEntry(childId, bookId, "readingNow");
      const result = await getMovableBook(session, bookId);
      expect(result).toEqual({
        ok: false,
        error: {
          code: "BOOK_NOT_FOUND",
          message: "This book isn’t on your shelf right now.",
        },
      });
      expect(JSON.stringify(result)).not.toMatch(
        /childId|nickname|grade|score|count/,
      );
    }
    expect(await getMovableBook(session, "not-on-this-shelf")).toMatchObject({
      ok: false,
      error: { code: "NOT_ON_SHELF" },
    });
  });
});

describe("authorization before non-writing outcomes", () => {
  const paths = [
    {
      label: "same-category",
      source: "readingNow",
      target: "readingNow",
    },
    {
      label: "retraction-required",
      source: "finished",
      target: "maybeLater",
    },
  ] as const satisfies readonly {
    label: string;
    source: ShelfCategory;
    target: ShelfCategory;
  }[];

  it.each(paths)(
    "rejects revoked consent on the $label path without a write",
    async ({ source, target }) => {
      const { parent, session, childId } = await consentedChild();
      const bookId = await insertBook("active", "Moon Garden");
      await insertShelfEntry(childId, bookId, source);
      const before = await entryOf(childId, bookId);
      await getDb()
        .collection("consentRecords")
        .updateOne(
          { familyId: new ObjectId(parent.familyId) },
          { $set: { revokedAt: AT } },
        );

      expect(await move(session, bookId, target)).toMatchObject({
        ok: false,
        error: { code: "CONSENT_NOT_CONFIRMED" },
      });
      expect(await entryOf(childId, bookId)).toEqual(before);
      expect(await versions(childId, parent.familyId)).toEqual({
        child: 0,
        consent: 0,
      });
    },
  );

  it.each(paths)(
    "rejects a deleted child on the $label path without touching the orphaned entry",
    async ({ source, target }) => {
      const { parent, session, childId } = await consentedChild();
      const bookId = await insertBook("active", "Moon Garden");
      await insertShelfEntry(childId, bookId, source);
      const before = await entryOf(childId, bookId);
      await getDb()
        .collection<{ _id: string }>("children")
        .deleteOne({ _id: childId });

      expect(await move(session, bookId, target)).toMatchObject({
        ok: false,
        error: { code: "CHILD_NOT_FOUND" },
      });
      expect(await entryOf(childId, bookId)).toEqual(before);
      expect(await versions(childId, parent.familyId)).toEqual({
        child: 0,
        consent: 0,
      });
    },
  );
});

describe("main move flow and writeVersion", () => {
  it.each(SHELF_CATEGORIES)(
    "moves to %s and increments exactly one version",
    async (category) => {
      const { parent, session, childId } = await consentedChild();
      const bookId = await insertBook("active", "Moon Garden");
      await insertShelfEntry(childId, bookId, "readingNow");

      const expectedConfirmation = category === "finished";
      expect(await move(session, bookId, category)).toEqual({
        ok: true,
        data: {
          outcome: category === "readingNow" ? "unchanged" : "moved",
          category,
          awaitingConfirmation: expectedConfirmation,
        },
      });
      const entry = await entryOf(childId, bookId);
      if (category === "readingNow") {
        expect(entry).toMatchObject({
          category,
          movedAt: new Date("2026-11-01T12:00:00Z"),
        });
        expect(entry).not.toHaveProperty("writeVersion");
        expect(await versions(childId, parent.familyId)).toEqual({
          child: 0,
          consent: 0,
        });
      } else {
        expect(entry).toMatchObject({
          category,
          movedAt: AT,
          writeVersion: 1,
          ...(expectedConfirmation && { previousCategory: "readingNow" }),
        });
        if (!expectedConfirmation)
          expect(entry).not.toHaveProperty("previousCategory");
        expect(await versions(childId, parent.familyId)).toEqual({
          child: 1,
          consent: 1,
        });
      }
    },
  );

  it("same-category and cancel-style reads preserve the complete persisted state", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    await insertFinishConfirmation(childId, bookId);
    await insertRating(childId, bookId, "lovedIt");
    await entryOf(childId, bookId);
    await getDb()
      .collection("shelfEntries")
      .updateOne({ childId, bookId }, { $set: { writeVersion: 4 } });

    const before = await Promise.all([
      entryOf(childId, bookId),
      getDb().collection<{ _id: string }>("children").findOne({ _id: childId }),
      getDb().collection("consentRecords").findOne({}),
      getDb().collection("ratings").findOne({ childId, bookId }),
      getDb().collection("finishConfirmations").findOne({ childId, bookId }),
      getDb().collection("childNotices").find({}).toArray(),
    ]);
    expect(await getMovableBook(session, bookId)).toMatchObject({ ok: true });
    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: true,
      data: { outcome: "unchanged", awaitingConfirmation: false },
    });
    const after = await Promise.all([
      entryOf(childId, bookId),
      getDb().collection<{ _id: string }>("children").findOne({ _id: childId }),
      getDb().collection("consentRecords").findOne({}),
      getDb().collection("ratings").findOne({ childId, bookId }),
      getDb().collection("finishConfirmations").findOne({ childId, bookId }),
      getDb().collection("childNotices").find({}).toArray(),
    ]);
    expect(after).toEqual(before);
    expect(await versions(childId, parent.familyId)).toEqual({
      child: 0,
      consent: 0,
    });
  });

  it("remembers the source for an unconfirmed Finished prompt and preserves it on retry", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "maybeLater");

    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: true,
      data: { outcome: "moved", awaitingConfirmation: true },
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      previousCategory: "maybeLater",
      writeVersion: 1,
    });
    const childView = await getShelfForChild(childId);
    expect(
      childView.categories.find((group) => group.category === "finished")
        ?.entries,
    ).toMatchObject([
      { bookId, confirmed: false, actions: ["move", "remove"] },
    ]);
    const parentView = await getShelfForParent(parent.familyId, childId);
    expect(
      parentView?.categories.find((group) => group.category === "finished")
        ?.entries,
    ).toMatchObject([{ bookId, confirmed: false, rating: null }]);

    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: true,
      data: { outcome: "unchanged", awaitingConfirmation: true },
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      previousCategory: "maybeLater",
      writeVersion: 1,
    });
    expect(await versions(childId, parent.familyId)).toEqual({
      child: 1,
      consent: 1,
    });
  });

  it("re-prompts before retracting an unconfirmed Finished, then saves explicitly", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "wantToRead");
    await move(session, bookId, "finished");
    const before = await entryOf(childId, bookId);

    expect(
      await moveShelfBook(session, { bookId, category: "readingNow" }),
    ).toEqual({
      ok: true,
      data: {
        outcome: "retraction-required",
        category: "readingNow",
        awaitingConfirmation: true,
      },
    });
    expect(await entryOf(childId, bookId)).toEqual(before);
    expect(await versions(childId, parent.familyId)).toEqual({
      child: 1,
      consent: 1,
    });

    expect(
      await moveShelfBook(session, {
        bookId,
        category: "readingNow",
        retractConfirmed: true,
      }),
    ).toMatchObject({ ok: true, data: { outcome: "moved" } });
    const after = await entryOf(childId, bookId);
    expect(after).toMatchObject({ category: "readingNow", writeVersion: 2 });
    expect(after).not.toHaveProperty("previousCategory");
  });

  it("honors a parent confirmation arriving between prompt and retry", async () => {
    const { session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    expect(await move(session, bookId, "maybeLater")).toMatchObject({
      ok: true,
      data: { outcome: "retraction-required" },
    });
    await insertFinishConfirmation(childId, bookId);

    expect(await move(session, bookId, "maybeLater")).toMatchObject({
      ok: true,
      data: { outcome: "moved", awaitingConfirmation: false },
    });
    expect(
      await getDb().collection("finishConfirmations").countDocuments(),
    ).toBe(1);
  });

  it("keeps a confirmed finish and rating through moves away and back", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    await insertFinishConfirmation(childId, bookId);
    await insertRating(childId, bookId, "likedIt");

    expect(await move(session, bookId, "readingNow")).toMatchObject({
      ok: true,
      data: { outcome: "moved", awaitingConfirmation: false },
    });
    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: true,
      data: { outcome: "moved", awaitingConfirmation: false },
    });
    const entry = await entryOf(childId, bookId);
    expect(entry).toMatchObject({
      category: "finished",
      writeVersion: 2,
      movedAt: AT,
    });
    expect(entry).not.toHaveProperty("previousCategory");
    expect(
      await getDb().collection("ratings").findOne({ childId, bookId }),
    ).toMatchObject({
      value: "likedIt",
    });
    expect(
      await getDb().collection("finishConfirmations").countDocuments(),
    ).toBe(1);
    const view = await getShelfForParent(parent.familyId, childId);
    expect(
      view?.categories.find((group) => group.category === "finished")?.entries,
    ).toMatchObject([{ bookId, confirmed: true, rating: "likedIt" }]);
    const childView = await getShelfForChild(childId);
    expect(
      childView.categories.find((group) => group.category === "finished")
        ?.entries,
    ).toMatchObject([{ actions: ["move", "remove", "rate"] }]);
  });
});

describe("refusals and failure recovery", () => {
  it("refuses missing, foreign, inactive, missing-child and revoked-consent writes", async () => {
    const { parent, session, childId } = await consentedChild();
    const other = await consentedChild("Otter");
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");

    expect(await move(other.session, bookId, "finished")).toMatchObject({
      ok: false,
      error: { code: "NOT_ON_SHELF" },
    });
    expect(await move(session, "unknown", "finished")).toMatchObject({
      ok: false,
      error: { code: "BOOK_NOT_FOUND" },
    });
    await getDb()
      .collection<{ _id: string }>("books")
      .updateOne({ _id: bookId }, { $set: { status: "blocked" } });
    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: false,
      error: { code: "BOOK_NOT_FOUND" },
    });
    await getDb()
      .collection<{ _id: string }>("books")
      .updateOne({ _id: bookId }, { $set: { status: "active" } });
    await getDb()
      .collection("consentRecords")
      .updateOne({}, { $set: { revokedAt: AT } });
    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: false,
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    expect(await entryOf(childId, bookId)).not.toHaveProperty("writeVersion");
    expect(await versions(childId, parent.familyId)).toEqual({
      child: 0,
      consent: 0,
    });

    await getDb()
      .collection("consentRecords")
      .updateOne({}, { $unset: { revokedAt: 1 } });
    await getDb()
      .collection<{ _id: string }>("children")
      .deleteOne({ _id: childId });
    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
  });

  it("returns SAVE_FAILED atomically, then a retry increments one version", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");
    await getDb().command({
      collMod: "shelfEntries",
      validator: { $jsonSchema: { required: ["neverSet"] } },
    });

    expect(await move(session, bookId, "finished")).toEqual({
      ok: false,
      error: {
        code: "SAVE_FAILED",
        message: "That didn’t save. Tap the category again.",
        errorId: expect.any(String) as string,
      },
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "readingNow",
    });
    expect(await versions(childId, parent.familyId)).toEqual({
      child: 0,
      consent: 0,
    });

    await ensureShelfIndexes(getDb());
    expect(await move(session, bookId, "finished")).toMatchObject({ ok: true });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "finished",
      writeVersion: 1,
    });
  });

  it("an unknown commit result retries as unchanged without a second increment", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");
    vi.mocked(withTransaction).mockImplementationOnce(async (work) => {
      await realDb.withTransaction(work);
      const err = new MongoError("invented commit timeout");
      err.addErrorLabel("UnknownTransactionCommitResult");
      throw err;
    });

    expect(await move(session, bookId, "finished")).toEqual({
      ok: false,
      error: {
        code: "OUTCOME_UNKNOWN",
        message:
          "We couldn’t check that it saved. Look at the book on your shelf before trying again.",
        errorId: expect.any(String) as string,
      },
    });
    expect(await move(session, bookId, "finished")).toMatchObject({
      ok: true,
      data: { outcome: "unchanged" },
    });
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "finished",
      writeVersion: 1,
      previousCategory: "readingNow",
    });
    expect(await versions(childId, parent.familyId)).toEqual({
      child: 1,
      consent: 1,
    });
  });
});

describe("transaction races", () => {
  it("concurrent same-target submissions commit once and retry as unchanged", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "readingNow");

    const results = await Promise.all([
      move(session, bookId, "finished"),
      move(session, bookId, "finished"),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(2);
    expect(
      results.map((result) => result.ok && result.data.outcome).sort(),
    ).toEqual(["moved", "unchanged"]);
    expect(await entryOf(childId, bookId)).toMatchObject({
      category: "finished",
      writeVersion: 1,
      previousCategory: "readingNow",
    });
    expect(await versions(childId, parent.familyId)).toEqual({
      child: 1,
      consent: 1,
    });
  });

  it("a racing rating is never lost or partially committed; a later retry is refused", async () => {
    const { session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    await insertFinishConfirmation(childId, bookId);

    const [moveResult, ratingResult] = await Promise.all([
      move(session, bookId, "readingNow"),
      recordRating(session, { bookId, rating: "lovedIt" }),
    ]);
    expect(moveResult).toMatchObject({ ok: true, data: { outcome: "moved" } });
    const entry = await entryOf(childId, bookId);
    const rating = await getDb()
      .collection("ratings")
      .findOne({ childId, bookId });
    if (ratingResult.ok) {
      expect(rating).toMatchObject({ value: "lovedIt" });
      expect(entry).toMatchObject({ category: "readingNow", writeVersion: 2 });
    } else {
      expect(ratingResult).toMatchObject({
        ok: false,
        error: { code: "NOT_RATABLE" },
      });
      expect(rating).toBeNull();
      expect(entry).toMatchObject({ category: "readingNow", writeVersion: 1 });
    }

    expect(
      await recordRating(session, { bookId, rating: "okay" }),
    ).toMatchObject({
      ok: false,
      error: { code: "NOT_RATABLE" },
    });
    expect(await getDb().collection("ratings").countDocuments()).toBe(
      ratingResult.ok ? 1 : 0,
    );
  });

  it("concurrent parent removal serializes without a notice or retraction half-state", async () => {
    const { parent, session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");

    const [moveResult, removalResult] = await Promise.all([
      moveShelfBook(session, {
        bookId,
        category: "readingNow",
        retractConfirmed: true,
      }),
      removeBookForParent(
        {
          userId: parent.userId,
          familyId: parent.familyId,
          parentRole: "main",
        },
        { childId, bookId },
      ),
    ]);
    expect(removalResult).toMatchObject({ ok: true });
    if (!moveResult.ok) {
      expect(moveResult).toMatchObject({ error: { code: "NOT_ON_SHELF" } });
    }
    expect(await entryOf(childId, bookId)).toBeNull();
    expect(
      await getDb()
        .collection("childNotices")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
    expect(await getShelfForParent(parent.familyId, childId)).not.toBeNull();
  });

  it("a block racing an eligible retraction either wins cleanly or follows the move", async () => {
    const { session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    const block = () =>
      realDb.withTransaction(async (tx) => {
        await getDb()
          .collection<{ _id: string }>("books")
          .updateOne(
            { _id: bookId, status: "active" },
            { $set: { status: "blocked" } },
            { session: tx },
          );
        await getDb()
          .collection("shelfEntries")
          .deleteMany({ bookId }, { session: tx });
      });

    const [moveResult] = await Promise.all([
      moveShelfBook(session, {
        bookId,
        category: "readingNow",
        retractConfirmed: true,
      }),
      block(),
    ]);
    if (!moveResult.ok) {
      expect(moveResult).toMatchObject({ error: { code: "BOOK_NOT_FOUND" } });
    }
    expect(await entryOf(childId, bookId)).toBeNull();
    expect(
      await getDb()
        .collection<{ _id: string }>("books")
        .findOne({ _id: bookId }),
    ).toMatchObject({ status: "blocked" });
  });

  it("a block completed before the save gives BOOK_NOT_FOUND, not a retraction prompt", async () => {
    const { session, childId } = await consentedChild();
    const bookId = await insertBook("active", "Moon Garden");
    await insertShelfEntry(childId, bookId, "finished");
    await getDb()
      .collection<{ _id: string }>("books")
      .updateOne({ _id: bookId }, { $set: { status: "blocked" } });
    await getDb().collection("shelfEntries").deleteOne({ childId, bookId });

    expect(
      await moveShelfBook(session, {
        bookId,
        category: "readingNow",
        retractConfirmed: true,
      }),
    ).toMatchObject({ ok: false, error: { code: "BOOK_NOT_FOUND" } });
  });

  it("child deletion and consent revocation never leave a later move on another version", async () => {
    const first = await consentedChild();
    const deletedBook = await insertBook("active", "Moon Garden");
    await insertShelfEntry(first.childId, deletedBook, "readingNow");
    await getDb()
      .collection<{ _id: string }>("children")
      .deleteOne({ _id: first.childId });
    expect(await move(first.session, deletedBook, "finished")).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });

    const second = await consentedChild("Otter");
    const revokedBook = await insertBook("active", "Moon Garden 2");
    await insertShelfEntry(second.childId, revokedBook, "readingNow");
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(second.parent.familyId) },
        { $set: { revokedAt: AT } },
      );
    expect(await move(second.session, revokedBook, "finished")).toMatchObject({
      ok: false,
      error: { code: "CONSENT_NOT_CONFIRMED" },
    });
    expect(await entryOf(second.childId, revokedBook)).not.toHaveProperty(
      "writeVersion",
    );
    expect(await versions(second.childId, second.parent.familyId)).toEqual({
      child: 0,
      consent: 0,
    });

    const third = await consentedChild("Puffin");
    const movedBook = await insertBook("active", "Moon Garden 3");
    await insertShelfEntry(third.childId, movedBook, "readingNow");
    expect(await move(third.session, movedBook, "finished")).toMatchObject({
      ok: true,
    });
    await realDb.withTransaction(async (tx) => {
      await deleteChildRecords(tx, third.childId);
      await getDb()
        .collection<{ _id: string }>("children")
        .deleteOne({ _id: third.childId }, { session: tx });
    });
    expect(await entryOf(third.childId, movedBook)).toBeNull();
    expect(
      await getDb()
        .collection<{ _id: string }>("children")
        .findOne({ _id: third.childId }),
    ).toBeNull();
  });
});
