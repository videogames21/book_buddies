import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../../tests/integration/db";
import { resetClock, setClock } from "@/server/lib/clock";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  createParentNoticeInTx,
  createParentWarningInTx,
  deleteChildRecords,
  listParentNotices,
} from "./parent-warnings";

// The parentWarnings validator after it gained `kind` (design/adm.md, Reinstate-account data).

beforeEach(resetDatabase);

const insert = (doc: object) =>
  getDb()
    .collection("parentWarnings")
    .insertOne({ recipientId: new ObjectId(), createdAt: new Date(), ...doc });

describe("parentWarnings validator", () => {
  it("accepts a stored warning with no kind and one marked false-report-warning", async () => {
    await expect(insert({})).resolves.toBeDefined();
    await expect(
      insert({ kind: "false-report-warning" }),
    ).resolves.toBeDefined();
  });

  it("accepts a reinstatement notice about a child or about a parent, with a reason", async () => {
    await expect(
      insert({ kind: "account-reinstated", childId: "c", reason: "other" }),
    ).resolves.toBeDefined();
    await expect(
      insert({
        kind: "account-reinstated",
        subjectParentId: new ObjectId(),
        reason: "resolved-with-parent",
        othersStaySuspended: true,
      }),
    ).resolves.toBeDefined();
  });

  it("refuses a reinstatement notice without a reason, about no account or about both, and a warning carrying notice fields", async () => {
    await expect(
      insert({ kind: "account-reinstated", childId: "c" }),
    ).rejects.toThrow();
    await expect(
      insert({ kind: "account-reinstated", reason: "other" }),
    ).rejects.toThrow();
    await expect(
      insert({
        kind: "account-reinstated",
        reason: "other",
        childId: "c",
        subjectParentId: new ObjectId(),
      }),
    ).rejects.toThrow();
    await expect(insert({ childId: "c" })).rejects.toThrow();
    await expect(
      insert({ kind: "account-reinstated", childId: "c", reason: "x" }),
    ).rejects.toThrow();
  });
});

describe("notice writes", () => {
  const AT = new Date("2026-12-01T16:00:00Z");
  beforeEach(() => {
    setClock(() => AT);
  });
  afterEach(resetClock);

  it("saves a false-report warning with its kind", async () => {
    const recipientId = new ObjectId();
    await withTransaction((tx) => createParentWarningInTx(tx, recipientId));
    const saved = await getDb()
      .collection("parentWarnings")
      .findOne({ recipientId });
    expect(saved?.kind).toBe("false-report-warning");
  });

  it("saves a reinstatement notice about a child or a parent, with the reason and nothing else", async () => {
    const recipient = new ObjectId().toHexString();
    const subject = new ObjectId().toHexString();
    await withTransaction(async (tx) => {
      await createParentNoticeInTx(tx, recipient, {
        kind: "account-reinstated",
        childId: "invented-child",
        reason: "suspension-in-error",
      });
      await createParentNoticeInTx(tx, recipient, {
        kind: "account-reinstated",
        subjectParentId: subject,
        reason: "other",
        othersStaySuspended: true,
      });
    });
    const saved = await getDb()
      .collection("parentWarnings")
      .find(
        { recipientId: new ObjectId(recipient) },
        { projection: { _id: 0 } },
      )
      .sort({ childId: -1 })
      .toArray();
    expect(saved).toEqual([
      {
        recipientId: new ObjectId(recipient),
        kind: "account-reinstated",
        reason: "suspension-in-error",
        childId: "invented-child",
        createdAt: AT,
      },
      {
        recipientId: new ObjectId(recipient),
        kind: "account-reinstated",
        reason: "other",
        subjectParentId: new ObjectId(subject),
        othersStaySuspended: true,
        createdAt: AT,
      },
    ]);
  });

  it("deleteChildRecords removes only the notices carrying that child's ID", async () => {
    const recipient = new ObjectId().toHexString();
    await withTransaction(async (tx) => {
      for (const childId of ["gone", "stays"]) {
        await createParentNoticeInTx(tx, recipient, {
          kind: "account-reinstated",
          childId,
          reason: "other",
        });
      }
      await createParentWarningInTx(tx, new ObjectId(recipient));
    });
    await withTransaction((tx) => deleteChildRecords(tx, "gone"));
    const left = await getDb()
      .collection("parentWarnings")
      .find({}, { projection: { _id: 0, childId: 1, kind: 1 } })
      .toArray();
    expect(left).toHaveLength(2);
    expect(left.some((row) => row.childId === "gone")).toBe(false);
  });
});

describe("listParentNotices", () => {
  it("returns only the parent's own notices, newest first, with kind, reason and subject, and a stored warning without kind as it was", async () => {
    const me = new ObjectId().toHexString();
    const other = new ObjectId().toHexString();
    const parent = {
      userId: me,
      familyId: new ObjectId().toHexString(),
      parentRole: "main" as const,
    };
    await getDb()
      .collection("parentWarnings")
      .insertOne({
        recipientId: new ObjectId(me),
        createdAt: new Date("2026-11-01T00:00:00Z"),
      });
    setClock(() => new Date("2026-12-01T00:00:00Z"));
    await withTransaction(async (tx) => {
      await createParentNoticeInTx(tx, me, {
        kind: "account-reinstated",
        childId: "invented-child",
        reason: "other",
      });
      await createParentNoticeInTx(tx, other, {
        kind: "account-reinstated",
        childId: "invented-child",
        reason: "other",
      });
    });
    resetClock();

    const rows = await listParentNotices(parent);
    expect(rows.map((row) => row.kind)).toEqual([
      "account-reinstated",
      undefined,
    ]);
    expect(rows[0]).toMatchObject({
      childId: "invented-child",
      reason: "other",
    });
    expect(rows).toHaveLength(2);
  });

  it("lists every kind newest first: a reinstatement notice, a false-report warning, and an old warning without a kind", async () => {
    const recipient = new ObjectId();
    const parent = {
      userId: recipient.toHexString(),
      familyId: new ObjectId().toHexString(),
      parentRole: "main" as const,
    };
    const legacy = await insert({
      recipientId: recipient,
      createdAt: new Date("2026-11-01T00:00:00Z"),
    });
    const warning = await insert({
      recipientId: recipient,
      kind: "false-report-warning",
      createdAt: new Date("2026-11-02T00:00:00Z"),
    });
    const reinstated = await insert({
      recipientId: recipient,
      kind: "account-reinstated",
      reason: "other",
      childId: "invented-child",
      createdAt: new Date("2026-11-03T00:00:00Z"),
    });
    const listed = await listParentNotices(parent);
    expect(listed.map((row) => row._id)).toEqual([
      reinstated.insertedId,
      warning.insertedId,
      legacy.insertedId,
    ]);
  });
});
