import type { ChildDataSnapshot } from "@/shared/accounts-family/child-data";
import { Collection, ObjectId } from "mongodb";
import { beforeEach, expect, it, vi } from "vitest";
import { insertChild } from "../../../../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../../../../tests/fixtures/family";
import { insertBook } from "../../../../../../tests/fixtures/catalog";
import {
  FIXTURE_CREATED_AT,
  FIXTURE_DEADLINE,
  insertBatch,
} from "../../../../../../tests/fixtures/batches";
import { insertReaction } from "../../../../../../tests/fixtures/reactions";
import { insertRating } from "../../../../../../tests/fixtures/shelf";
import { resetDatabase } from "../../../../../../tests/integration/db";
import { insertParentNote } from "@/server/accounts-family/parent-notes";
import { insertChildIdentity } from "@/server/child-identity/child-identity";
import { hashPassword } from "@/server/identity-access/passwords";
import { requireParent } from "@/server/identity-access/sessions";
import { fail, ok } from "@/server/lib/action-result";
import { getDb, withTransaction } from "@/server/lib/db";
import { exportChildData, reviewChildData } from "./actions";

vi.mock("@/server/identity-access/sessions", () => ({
  requireParent: vi.fn(),
}));

const password = "invented parent password";
beforeEach(async () => {
  vi.clearAllMocks();
  await resetDatabase();
});

async function fixture() {
  const parent = await insertConsentedMainParent();
  const childId = await insertChild(parent.familyId, {
    nickname: "Reader one",
  });
  const hash = await hashPassword(password);
  await getDb()
    .collection("users")
    .updateOne(
      { _id: new ObjectId(parent.userId) },
      { $set: { passwordHash: hash } },
    );
  vi.mocked(requireParent).mockResolvedValue(
    ok({ ...parent, parentRole: "main" }),
  );
  await withTransaction((tx) =>
    insertChildIdentity(tx, { childId, age: 8, grade: "3" }),
  );
  return { parent, childId, hash };
}

it("requires the current parent's password and excludes other families before checking it", async () => {
  const { childId } = await fixture();
  const foreign = await insertConsentedMainParent();
  const foreignChild = await insertChild(foreign.familyId);
  await expect(
    reviewChildData({ childId: foreignChild, password: "incorrect" }),
  ).resolves.toMatchObject({ error: { code: "CHILD_NOT_FOUND" } });
  await expect(
    reviewChildData({ childId: foreignChild, password }),
  ).resolves.toMatchObject({ error: { code: "CHILD_NOT_FOUND" } });
  await expect(
    reviewChildData({ childId, password: "incorrect" }),
  ).resolves.toMatchObject({ error: { code: "PASSWORD_INCORRECT" } });
  await expect(getDb().collection("auditLog").countDocuments()).resolves.toBe(
    0,
  );
  vi.mocked(requireParent).mockResolvedValue(
    fail("NOT_A_PARENT", "Not a parent."),
  );
  await expect(exportChildData({})).resolves.toMatchObject({
    error: { code: "NOT_A_PARENT" },
  });
});

it("reviews and exports only projected data with committed audits, even after consent is revoked", async () => {
  const { parent, childId, hash } = await fixture();
  const sibling = await insertChild(parent.familyId, {
    nickname: "Sibling sentinel",
  });
  const book = await insertBook("blocked", "The Otter Who Waited");
  const siblingBook = await insertBook("active", "A Sibling's Private Pick");
  await insertRating(childId, book, "likedIt");
  const batchId = await insertBatch({ childId, bookIds: [book] });
  const reactedAt = new Date("2026-11-26T12:00:00Z");
  const reactionId = await insertReaction({
    childId,
    bookId: book,
    reaction: "notForMe",
    declineReason: "tooHard",
    batchIds: [batchId],
    reactedAt,
  });
  await insertBatch({ childId: sibling, bookIds: [siblingBook] });
  await insertReaction({
    childId: sibling,
    bookId: siblingBook,
    reaction: "yes",
  });
  await withTransaction((tx) =>
    insertParentNote(tx, sibling, "Sibling secret", "none"),
  );
  const db = getDb();
  await db
    .collection("consentRecords")
    .updateOne(
      { familyId: new ObjectId(parent.familyId) },
      { $set: { revokedAt: new Date() } },
    );
  await db.collection("users").insertOne({
    role: "child",
    childId,
    username: "invented-reader",
    passwordHash: "child-secret-hash",
  });

  const review = await reviewChildData({ childId, password });
  const exported = await exportChildData({ childId, password });
  if (!review.ok || !exported.ok)
    throw new Error("Expected review and export to succeed");
  const snapshot = JSON.parse(exported.data) as ChildDataSnapshot;
  const recommendations = snapshot.categories.find(
    ({ key }) => key === "recommendations",
  );
  expect(snapshot.categories).toHaveLength(12);
  expect(snapshot.bookTitles).toEqual({ [book]: "The Otter Who Waited" });
  expect(recommendations?.purpose).toBe(
    "Keeps track of recommended books and your child's responses. BookBuddies learns from reactions and any reasons for declining books to improve future recommendations, and lets you review those responses here.",
  );
  expect(recommendations?.records).toEqual([
    {
      bookIds: [book],
      source: "rules",
      status: "pending",
      createdAt: FIXTURE_CREATED_AT.toISOString(),
      handoffDeadline: FIXTURE_DEADLINE.toISOString(),
    },
    {
      bookId: book,
      reaction: "notForMe",
      declineReason: "tooHard",
      reactedAt: reactedAt.toISOString(),
    },
  ]);
  expect(snapshot.categories).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: "ratings",
        records: [expect.objectContaining({ bookId: book, value: "likedIt" })],
      }),
      expect.objectContaining({
        key: "consent",
        records: [
          expect.objectContaining({ revokedAt: expect.any(String) as unknown }),
        ],
      }),
    ]),
  );
  const reviewed = JSON.parse(review.data) as ChildDataSnapshot;
  expect(reviewed.categories).toEqual(snapshot.categories);
  expect(reviewed.bookTitles).toEqual(snapshot.bookTitles);
  for (const excluded of [
    hash,
    password,
    "child-secret-hash",
    "Sibling sentinel",
    "Sibling secret",
    "A Sibling's Private Pick",
    batchId,
    reactionId,
    "confirmationTokenHash",
  ]) {
    expect(exported.data).not.toContain(excluded);
  }
  const auditBase = {
    actorId: new ObjectId(parent.userId),
    actorRole: "parent",
    childId,
    recordId: childId,
  };
  await expect(
    db
      .collection("auditLog")
      .find(
        { event: { $in: ["child-data-viewed", "child-data-exported"] } },
        { projection: { _id: 0, occurredAt: 0 }, sort: { event: 1 } },
      )
      .toArray(),
  ).resolves.toEqual([
    { ...auditBase, event: "child-data-exported" },
    { ...auditBase, event: "child-data-viewed" },
    { ...auditBase, event: "child-data-viewed" },
  ]);
});

