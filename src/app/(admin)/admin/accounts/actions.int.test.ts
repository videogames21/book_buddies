import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertChild } from "../../../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../../../tests/fixtures/family";
import { insertOwnSuspension } from "../../../../../tests/fixtures/suspensions";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../tests/integration/db";
import { getDb } from "@/server/lib/db";

// UC-ADM-reinstate-account, the server action (§8.1, §8.2.3). auth() needs a real Next.js
// request, so the session is mocked, as for the add-content action. The transaction's
// flows are covered in account-suspensions.int.test.ts.
vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { reinstateAccount } = await import("./actions");
const { auth } = await import("@/server/identity-access/auth");
const { revalidatePath } = await import("next/cache");
const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);

const signInAs = (userId: string) => {
  mockedAuth.mockResolvedValue({ user: { id: userId } });
};

async function suspendedChild() {
  const main = await insertConsentedMainParent();
  const childId = await insertChild(main.familyId);
  const suspensionId = await insertOwnSuspension({
    kind: "child",
    childId,
    familyId: main.familyId,
  });
  return {
    main,
    childId,
    suspensionId,
    input: {
      accountKind: "child",
      accountId: childId,
      suspensionId: suspensionId.toHexString(),
      reason: "resolved-with-parent",
      confirmed: true,
    },
  };
}

const openRecords = () =>
  getDb().collection("accountSuspensions").countDocuments({ state: "open" });

beforeEach(async () => {
  await resetDatabase();
  vi.mocked(revalidatePath).mockClear();
});
afterEach(() => {
  mockedAuth.mockReset();
});

describe("reinstateAccount action", () => {
  it("main: an admin reinstates; the admin comes from the session, not the request, and the account's page is revalidated", async () => {
    const { userId } = await insertUserWithRole("admin");
    signInAs(userId);
    const { childId, suspensionId, input } = await suspendedChild();

    const result = await reinstateAccount({
      ...input,
      reinstatedBy: new ObjectId().toHexString(),
      actorId: new ObjectId().toHexString(),
    });

    expect(result).toEqual({
      ok: true,
      data: { status: "active", staySuspendedCount: 0 },
    });
    const closed = await getDb()
      .collection<{ reinstatedBy?: string }>("accountSuspensions")
      .findOne({ _id: suspensionId });
    expect(closed?.reinstatedBy).toBe(userId);
    expect(revalidatePath).toHaveBeenCalledWith(
      `/admin/accounts/child/${childId}`,
    );
  });

  it("authorization: signed out is NOT_SIGNED_IN; a Main Parent, a Sub Parent and a child are NOT_AN_ADMIN; nothing changes", async () => {
    const { main, input } = await suspendedChild();
    const sub = await insertParent({
      parentRole: "sub",
      familyId: new ObjectId(main.familyId),
    });
    const child = await insertUserWithRole("child");

    mockedAuth.mockResolvedValue(null);
    const signedOut = await reinstateAccount(input);
    expect(!signedOut.ok && signedOut.error.code).toBe("NOT_SIGNED_IN");

    for (const userId of [main.userId, sub.userId, child.userId]) {
      signInAs(userId);
      const refused = await reinstateAccount(input);
      expect(!refused.ok && refused.error.code).toBe("NOT_AN_ADMIN");
    }
    expect(await openRecords()).toBe(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("5b and validation: no reason is REASON_REQUIRED, no confirmation is CONFIRMATION_REQUIRED, a bad kind is ACCOUNT_NOT_FOUND; nothing changes", async () => {
    signInAs((await insertUserWithRole("admin")).userId);
    const { input } = await suspendedChild();

    const cases = [
      [{ ...input, reason: undefined }, "REASON_REQUIRED"],
      [{ ...input, confirmed: false }, "CONFIRMATION_REQUIRED"],
      [{ ...input, accountKind: "admin" }, "ACCOUNT_NOT_FOUND"],
    ] as const;
    for (const [bad, code] of cases) {
      const result = await reinstateAccount(bad);
      expect(!result.ok && result.error.code).toBe(code);
    }
    expect(await openRecords()).toBe(1);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("never throws: a session lookup that throws is REINSTATE_FAILED with an error ID, nothing changes, and the log holds no account ID", async () => {
    const { childId, input } = await suspendedChild();
    mockedAuth.mockRejectedValue(new Error("invented session timeout"));
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const result = await reinstateAccount(input);

    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "REINSTATE_FAILED",
        errorId: expect.any(String) as unknown,
      },
    });
    if (!result.ok) {
      expect(result.error.message).toContain(result.error.errorId);
    }
    expect(JSON.stringify(result)).not.toContain("invented session timeout");
    expect(logged).toHaveBeenCalled();
    expect(JSON.stringify(logged.mock.calls)).not.toContain(childId);
    expect(await openRecords()).toBe(1);
    expect(revalidatePath).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it("a revalidation that throws after the commit is logged, and the result is still ok: the account is reinstated", async () => {
    signInAs((await insertUserWithRole("admin")).userId);
    const { suspensionId, input } = await suspendedChild();
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error("invented revalidation failure");
    });
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const result = await reinstateAccount(input);

    expect(result).toEqual({
      ok: true,
      data: { status: "active", staySuspendedCount: 0 },
    });
    expect(revalidatePath).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalled();
    const closed = await getDb()
      .collection<{ state: string }>("accountSuspensions")
      .findOne({ _id: suspensionId });
    expect(closed?.state).toBe("closed");
    logged.mockRestore();
  });
});
