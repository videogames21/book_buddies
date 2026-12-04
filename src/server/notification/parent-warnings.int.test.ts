import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../../tests/integration/db";
import { getDb } from "@/server/lib/db";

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