it("lets a linked parent view a flagged note but returns no file or export audit", async () => {
  const { childId } = await fixture();
  await withTransaction((tx) =>
    insertParentNote(tx, childId, "<b>Invented note</b>", "flagged"),
  );
  const review = await reviewChildData({ childId, password });
  if (!review.ok) throw new Error("Expected review to succeed");
  expect(review.data).toContain("<b>Invented note</b>");
  await expect(exportChildData({ childId, password })).resolves.toMatchObject({
    error: { code: "EXPORT_UNAVAILABLE" },
  });
  await expect(
    getDb()
      .collection("auditLog")
      .countDocuments({ event: "child-data-exported" }),
  ).resolves.toBe(0);
});

it.each([
  ["review", "child-data-viewed", "LOAD_FAILED"],
  ["export", "child-data-exported", "EXPORT_FAILED"],
] as const)(
  "returns no %s data when its audit fails and allows a clean retry",
  async (intent, event, code) => {
    const { childId } = await fixture();
    const privateNote = "Private book preference";
    await withTransaction((tx) =>
      insertParentNote(tx, childId, privateNote, "none"),
    );
    const request = intent === "review" ? reviewChildData : exportChildData;
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with apply(this)
    const original = Collection.prototype.insertOne;
    let attempts = 0;
    const insert = vi
      .spyOn(Collection.prototype, "insertOne")
      .mockImplementation(function (
        this: Collection,
        ...args: Parameters<Collection["insertOne"]>
      ) {
        if (this.collectionName === "auditLog") {
          attempts += 1;
          if (args[0].event === event)
            return Promise.reject(
              new Error(`Fixture write failure: ${privateNote}`),
            );
        }
        return original.apply(this, args);
      });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const result = await request({ childId, password });
      expect(result).toMatchObject({
        ok: false,
        error: { code, errorId: expect.any(String) as unknown },
      });
      expect(result).not.toHaveProperty("data");
      expect(attempts).toBe(intent === "review" ? 1 : 2);
      expect(log).toHaveBeenCalledOnce();
      expect(JSON.stringify([result, log.mock.calls])).not.toContain(
        privateNote,
      );
    } finally {
      insert.mockRestore();
      log.mockRestore();
    }
    const audit = getDb().collection("auditLog");
    expect(await audit.countDocuments({ childId })).toBe(0);
    const retry = await request({ childId, password });
    if (!retry.ok) throw new Error("Expected a successful retry");
    expect(JSON.parse(retry.data)).toMatchObject({ childId });
    expect(
      await audit.countDocuments({ childId, event: "child-data-viewed" }),
    ).toBe(1);
    expect(
      await audit.countDocuments({ childId, event: "child-data-exported" }),
    ).toBe(intent === "export" ? 1 : 0);
  },
);

it("requires a current session and family relationship again before export", async () => {
  const { parent, childId } = await fixture();
  await expect(reviewChildData({ childId, password })).resolves.toMatchObject({
    ok: true,
  });
  vi.mocked(requireParent).mockResolvedValue(
    fail("NOT_SIGNED_IN", "Please sign in."),
  );
  await expect(exportChildData({ childId, password })).resolves.toMatchObject({
    error: { code: "NOT_SIGNED_IN" },
  });
  vi.mocked(requireParent).mockResolvedValue(
    ok({ ...parent, parentRole: "main" }),
  );
  const otherFamily = await insertConsentedMainParent();
  await getDb()
    .collection<{ _id: string; familyId: ObjectId }>("children")
    .updateOne(
      { _id: childId },
      { $set: { familyId: new ObjectId(otherFamily.familyId) } },
    );
  await expect(exportChildData({ childId, password })).resolves.toMatchObject({
    error: { code: "CHILD_NOT_FOUND" },
  });
  const audits = await getDb()
    .collection("auditLog")
    .find({ childId })
    .toArray();
  expect(audits.map(({ event }) => event as unknown)).toEqual([
    "child-data-viewed",
  ]);
});
