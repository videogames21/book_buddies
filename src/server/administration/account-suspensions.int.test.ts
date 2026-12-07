import {
  ClientSession,
  MongoNetworkTimeoutError,
  MongoOperationTimeoutError,
  ObjectId,
} from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertChild } from "../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../tests/fixtures/family";
import {
  insertOwnSuspension,
  insertWithMainParentSuspension,
  SUSPENDED_AT,
  SUSPENDING_ADMIN,
  type SuspendableAccount,
} from "../../../tests/fixtures/suspensions";
import {
  insertParent,
  insertUserWithRole,
} from "../../../tests/fixtures/users";
import { resetDatabase } from "../../../tests/integration/db";
import * as childAccounts from "@/server/accounts-family/child-accounts";
import { deleteChild } from "@/server/accounts-family/child-deletion";
import { lockFamilyForSuspension } from "@/server/accounts-family/families";
import * as audit from "@/server/audit/audit-log";
import { resetClock, setClock } from "@/server/lib/clock";
import { getDb, withTransaction } from "@/server/lib/db";
import * as notices from "@/server/notification/parent-warnings";
import {
  deleteChildRecords,
  findAccountsForAdmin,
  getAccountStatusForAdmin,
  isSuspended,
  reinstateAccount,
} from "./account-suspensions";

// The family lock, wrapped so a test can run a competing write at the moment the
// reinstatement is about to take it: after its first read, so its snapshot is fixed,
// and before its first write. With no hook set it is the real function.
const hooks = vi.hoisted(() => ({
  beforeFamilyLock: undefined as (() => Promise<void>) | undefined,
}));
vi.mock("@/server/accounts-family/families", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/server/accounts-family/families")>();
  return {
    ...actual,
    lockFamilyForSuspension: async (
      ...args: Parameters<typeof actual.lockFamilyForSuspension>
    ) => {
      const hook = hooks.beforeFamilyLock;
      hooks.beforeFamilyLock = undefined;
      if (hook) await hook();
      return actual.lockFamilyForSuspension(...args);
    },
  };
});

// UC-ADM-reinstate-account, design/adm.md: Reinstate-account acceptance cases.

