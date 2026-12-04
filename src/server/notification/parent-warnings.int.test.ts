import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../../tests/integration/db";
import { getDb, withTransaction } from "@/server/lib/db";
import {
  createParentNoticeInTx,
  createParentWarningInTx,
  deleteChildRecords,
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
        createdAt: expect.any(Date),
      },
      {
        recipientId: new ObjectId(recipient),
        kind: "account-reinstated",
        reason: "other",
        subjectParentId: new ObjectId(subject),
        othersStaySuspended: true,
        createdAt: expect.any(Date),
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
