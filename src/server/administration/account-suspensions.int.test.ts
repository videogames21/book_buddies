import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it } from "vitest";
import { insertChild } from "../../../tests/fixtures/children";
import {
  insertOwnSuspension,
  insertWithMainParentSuspension,
  SUSPENDED_AT,
  SUSPENDING_ADMIN,
} from "../../../tests/fixtures/suspensions";
import { insertParent } from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import { getDb } from "@/server/lib/db";

// UC-ADM-reinstate-account, design/adm.md: Reinstate-account acceptance cases.

beforeEach(resetDatabase);

async function family() {
  const main = await insertParent({ parentRole: "main" });
  const childId = await insertChild(main.familyId);
  return { main, childId };
}

function validRecord() {
  return {
    accountKind: "child",
    accountId: "a-child",
    familyId: new ObjectId(),
    scope: "own",
    state: "open",
    source: "suspend-account",
    suspensionReason: "conduct",
    suspendedAt: SUSPENDED_AT,
    suspendedBy: SUSPENDING_ADMIN,
  };
}

const closedFields = {
  state: "closed",
  reinstatedAt: new Date(),
  reinstatedBy: SUSPENDING_ADMIN,
  reinstatementReason: "other",
};

describe("accountSuspensions validator", () => {
  const insert = (doc: object) =>
    getDb().collection("accountSuspensions").insertOne(doc);

  it("accepts an open own record and a closed one with the reinstatement fields", async () => {
    await expect(insert(validRecord())).resolves.toBeDefined();
    await expect(
      insert({ ...validRecord(), accountId: "another", ...closedFields }),
    ).resolves.toBeDefined();
  });

  it("refuses a closed record without the reinstatement fields, and an open one with them", async () => {
    await expect(
      insert({ ...validRecord(), state: "closed" }),
    ).rejects.toThrow();
    await expect(
      insert({ ...validRecord(), ...closedFields, state: "open" }),
    ).rejects.toThrow();
  });

  it("refuses a record without its source or reason", async () => {
    const without = (field: string) =>
      Object.fromEntries(
        Object.entries(validRecord()).filter(([key]) => key !== field),
      );
    await expect(insert(without("source"))).rejects.toThrow();
    await expect(insert(without("suspensionReason"))).rejects.toThrow();
    await expect(
      insert({ ...validRecord(), suspensionReason: "" }),
    ).rejects.toThrow();
  });

  it("requires parentRole exactly on a parent record", async () => {
    await expect(
      insert({ ...validRecord(), accountKind: "parent" }),
    ).rejects.toThrow();
    await expect(
      insert({ ...validRecord(), parentRole: "main" }),
    ).rejects.toThrow();
    await expect(
      insert({ ...validRecord(), accountKind: "parent", parentRole: "sub" }),
    ).resolves.toBeDefined();
  });

  it("requires mainParentSuspensionId exactly on a with-main-parent record, which may carry the copied reason", async () => {
    await expect(
      insert({ ...validRecord(), scope: "with-main-parent" }),
    ).rejects.toThrow();
    await expect(
      insert({ ...validRecord(), mainParentSuspensionId: new ObjectId() }),
    ).rejects.toThrow();
    await expect(
      insert({
        ...validRecord(),
        scope: "with-main-parent",
        mainParentSuspensionId: new ObjectId(),
        source: "suspend-parent-account",
      }),
    ).resolves.toBeDefined();
  });

  it("refuses a reinstatement reason off the list", async () => {
    await expect(
      insert({ ...validRecord(), ...closedFields, reinstatementReason: "x" }),
    ).rejects.toThrow();
  });
});

describe("one open record per scope", () => {
  it("refuses a second open own record for one account", async () => {
    const { main, childId } = await family();
    const child = { kind: "child" as const, childId, familyId: main.familyId };
    await insertOwnSuspension(child);
    await expect(insertOwnSuspension(child)).rejects.toMatchObject({
      code: 11000,
    });
  });

  it("accepts an open own and an open with-main-parent record together, and a closed record beside an open one", async () => {
    const { main, childId } = await family();
    const child = { kind: "child" as const, childId, familyId: main.familyId };
    const mainRecord = await insertOwnSuspension({
      kind: "parent",
      userId: main.userId,
      familyId: main.familyId,
      parentRole: "main",
    });
    const own = await insertOwnSuspension(child);
    await insertWithMainParentSuspension(child, mainRecord);
    await getDb()
      .collection("accountSuspensions")
      .updateOne(
        { _id: own },
        {
          $set: {
            state: "closed",
            reinstatedAt: new Date(),
            reinstatedBy: SUSPENDING_ADMIN,
            reinstatementReason: "other",
          },
        },
      );
    await expect(insertOwnSuspension(child)).resolves.toBeInstanceOf(ObjectId);
  });
});

describe("auditLog validator, account.reinstated", () => {
  const entry = {
    actorId: new ObjectId(),
    actorRole: "admin",
    event: "account.reinstated",
    recordId: new ObjectId(),
    occurredAt: new Date(),
  };

  it("accepts the IDs-only entry and refuses one carrying a reason", async () => {
    await expect(
      getDb().collection("auditLog").insertOne({ ...entry }),
    ).resolves.toBeDefined();
    await expect(
      getDb()
        .collection("auditLog")
        .insertOne({ ...entry, _id: new ObjectId(), reason: "other" }),
    ).rejects.toThrow();
  });
});