beforeEach(resetDatabase);
afterEach(() => {
  hooks.beforeFamilyLock = undefined;
  resetClock();
  vi.restoreAllMocks();
});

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

  it("is false for an admin or a child's user asked about as a parent, whatever records name them", async () => {
    for (const role of ["admin", "child"] as const) {
      const user = await insertUserWithRole(role);
      expect(await isSuspended("parent", user.userId)).toBe(false);
    }
  });

  it("with a caller's transaction, reads that transaction's snapshot: the Main Parent's record written in it counts before it commits, and is gone after it aborts", async () => {
    const { main, child } = await withSub();
    await expect(
      withTransaction(async (tx) => {
        await insertOwnSuspension(main, { session: tx });
        expect(await isSuspended("child", child.childId, tx)).toBe(true);
        expect(await isSuspended("child", child.childId)).toBe(false);
        throw new Error("invented abort");
      }),
    ).rejects.toThrow("invented abort");
    expect(await isSuspended("child", child.childId)).toBe(false);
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

// ---------------------------------------------------------------------------------------
// reinstateAccount (UC-ADM-reinstate-account steps 6 and 7, with every guard)

const AT = new Date("2026-12-01T16:00:00Z");
const admin = { userId: new ObjectId().toHexString(), role: "admin" as const };

type Notice = {
  recipientId: ObjectId;
  kind?: string;
  reason?: string;
  childId?: string;
  subjectParentId?: ObjectId;
  othersStaySuspended?: boolean;
};
type AuditRow = {
  event: string;
  actorId: ObjectId;
  actorRole: string;
  recordId: ObjectId;
  occurredAt: Date;
};

const noticeRows = () =>
  getDb()
    .collection<Notice>("parentWarnings")
    .find({}, { projection: { _id: 0, createdAt: 0 } })
    .toArray();
const auditRows = () =>
  getDb()
    .collection<AuditRow>("auditLog")
    .find({ event: "account.reinstated" }, { projection: { _id: 0 } })
    .toArray();
const record = (id: ObjectId) =>
  getDb()
    .collection<{ state: string }>("accountSuspensions")
    .findOne({ _id: id });
const idOf = (account: SuspendableAccount) =>
  account.kind === "child" ? account.childId : account.userId;

function request(
  account: SuspendableAccount,
  suspensionId: ObjectId,
  extra: { escalationAcknowledged?: boolean } = {},
) {
  return {
    accountKind: account.kind,
    accountId: idOf(account),
    suspensionId: suspensionId.toHexString(),
    reason: "suspension-in-error" as const,
    escalationAcknowledged: extra.escalationAcknowledged ?? false,
  };
}

/** A Main Parent with confirmed consent, a Sub Parent and a child: invented accounts. */
async function consentedFamily() {
  const main = await insertConsentedMainParent();
  const sub = await insertParent({
    parentRole: "sub",
    familyId: new ObjectId(main.familyId),
  });
  const childId = await insertChild(main.familyId);
  return {
    familyId: main.familyId,
    main: { kind: "parent" as const, ...main, parentRole: "main" as const },
    sub: { kind: "parent" as const, ...sub, parentRole: "sub" as const },
    child: { kind: "child" as const, childId, familyId: main.familyId },
  };
}
type Family = Awaited<ReturnType<typeof consentedFamily>>;

/** Nothing a refused or failed reinstatement may leave: no notice, audit or lock write. */
async function expectNothingWritten(familyId: string) {
  expect(await noticeRows()).toEqual([]);
  expect(await auditRows()).toEqual([]);
  const consent = await getDb()
    .collection("consentRecords")
    .findOne({ familyId: new ObjectId(familyId) });
  expect(consent?.suspensionWriteVersion).toBeUndefined();
  expect(consent?.consentWriteVersion).toBeUndefined();
}

/**
 * A test double for UC-ADM-suspend-parent-account (#191), which is not built: it takes
 * the family lock and, for a child, the child lock, then writes the Main Parent's own
 * record and the account's with-main-parent record. `between` runs once, after its first
 * read and before its first write, to let another transaction commit in between.
 */
async function suspendMainParent(
  family: Family,
  account: SuspendableAccount,
  between?: () => Promise<void>,
) {
  let pending = between;
  await withTransaction(async (tx) => {
    await getDb()
      .collection("consentRecords")
      .findOne({ familyId: new ObjectId(family.familyId) }, { session: tx });
    const hook = pending;
    pending = undefined;
    if (hook) await hook();
    await lockFamilyForSuspension(tx, family.familyId);
    if (account.kind === "child") {
      await childAccounts.lockChildForWrite(tx, account.childId);
    }
    const mainId = await insertOwnSuspension(family.main, { session: tx });
    await insertWithMainParentSuspension(account, mainId, tx);
  });
}

/** A test double for UC-PAR-revoke-consent, which is not built: it writes revokedAt. */
async function revokeConsent(familyId: string, between?: () => Promise<void>) {
  let pending = between;
  await withTransaction(async (tx) => {
    const records = getDb().collection("consentRecords");
    await records.findOne(
      { familyId: new ObjectId(familyId) },
      { session: tx },
    );
    const hook = pending;
    pending = undefined;
    if (hook) await hook();
    await records.updateOne(
      { familyId: new ObjectId(familyId) },
      { $set: { revokedAt: new Date() } },
      { session: tx },
    );
  });
}

describe("reinstateAccount", () => {
  beforeEach(() => {
    setClock(() => AT);
  });

  it("main, child: closes the own record with the reason, admin and now() and keeps its suspension fields (POST-1); one notice per parent with the child ID; one audit entry", async () => {
    const f = await consentedFamily();
    const id = await insertOwnSuspension(f.child);

    expect(await reinstateAccount(admin, request(f.child, id))).toEqual({
      ok: true,
      data: { status: "active", staySuspendedCount: 0 },
    });

    expect(await record(id)).toMatchObject({
      state: "closed",
      reinstatedAt: AT,
      reinstatedBy: admin.userId,
      reinstatementReason: "suspension-in-error",
      source: "suspend-account",
      suspensionReason: "conduct",
      suspendedAt: SUSPENDED_AT,
      suspendedBy: SUSPENDING_ADMIN,
    });
    const rows = await noticeRows();
    expect(rows.map((n) => n.recipientId.toHexString()).sort()).toEqual(
      [f.main.userId, f.sub.userId].sort(),
    );
    for (const row of rows) {
      expect(row).toEqual({
        recipientId: row.recipientId,
        kind: "account-reinstated",
        reason: "suspension-in-error",
        childId: f.child.childId,
      });
    }
    expect(await auditRows()).toEqual([
      {
        event: "account.reinstated",
        actorId: new ObjectId(admin.userId),
        actorRole: "admin",
        recordId: id,
        occurredAt: AT,
      },
    ]);
    expect(await isSuspended("child", f.child.childId)).toBe(false);
  });

  it("main, Sub Parent: the same, and both notices name the Sub Parent, the recipient's own account for the Sub Parent", async () => {
    const f = await consentedFamily();
    const id = await insertOwnSuspension(f.sub);

    expect((await reinstateAccount(admin, request(f.sub, id))).ok).toBe(true);

    expect(await record(id)).toMatchObject({ state: "closed" });
    const rows = await noticeRows();
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.subjectParentId?.toHexString()).toBe(f.sub.userId);
      expect(row.childId).toBeUndefined();
    }
    expect(await auditRows()).toHaveLength(1);
    expect(await isSuspended("parent", f.sub.userId)).toBe(false);
  });

  it("main, Main Parent (POST-5): its own record and every open record suspended with it close in one transaction, with one audit entry each", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    const subWith = await insertWithMainParentSuspension(f.sub, mainId);
    const childWith = await insertWithMainParentSuspension(f.child, mainId);

    expect(await reinstateAccount(admin, request(f.main, mainId))).toEqual({
      ok: true,
      data: { status: "active", staySuspendedCount: 0 },
    });

    for (const id of [mainId, subWith, childWith]) {
      expect(await record(id)).toMatchObject({
        state: "closed",
        reinstatedAt: AT,
        reinstatedBy: admin.userId,
        reinstatementReason: "suspension-in-error",
      });
    }
    expect(
      (await auditRows()).map((row) => row.recordId.toHexString()).sort(),
    ).toEqual(
      [mainId, subWith, childWith].map((id) => id.toHexString()).sort(),
    );
    const rows = await noticeRows();
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.subjectParentId?.toHexString()).toBe(f.main.userId);
      expect(row.othersStaySuspended).toBeUndefined();
    }
    expect(await isSuspended("parent", f.main.userId)).toBe(false);
    expect(await isSuspended("parent", f.sub.userId)).toBe(false);
    expect(await isSuspended("child", f.child.childId)).toBe(false);
  });

  it("POST-5, both ways: a child with its own record stays suspended after its Main Parent is reinstated, and the result and notices count it", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    const childOwn = await insertOwnSuspension(f.child);
    const childWith = await insertWithMainParentSuspension(f.child, mainId);

    expect(await reinstateAccount(admin, request(f.main, mainId))).toEqual({
      ok: true,
      data: { status: "active", staySuspendedCount: 1 },
    });

    expect(await record(childWith)).toMatchObject({ state: "closed" });
    expect(await record(childOwn)).toMatchObject({ state: "open" });
    expect(await isSuspended("child", f.child.childId)).toBe(true);
    for (const row of await noticeRows()) {
      expect(row.othersStaySuspended).toBe(true);
    }
  });

  it("1a: an unknown child or parent is ACCOUNT_NOT_FOUND and nothing is written", async () => {
    const f = await consentedFamily();
    const id = new ObjectId();
    const ghostChild = {
      kind: "child" as const,
      childId: "6b0f2c6e-0f3c-4b5e-9d51-0c2d5e1a7b99",
      familyId: f.familyId,
    };
    const ghostParent = {
      ...f.main,
      userId: new ObjectId().toHexString(),
    };
    for (const ghost of [ghostChild, ghostParent]) {
      const result = await reinstateAccount(admin, request(ghost, id));
      expect(!result.ok && result.error.code).toBe("ACCOUNT_NOT_FOUND");
    }
    await expectNothingWritten(f.familyId);
  });

  it("2a: an active account is NOT_SUSPENDED and nothing is written", async () => {
    const f = await consentedFamily();
    for (const account of [f.child, f.sub, f.main]) {
      const result = await reinstateAccount(
        admin,
        request(account, new ObjectId()),
      );
      expect(!result.ok && result.error.code).toBe("NOT_SUSPENDED");
    }
    await expectNothingWritten(f.familyId);
  });

  it("2b: an open escalation needs the acknowledgement; without it ESCALATION_CONFIRMATION_REQUIRED and nothing is written", async () => {
    const f = await consentedFamily();
    const id = await insertOwnSuspension(f.child, {
      source: "flag-review",
      escalationOpen: true,
    });

    const refused = await reinstateAccount(admin, request(f.child, id));
    expect(!refused.ok && refused.error.code).toBe(
      "ESCALATION_CONFIRMATION_REQUIRED",
    );
    expect(await record(id)).toMatchObject({ state: "open" });
    await expectNothingWritten(f.familyId);

    const done = await reinstateAccount(
      admin,
      request(f.child, id, { escalationAcknowledged: true }),
    );
    expect(done.ok).toBe(true);
    expect(await record(id)).toMatchObject({
      state: "closed",
      escalationOpen: true,
    });
  });

  it("2c, suspended only with the Main Parent: a child and a Sub Parent are MAIN_PARENT_SUSPENDED, stay suspended, and nothing is written", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    for (const account of [f.child, f.sub]) {
      const withId = await insertWithMainParentSuspension(account, mainId);
      const result = await reinstateAccount(admin, request(account, withId));
      expect(!result.ok && result.error.code).toBe("MAIN_PARENT_SUSPENDED");
      expect(await record(withId)).toMatchObject({ state: "open" });
      expect(await isSuspended(account.kind, idOf(account))).toBe(true);
    }
    await expectNothingWritten(f.familyId);
  });

  it("2c, suspended both ways: the own record's ID is still MAIN_PARENT_SUSPENDED and both records stay open", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    const own = await insertOwnSuspension(f.child);
    const withId = await insertWithMainParentSuspension(f.child, mainId);

    const result = await reinstateAccount(admin, request(f.child, own));

    expect(!result.ok && result.error.code).toBe("MAIN_PARENT_SUSPENDED");
    expect(await record(own)).toMatchObject({ state: "open" });
    expect(await record(withId)).toMatchObject({ state: "open" });
    await expectNothingWritten(f.familyId);
  });

  it("2c, after the Main Parent: once it is reinstated, the child's own suspension can be", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    const own = await insertOwnSuspension(f.child);
    await insertWithMainParentSuspension(f.child, mainId);

    expect((await reinstateAccount(admin, request(f.main, mainId))).ok).toBe(
      true,
    );
    expect((await reinstateAccount(admin, request(f.child, own))).ok).toBe(
      true,
    );
    expect(await isSuspended("child", f.child.childId)).toBe(false);
  });

  for (const which of ["child", "sub"] as const) {
    it(`2c, concurrent suspension commits first (${which}): MAIN_PARENT_SUSPENDED, the own record stays open, no notice or audit entry`, async () => {
      const f = await consentedFamily();
      const account = f[which];
      const own = await insertOwnSuspension(account);
      hooks.beforeFamilyLock = () => suspendMainParent(f, account);

      const result = await reinstateAccount(admin, request(account, own));

      expect(!result.ok && result.error.code).toBe("MAIN_PARENT_SUSPENDED");
      expect(await record(own)).toMatchObject({ state: "open" });
      expect(await noticeRows()).toEqual([]);
      expect(await auditRows()).toEqual([]);
      expect(await isSuspended(account.kind, idOf(account))).toBe(true);
    });

    it(`2c, concurrent suspension, reinstatement commits first (${which}): ok with its notices and audit entry, then the suspension reruns and the account is suspended with its Main Parent`, async () => {
      const f = await consentedFamily();
      const account = f[which];
      const own = await insertOwnSuspension(account);
      const result: { value?: Awaited<ReturnType<typeof reinstateAccount>> } =
        {};

      await suspendMainParent(f, account, async () => {
        result.value = await reinstateAccount(admin, request(account, own));
      });

      expect(result.value?.ok).toBe(true);
      expect(await record(own)).toMatchObject({ state: "closed" });
      expect(await noticeRows()).toHaveLength(2);
      expect(await auditRows()).toHaveLength(1);
      const withMain = await getDb()
        .collection("accountSuspensions")
        .countDocuments({
          accountId: idOf(account),
          scope: "with-main-parent",
          state: "open",
        });
      expect(withMain).toBe(1);
      expect(await isSuspended(account.kind, idOf(account))).toBe(true);
    });
  }

  it("2c, revoked family: a Sub Parent gets the same outcomes in both orders, since the family lock writes whatever the consent state", async () => {
    const first = await consentedFamily();
    await revokeConsent(first.familyId);
    const own = await insertOwnSuspension(first.sub);
    hooks.beforeFamilyLock = () => suspendMainParent(first, first.sub);
    const refused = await reinstateAccount(admin, request(first.sub, own));
    expect(!refused.ok && refused.error.code).toBe("MAIN_PARENT_SUSPENDED");
    expect(await record(own)).toMatchObject({ state: "open" });

    const second = await consentedFamily();
    await revokeConsent(second.familyId);
    const own2 = await insertOwnSuspension(second.sub);
    const result: { value?: Awaited<ReturnType<typeof reinstateAccount>> } = {};
    await suspendMainParent(second, second.sub, async () => {
      result.value = await reinstateAccount(admin, request(second.sub, own2));
    });
    expect(result.value?.ok).toBe(true);
    expect(await isSuspended("parent", second.sub.userId)).toBe(true);
  });

  it("concurrency, two admins: one ok, one NOT_SUSPENDED, one notice per parent and one audit entry", async () => {
    const f = await consentedFamily();
    const id = await insertOwnSuspension(f.child);

    const results = await Promise.all([
      reinstateAccount(admin, request(f.child, id)),
      reinstateAccount(admin, request(f.child, id)),
    ]);

    const outcomes = results
      .map((result) => (result.ok ? "ok" : result.error.code))
      .sort();
    expect(outcomes).toEqual(["NOT_SUSPENDED", "ok"]);
    expect(await noticeRows()).toHaveLength(2);
    expect(await auditRows()).toHaveLength(1);
  });

  it("a stale page: an old suspension ID while a newer own record is open is SUSPENSION_CHANGED and the newer stays open", async () => {
    const f = await consentedFamily();
    const old = await insertOwnSuspension(f.child);
    await getDb()
      .collection("accountSuspensions")
      .updateOne(
        { _id: old },
        {
          $set: {
            state: "closed",
            reinstatedAt: SUSPENDED_AT,
            reinstatedBy: SUSPENDING_ADMIN,
            reinstatementReason: "other",
          },
        },
      );
    const newer = await insertOwnSuspension(f.child);

    const result = await reinstateAccount(admin, request(f.child, old));

    expect(!result.ok && result.error.code).toBe("SUSPENSION_CHANGED");
    expect(await record(newer)).toMatchObject({ state: "open" });
    await expectNothingWritten(f.familyId);
  });

  it("child deletion race: whichever wins, no notice or suspension record with the child's ID remains", async () => {
    const f = await consentedFamily();
    const id = await insertOwnSuspension(f.child);
    const parent = {
      userId: f.main.userId,
      familyId: f.familyId,
      parentRole: "main" as const,
    };

    const [deleted, reinstated] = await Promise.all([
      deleteChild(parent, f.child.childId),
      reinstateAccount(admin, request(f.child, id)),
    ]);

    expect(deleted.ok).toBe(true);
    expect(reinstated.ok || reinstated.error.code === "ACCOUNT_NOT_FOUND").toBe(
      true,
    );
    expect(
      await getDb()
        .collection("parentWarnings")
        .countDocuments({ childId: f.child.childId }),
    ).toBe(0);
    expect(
      await getDb()
        .collection("accountSuspensions")
        .countDocuments({ accountId: f.child.childId }),
    ).toBe(0);
  });

  it("revoked consent (PRE-2, OI-91): a child is CONSENT_NOT_CONFIRMED and nothing is written; a Sub Parent of the family can be reinstated", async () => {
    const f = await consentedFamily();
    await revokeConsent(f.familyId);
    const childOwn = await insertOwnSuspension(f.child);
    const subOwn = await insertOwnSuspension(f.sub);

    const refused = await reinstateAccount(admin, request(f.child, childOwn));
    expect(!refused.ok && refused.error.code).toBe("CONSENT_NOT_CONFIRMED");
    expect(await record(childOwn)).toMatchObject({ state: "open" });
    await expectNothingWritten(f.familyId);

    expect((await reinstateAccount(admin, request(f.sub, subOwn))).ok).toBe(
      true,
    );
  });

  it("revocation race: revocation first is CONSENT_NOT_CONFIRMED with nothing written; reinstatement first stands, then the revocation reruns and the child may not sign in", async () => {
    const first = await consentedFamily();
    const own = await insertOwnSuspension(first.child);
    hooks.beforeFamilyLock = () => revokeConsent(first.familyId);
    const refused = await reinstateAccount(admin, request(first.child, own));
    expect(!refused.ok && refused.error.code).toBe("CONSENT_NOT_CONFIRMED");
    expect(await record(own)).toMatchObject({ state: "open" });
    expect(await noticeRows()).toEqual([]);

    const second = await consentedFamily();
    const own2 = await insertOwnSuspension(second.child);
    const result: { value?: Awaited<ReturnType<typeof reinstateAccount>> } = {};
    await revokeConsent(second.familyId, async () => {
      result.value = await reinstateAccount(admin, request(second.child, own2));
    });
    expect(result.value?.ok).toBe(true);
    expect(await childAccounts.childMaySignIn(second.child.childId)).toBe(
      false,
    );
  });

  it("POST-2 and POST-4: a reinstatement writes only suspensions, notices, audit and the lock counters; users, sessions and every other collection are unchanged", async () => {
    const f = await consentedFamily();
    const id = await insertOwnSuspension(f.child);
    const written = new Set([
      "accountSuspensions",
      "parentWarnings",
      "auditLog",
      "consentRecords",
      "children",
    ]);
    const dump = async () => {
      const names = (
        await getDb().listCollections({}, { nameOnly: true }).toArray()
      )
        .map((c) => c.name)
        .filter((name) => !written.has(name))
        .sort();
      const out: Record<string, unknown[]> = {};
      for (const name of names) {
        out[name] = await getDb().collection(name).find().toArray();
      }
      return out;
    };
    const before = await dump();

    expect((await reinstateAccount(admin, request(f.child, id))).ok).toBe(true);

    expect(await dump()).toEqual(before);
  });

  for (const [what, fail] of [
    [
      "the notice insert",
      () =>
        vi
          .spyOn(notices, "createParentNoticeInTx")
          .mockRejectedValueOnce(new Error("invented notice failure")),
    ],
    [
      "the audit append",
      () =>
        vi
          .spyOn(audit, "appendAudit")
          .mockRejectedValueOnce(new Error("invented audit failure")),
    ],
    [
      "a lock write",
      () =>
        vi
          .spyOn(childAccounts, "lockChildForWrite")
          .mockRejectedValueOnce(new Error("invented write failure")),
    ],
  ] as const) {
    it(`6a: when ${what} fails, the record stays open, nothing is written, and the result is REINSTATE_FAILED with an error ID; the log holds no reason or email`, async () => {
      const f = await consentedFamily();
      const id = await insertOwnSuspension(f.child);
      fail();
      const logged = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      const result = await reinstateAccount(admin, request(f.child, id));

      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.error.code).toBe("REINSTATE_FAILED");
      expect(typeof result.error.errorId).toBe("string");
      expect(result.error.message).toContain(result.error.errorId);
      expect(await record(id)).toMatchObject({ state: "open" });
      await expectNothingWritten(f.familyId);
      const output = JSON.stringify(logged.mock.calls);
      expect(output).not.toContain("suspension-in-error");
      expect(output).not.toContain("@example.test");
      expect(output).not.toContain(f.child.childId);
    });
  }
  // The two ways an unknown commit reaches reinstateAccount. Without a time limit the
  // driver labels the error UnknownTransactionCommitResult. With `timeoutMS`, which
  // reinstateAccount sets, mongodb 6.21 retries that commit until the time runs out and
  // then throws MongoOperationTimeoutError with no label (review of #206).
  const unknownCommits = [
    [
      "a labelled UnknownTransactionCommitResult",
      () => {
        const err = new MongoNetworkTimeoutError("commit outcome unknown");
        err.addErrorLabel("UnknownTransactionCommitResult");
        return err;
      },
    ],
    [
      "a MongoOperationTimeoutError after the time limit",
      () => new MongoOperationTimeoutError("commit outcome unknown"),
    ],
  ] as const;

  for (const [what, unknownCommit] of unknownCommits) {
    it(`6a, outcome unknown (${what}): a commit that applied but reports it is OUTCOME_UNKNOWN, not REINSTATE_FAILED, and a retry is NOT_SUSPENDED`, async () => {
      const f = await consentedFamily();
      const id = await insertOwnSuspension(f.child);
      // The real transaction commits first, then the error arrives, which is the case
      // where "nothing was changed" would be false.
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called with apply(this)
      const original = ClientSession.prototype.withTransaction;
      const spy = vi
        .spyOn(ClientSession.prototype, "withTransaction")
        .mockImplementationOnce(async function (
          this: ClientSession,
          ...args: Parameters<ClientSession["withTransaction"]>
        ) {
          await original.apply(this, args);
          throw unknownCommit();
        });
      vi.spyOn(console, "error").mockImplementation(() => undefined);

      const result = await reinstateAccount(admin, request(f.child, id));

      expect(result).toMatchObject({
        ok: false,
        error: {
          code: "OUTCOME_UNKNOWN",
          errorId: expect.any(String) as unknown,
        },
      });
      if (!result.ok) {
        expect(result.error.message).toContain(result.error.errorId);
        expect(result.error.message).not.toMatch(/nothing/i);
        expect(result.error.message).toMatch(/reload/i);
      }
      expect(JSON.stringify(result)).not.toContain("commit outcome unknown");
      expect(await record(id)).toMatchObject({ state: "closed" });
      expect(await noticeRows()).toHaveLength(2);
      expect(await auditRows()).toHaveLength(1);

      spy.mockRestore();
      const retry = await reinstateAccount(admin, request(f.child, id));
      expect(!retry.ok && retry.error.code).toBe("NOT_SUSPENDED");
      expect(await noticeRows()).toHaveLength(2);
      expect(await auditRows()).toHaveLength(1);
    });
  }
});

