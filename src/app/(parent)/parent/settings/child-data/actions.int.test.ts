import type { ChildDataSnapshot } from "@/shared/accounts-family/child-data";
import { ObjectId } from "mongodb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
import * as childAccounts from "@/server/accounts-family/child-accounts";
import { deleteChild } from "@/server/accounts-family/child-deletion";
import * as audit from "@/server/audit/audit-log";
import { insertParentNote } from "@/server/accounts-family/parent-notes";
import { insertChildIdentity } from "@/server/child-identity/child-identity";
import { hashPassword } from "@/server/identity-access/passwords";
import {
  findCurrentParentSessionId,
  requireParent,
} from "@/server/identity-access/sessions";
import { fail, ok } from "@/server/lib/action-result";
import { setClock, resetClock } from "@/server/lib/clock";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  endChildDataReview,
  exportChildData,
  reviewChildData,
} from "./actions";

vi.mock("@/server/identity-access/sessions", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/server/identity-access/sessions")
  >()),
  findCurrentParentSessionId: vi.fn(),
  requireParent: vi.fn(),
}));

const cookieValue = vi.hoisted(() => vi.fn<() => string | undefined>());
vi.mock("next/headers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/headers")>()),
  cookies: () => Promise.resolve({ get: () => ({ value: cookieValue() }) }),
}));

