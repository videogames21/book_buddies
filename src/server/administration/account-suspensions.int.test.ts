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
import { getDb, withTransaction } from "@/server/lib/db";
import { deleteChildRecords, isSuspended } from "./account-suspensions";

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
      getDb()
        .collection("auditLog")
        .insertOne({ ...entry }),
    ).resolves.toBeDefined();
    await expect(
      getDb()
        .collection("auditLog")
        .insertOne({ ...entry, _id: new ObjectId(), reason: "other" }),
    ).rejects.toThrow();
  });
});

describe("isSuspended, derived access (OI-47)", () => {
  async function withSub() {
    const { main, childId } = await family();
    const sub = await insertParent({
      parentRole: "sub",
      familyId: new ObjectId(main.familyId),
    });
    return {
      main: { kind: "parent" as const, ...main, parentRole: "main" as const },
      sub: { kind: "parent" as const, ...sub, parentRole: "sub" as const },
      child: { kind: "child" as const, childId, familyId: main.familyId },
    };
  }

  it("is false for every account of a family with no open record", async () => {
    const { main, sub, child } = await withSub();
    expect(await isSuspended("parent", main.userId)).toBe(false);
    expect(await isSuspended("parent", sub.userId)).toBe(false);
    expect(await isSuspended("child", child.childId)).toBe(false);
  });

  it("is true for an account with its own open record, and only for it", async () => {
    const { main, sub, child } = await withSub();
    await insertOwnSuspension(child);
    expect(await isSuspended("child", child.childId)).toBe(true);
    expect(await isSuspended("parent", main.userId)).toBe(false);
    expect(await isSuspended("parent", sub.userId)).toBe(false);
  });

  it("suspends a child and a Sub Parent with no record of their own while the Main Parent has an open own record", async () => {
    const { main, sub, child } = await withSub();
    await insertOwnSuspension(main);
    expect(await isSuspended("parent", main.userId)).toBe(true);
    expect(await isSuspended("parent", sub.userId)).toBe(true);
    expect(await isSuspended("child", child.childId)).toBe(true);
  });

  it("does not suspend the children or the Main Parent for a Sub Parent's own record", async () => {
    const { main, sub, child } = await withSub();
    await insertOwnSuspension(sub);
    expect(await isSuspended("parent", sub.userId)).toBe(true);
    expect(await isSuspended("parent", main.userId)).toBe(false);
    expect(await isSuspended("child", child.childId)).toBe(false);
  });

  it("ignores another family's Main Parent and a closed record", async () => {
    const { child } = await withSub();
    const other = await insertParent({ parentRole: "main" });
    await insertOwnSuspension({
      kind: "parent",
      ...other,
      parentRole: "main",
    });
    const own = await insertOwnSuspension(child);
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
    expect(await isSuspended("child", child.childId)).toBe(false);
  });

  it("is false for an unknown account or a malformed parent ID", async () => {
    expect(await isSuspended("child", "no-such-child")).toBe(false);
    expect(await isSuspended("parent", "not-an-id")).toBe(false);
  });
});

describe("deleteChildRecords", () => {
  it("deletes only that child's records, open or closed", async () => {
    const { main, childId } = await family();
    const sibling = await insertChild(main.familyId);
    await insertOwnSuspension({
      kind: "child",
      childId,
      familyId: main.familyId,
    });
    await insertOwnSuspension({
      kind: "child",
      childId: sibling,
      familyId: main.familyId,
    });
    await withTransaction((tx) => deleteChildRecords(tx, childId));
    const left = await getDb()
      .collection<{ accountId: string }>("accountSuspensions")
      .find()
      .toArray();
    expect(left.map((row) => row.accountId)).toEqual([sibling]);
  });
});