// ---------------------------------------------------------------------------------------
// The admin's reads (UC-ADM-reinstate-account steps 1 and 2, BR-admin-limited-view)

describe("findAccountsForAdmin (step 1)", () => {
  async function named() {
    const f = await consentedFamily();
    await getDb()
      .collection("users")
      .updateOne(
        { _id: new ObjectId(f.main.userId) },
        { $set: { name: "Robin Example" } },
      );
    await getDb()
      .collection("users")
      .updateOne(
        { _id: new ObjectId(f.sub.userId) },
        { $set: { username: "robin_helper" } },
      );
    await insertChild(f.familyId);
    return f;
  }

  it("matches a parent by email, username, full name or account reference, ignoring case and surrounding spaces, with the child count and no child ID", async () => {
    const f = await named();
    const email = `parent-${f.main.userId}@example.test`;
    for (const query of [
      `  ${email.toUpperCase()} `,
      "robin example",
      f.main.userId,
    ]) {
      const matches = await findAccountsForAdmin(query);
      expect(matches).toEqual([
        {
          kind: "parent",
          accountId: f.main.userId,
          parentRole: "main",
          name: "Robin Example",
          email,
          status: "active",
          childAccounts: 2,
        },
      ]);
      expect(JSON.stringify(matches)).not.toContain(f.child.childId);
    }
    const bySub = await findAccountsForAdmin("ROBIN_HELPER");
    expect(bySub).toMatchObject([
      { kind: "parent", accountId: f.sub.userId, parentRole: "sub" },
    ]);
  });

  it("matches a child by account reference with its status only, never a parent or a nickname", async () => {
    const f = await named();
    await insertOwnSuspension(f.child);
    expect(
      await findAccountsForAdmin(` ${f.child.childId.toUpperCase()} `),
    ).toEqual([
      { kind: "child", accountId: f.child.childId, status: "suspended" },
    ]);
  });

  it("1a: a partial or unknown query matches nothing; an admin's email is not a parent", async () => {
    await named();
    const admin = await insertUserWithRole("admin");
    await getDb()
      .collection("users")
      .updateOne(
        { _id: new ObjectId(admin.userId) },
        { $set: { email: "admin@example.test" } },
      );
    for (const query of [
      "Robin",
      "example.test",
      "admin@example.test",
      admin.userId,
      "6b0f2c6e-0f3c-4b5e-9d51-0c2d5e1a7b99",
    ]) {
      expect(await findAccountsForAdmin(query)).toEqual([]);
    }
  });

  it("shows a parent suspended with the Main Parent as suspended", async () => {
    const f = await named();
    await insertOwnSuspension(f.main);
    const [match] = await findAccountsForAdmin("robin_helper");
    expect(match).toMatchObject({ status: "suspended" });
  });
});