const password = "invented parent password";
beforeEach(async () => {
  vi.clearAllMocks();
  await resetDatabase();
});
afterEach(() => {
  resetClock();
  vi.restoreAllMocks();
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
  const session = await getDb()
    .collection("sessions")
    .insertOne({
      userId: new ObjectId(parent.userId),
      expires: new Date(Date.now() + 60_000),
    });
  vi.mocked(findCurrentParentSessionId).mockResolvedValue(session.insertedId);
  return { parent, childId, hash, sessionId: session.insertedId };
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
  if (!review.ok) throw new Error("Expected review to succeed");
  const exported = await exportChildData({
    childId,
    token: review.data.confirmation.token,
  });
  if (!exported.ok) throw new Error("Expected export to succeed");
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
  const reviewed = JSON.parse(review.data.json) as ChildDataSnapshot;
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

it("reviews a flagged finish note with bookId and supersededAt but returns no file", async () => {
  const { childId } = await fixture();
  const bookId = await insertBook("active", "The Reviewed Finish");
  const supersededAt = new Date("2026-11-30T10:11:12.000Z");
  await withTransaction(async (tx) => {
    const noteId = await insertParentNote(
      tx,
      childId,
      "<b>Invented note</b>",
      "flagged",
      bookId,
    );
    await getDb()
      .collection("parentNotes")
      .updateOne({ _id: noteId }, { $set: { supersededAt } }, { session: tx });
  });
  const review = await reviewChildData({ childId, password });
  if (!review.ok) throw new Error("Expected review to succeed");
  const reviewed = JSON.parse(review.data.json) as ChildDataSnapshot;
  expect(
    reviewed.categories.find(({ key }) => key === "notes")?.records,
  ).toEqual([
    expect.objectContaining({
      text: "<b>Invented note</b>",
      flag: "flagged",
      bookId,
      supersededAt: supersededAt.toISOString(),
    }),
  ]);
  expect(reviewed.bookTitles).toEqual({ [bookId]: "The Reviewed Finish" });
  await expect(
    exportChildData({ childId, token: review.data.confirmation.token }),
  ).resolves.toMatchObject({
    error: { code: "EXPORT_UNAVAILABLE" },
  });
  await expect(
    getDb()
      .collection("childDataExportConfirmations")
      .countDocuments({ childId }),
  ).resolves.toBe(1);
  await expect(
    getDb()
      .collection("auditLog")
      .countDocuments({ event: "child-data-exported" }),
  ).resolves.toBe(0);
});

it("scopes a confirmation to its live session and consumes it exactly once", async () => {
  const { childId, sessionId, parent } = await fixture();
  const review = await reviewChildData({ childId, password });
  if (!review.ok) throw new Error("Expected review to succeed");
  const { token } = review.data.confirmation;
  const db = getDb();
  const stored = await db
    .collection("childDataExportConfirmations")
    .findOne({ childId });
  expect(stored).toMatchObject({
    childId,
    sessionId,
    parentId: parent.userId,
    familyId: parent.familyId,
  });
  expect(JSON.stringify(stored)).not.toContain(token);
  const other = await db.collection("sessions").insertOne({
    userId: new ObjectId(parent.userId),
    expires: new Date(Date.now() + 60_000),
  });
  vi.mocked(findCurrentParentSessionId).mockResolvedValue(other.insertedId);
  await expect(exportChildData({ childId, token })).resolves.toMatchObject({
    error: { code: "REVIEW_REQUIRED" },
  });
  vi.mocked(findCurrentParentSessionId).mockResolvedValue(sessionId);
  const siblingId = await insertChild(parent.familyId);
  await expect(
    exportChildData({ childId: siblingId, token }),
  ).resolves.toMatchObject({
    error: { code: "REVIEW_REQUIRED" },
  });
  const children = db.collection<{ _id: string; writeVersion?: number }>(
    "children",
  );
  const before = await children.findOne({ _id: childId });
  const outcomes = await Promise.all([
    exportChildData({ childId, token }),
    exportChildData({ childId, token }),
  ]);
  expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
  expect(outcomes.find((outcome) => !outcome.ok)).toMatchObject({
    error: { code: "REVIEW_REQUIRED" },
  });
  await expect(
    db.collection("sessions").findOne({ _id: sessionId }),
  ).resolves.toMatchObject({ childDataExportWriteVersion: 1 });
  await expect(children.findOne({ _id: childId })).resolves.toMatchObject({
    writeVersion: (before?.writeVersion ?? 0) + 1,
  });
});

it("refuses expired and explicitly revoked confirmations even while the child still exists", async () => {
  const { childId } = await fixture();
  const first = await reviewChildData({ childId, password });
  if (!first.ok) throw new Error("Expected review to succeed");
  await getDb()
    .collection("childDataExportConfirmations")
    .updateOne(
      { childId },
      { $set: { expiresAt: new Date(Date.now() - 1_000) } },
    );
  await expect(
    exportChildData({ childId, token: first.data.confirmation.token }),
  ).resolves.toMatchObject({ error: { code: "REVIEW_REQUIRED" } });
  const second = await reviewChildData({ childId, password });
  if (!second.ok) throw new Error("Expected review to succeed");
  const input = { childId, token: second.data.confirmation.token };
  await expect(endChildDataReview(input)).resolves.toEqual(ok(null));
  await expect(endChildDataReview(input)).resolves.toEqual(ok(null));
  await expect(exportChildData(input)).resolves.toMatchObject({
    error: { code: "REVIEW_REQUIRED" },
  });
});

it("keeps a confirmation when an export audit fails, then allows retry", async () => {
  const { childId } = await fixture();
  const review = await reviewChildData({ childId, password });
  if (!review.ok) throw new Error("Expected review to succeed");
  const input = { childId, token: review.data.confirmation.token };
  vi.spyOn(audit, "appendAudit").mockRejectedValueOnce(
    new Error("Test write failure"),
  );
  await expect(exportChildData(input)).resolves.toMatchObject({
    error: { code: "EXPORT_FAILED" },
  });
  await expect(
    getDb()
      .collection("auditLog")
      .countDocuments({ event: "child-data-exported" }),
  ).resolves.toBe(0);
  await expect(exportChildData(input)).resolves.toMatchObject({ ok: true });
});

it("refuses a session that expires between session lookup and the export transaction", async () => {
  const { childId, sessionId } = await fixture();
  const review = await reviewChildData({ childId, password });
  if (!review.ok) throw new Error("Expected review to succeed");
  const expiredAt = new Date();
  vi.mocked(findCurrentParentSessionId).mockImplementationOnce(async () => {
    await getDb()
      .collection("sessions")
      .updateOne({ _id: sessionId }, { $set: { expires: expiredAt } });
    setClock(() => expiredAt);
    return sessionId;
  });
  await expect(
    exportChildData({ childId, token: review.data.confirmation.token }),
  ).resolves.toMatchObject({
    error: { code: "REVIEW_REQUIRED" },
  });
  await expect(
    getDb()
      .collection("childDataExportConfirmations")
      .countDocuments({ childId }),
  ).resolves.toBe(1);
});

it("looks up the live parent session from the cookie and rejects it at expiry", async () => {
  const { parent, sessionId } = await fixture();
  const real = await vi.importActual<
    typeof import("@/server/identity-access/sessions")
  >("@/server/identity-access/sessions");
  const sessionToken = "invented-session-cookie";
  const current = new Date();
  const expires = new Date(current.getTime() + 60_000);
  await getDb()
    .collection("sessions")
    .updateOne({ _id: sessionId }, { $set: { sessionToken, expires } });
  cookieValue.mockReturnValue(sessionToken);
  const scope = { ...parent, parentRole: "main" as const };
  setClock(() => current);
  await expect(real.findCurrentParentSessionId(scope)).resolves.toEqual(
    sessionId,
  );
  setClock(() => expires);
  await expect(real.findCurrentParentSessionId(scope)).resolves.toBeNull();
});

it("issues a thirty-minute confirmation and refuses it at its deadline", async () => {
  const { childId, sessionId } = await fixture();
  const issuedAt = new Date();
  const deadline = new Date(issuedAt.getTime() + 30 * 60_000);
  setClock(() => issuedAt);
  await getDb()
    .collection("sessions")
    .updateOne(
      { _id: sessionId },
      { $set: { expires: new Date(deadline.getTime() + 60_000) } },
    );
  const review = await reviewChildData({ childId, password });
  if (!review.ok) throw new Error("Expected review to succeed");
  expect(review.data.confirmation.expiresAt).toBe(deadline.toISOString());
  await expect(
    getDb().collection("childDataExportConfirmations").findOne({ childId }),
  ).resolves.toMatchObject({ expiresAt: deadline });
  setClock(() => deadline);
  await expect(
    exportChildData({ childId, token: review.data.confirmation.token }),
  ).resolves.toMatchObject({
    error: { code: "REVIEW_REQUIRED" },
  });
});

it("refuses an export when deletion wins after the first snapshot read", async () => {
  const { childId, parent } = await fixture();
  const review = await reviewChildData({ childId, password });
  if (!review.ok) throw new Error("Expected review to succeed");
  const sawChild = Promise.withResolvers<undefined>();
  const resumeExport = Promise.withResolvers<undefined>();
  const read = childAccounts.readChildAccountForParent;
  vi.spyOn(childAccounts, "readChildAccountForParent").mockImplementationOnce(
    async (...args) => {
      const child = await read(...args);
      sawChild.resolve(undefined);
      await resumeExport.promise;
      return child;
    },
  );
  const exportResult = exportChildData({
    childId,
    token: review.data.confirmation.token,
  });
  try {
    await Promise.race([
      sawChild.promise,
      exportResult.then(() => {
        throw new Error("Export finished before deletion");
      }),
    ]);
    await expect(
      deleteChild({ ...parent, parentRole: "main" }, childId),
    ).resolves.toEqual(ok(null));
  } finally {
    resumeExport.resolve(undefined);
  }
  await expect(exportResult).resolves.toMatchObject({
    error: { code: "CHILD_NOT_FOUND" },
  });
  await expect(
    getDb()
      .collection("auditLog")
      .countDocuments({ event: "child-data-exported" }),
  ).resolves.toBe(0);
});