describe("getAccountStatusForAdmin (step 2)", () => {
  it("1a: an unknown account is null", async () => {
    expect(
      await getAccountStatusForAdmin(
        "child",
        "6b0f2c6e-0f3c-4b5e-9d51-0c2d5e1a7b99",
      ),
    ).toBeNull();
    expect(
      await getAccountStatusForAdmin("parent", new ObjectId().toHexString()),
    ).toBeNull();
  });

  it("2a: an active account has no suspension and cannot be reinstated", async () => {
    const f = await consentedFamily();
    expect(await getAccountStatusForAdmin("child", f.child.childId)).toEqual({
      kind: "child",
      accountId: f.child.childId,
      status: "active",
      own: null,
      withMainParent: null,
      mainParentSuspended: false,
      consentActive: true,
      canReinstate: false,
    });
  });

  it("main: a child's own suspension, with its ID, reason, date and escalation flag, can be reinstated", async () => {
    const f = await consentedFamily();
    const id = await insertOwnSuspension(f.child, { escalationOpen: true });
    expect(
      await getAccountStatusForAdmin("child", f.child.childId),
    ).toMatchObject({
      status: "suspended",
      own: {
        suspensionId: id.toHexString(),
        reason: "conduct",
        suspendedAt: SUSPENDED_AT,
        escalationOpen: true,
      },
      withMainParent: null,
      canReinstate: true,
    });
  });

  it("2c, only with the Main Parent: the copied reason and date, no button; a child's read has no parent field, a Sub Parent's names the Main Parent", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    await insertWithMainParentSuspension(f.child, mainId);
    await insertWithMainParentSuspension(f.sub, mainId);

    const child = await getAccountStatusForAdmin("child", f.child.childId);
    expect(child).toMatchObject({
      status: "suspended",
      mainParentSuspended: true,
      own: null,
      withMainParent: { reason: "conduct", suspendedAt: SUSPENDED_AT },
      canReinstate: false,
    });
    expect(child).not.toHaveProperty("mainParentId");
    expect(JSON.stringify(child)).not.toContain(f.main.userId);

    expect(
      await getAccountStatusForAdmin("parent", f.sub.userId),
    ).toMatchObject({
      parentRole: "sub",
      status: "suspended",
      withMainParent: { reason: "conduct" },
      mainParentId: f.main.userId,
      canReinstate: false,
    });
  });

  it("2c, both ways: both lines and no button", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    await insertOwnSuspension(f.child);
    await insertWithMainParentSuspension(f.child, mainId);
    const status = await getAccountStatusForAdmin("child", f.child.childId);
    expect(status?.own).not.toBeNull();
    expect(status?.withMainParent).not.toBeNull();
    expect(status?.canReinstate).toBe(false);
  });

  it("POST-5: a Main Parent's page counts the accounts suspended with it and those also suspended on their own", async () => {
    const f = await consentedFamily();
    const mainId = await insertOwnSuspension(f.main);
    await insertWithMainParentSuspension(f.child, mainId);
    await insertWithMainParentSuspension(f.sub, mainId);
    await insertOwnSuspension(f.child);
    expect(
      await getAccountStatusForAdmin("parent", f.main.userId),
    ).toMatchObject({
      parentRole: "main",
      status: "suspended",
      suspendedWithIt: { accounts: 2, alsoOnTheirOwn: 1 },
      canReinstate: true,
    });
  });

  it("PRE-2: a revoked family's child cannot be reinstated; its Sub Parent can", async () => {
    const f = await consentedFamily();
    await revokeConsent(f.familyId);
    await insertOwnSuspension(f.child);
    await insertOwnSuspension(f.sub);
    expect(
      await getAccountStatusForAdmin("child", f.child.childId),
    ).toMatchObject({ consentActive: false, canReinstate: false });
    expect(
      await getAccountStatusForAdmin("parent", f.sub.userId),
    ).toMatchObject({ canReinstate: true });
  });
});
