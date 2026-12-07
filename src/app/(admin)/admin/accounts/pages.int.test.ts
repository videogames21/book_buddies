import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertChild } from "../../../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../../../tests/fixtures/family";
import {
  insertOwnSuspension,
  insertWithMainParentSuspension,
} from "../../../../../tests/fixtures/suspensions";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../tests/integration/db";
import type { AccountLookupProps } from "./account-lookup";
import type { AccountDetailProps } from "./[kind]/[accountId]/account-detail";

// UC-ADM-reinstate-account, the admin's pages (design/adm.md, Reinstate-account
// acceptance cases: 1a, 2a, 2b, 2c, PRE-2, authorization and privacy). Each page returns
// one view component, so the tests read its props, as the parent book pages' tests do.
// auth() needs a real Next.js request, so the session is mocked. Invented data only.

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
// next.config.ts turns on experimental.authInterrupts, which Next passes to forbidden()
// through this variable; Vitest does not load next.config.ts, so the test sets it, and
// requireAdminPage's forbidden() throws its 403 digest as it does in the app.
vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");

const { auth } = await import("@/server/identity-access/auth");
const { default: LookupPage } = await import("./page");
const { default: AccountPage } = await import("./[kind]/[accountId]/page");
const { getDb } = await import("@/server/lib/db");
const suspensions = await import("@/server/administration/account-suspensions");

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const signInAs = (userId: string | null) => {
  mockedAuth.mockResolvedValue(userId ? { user: { id: userId } } : null);
};

type Outcome<P> =
  | { rendered: P }
  | { redirect: string | undefined }
  | { notFound: true }
  | { forbidden: true };

/** What a page did: rendered (with its view's props), redirected, 404 or 403. */
async function outcome<P>(render: () => Promise<unknown>): Promise<Outcome<P>> {
  try {
    const element = (await render()) as { props: P };
    return { rendered: element.props };
  } catch (err) {
    const digest = (err as { digest?: string }).digest ?? "";
    if (digest.startsWith("NEXT_REDIRECT")) {
      return { redirect: digest.split(";")[2] };
    }
    if (digest.endsWith(";404")) return { notFound: true };
    if (digest.endsWith(";403")) return { forbidden: true };
    throw err;
  }
}

function rendered<P>(result: Outcome<P>): P {
  if (!("rendered" in result)) {
    throw new Error(`expected a rendered page, got ${JSON.stringify(result)}`);
  }
  return result.rendered;
}

const lookup = (q?: string | string[]) =>
  outcome<AccountLookupProps>(() =>
    LookupPage({ searchParams: Promise.resolve(q === undefined ? {} : { q }) }),
  );

const account = (kind: string, accountId: string) =>
  outcome<AccountDetailProps>(() =>
    AccountPage({ params: Promise.resolve({ kind, accountId }) }),
  );

/** A consented Main Parent named Robin, a Sub Parent and one child. */
async function family() {
  const main = await insertConsentedMainParent();
  await getDb()
    .collection("users")
    .updateOne(
      { _id: new ObjectId(main.userId) },
      { $set: { name: "Robin Example" } },
    );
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

let adminId: string;

beforeEach(async () => {
  await resetDatabase();
  adminId = (await insertUserWithRole("admin")).userId;
  signInAs(adminId);
});
afterEach(() => {
  mockedAuth.mockReset();
});

describe("/admin/accounts, the account lookup (step 1)", () => {
  it("with no query, shows the search box and no list of accounts", async () => {
    await family();
    expect(rendered(await lookup())).toEqual({ query: "", matches: null });
  });

  it("a parent's name finds that parent with the child count, and no child ID anywhere", async () => {
    const f = await family();
    const props = rendered(await lookup("  robin EXAMPLE "));
    expect(props.query).toBe("robin EXAMPLE");
    expect(props.matches).toEqual([
      {
        kind: "parent",
        accountId: f.main.userId,
        parentRole: "main",
        name: "Robin Example",
        email: `parent-${f.main.userId}@example.test`,
        status: "active",
        childAccounts: 1,
      },
    ]);
    expect(JSON.stringify(props)).not.toContain(f.child.childId);
  });

  it("a child's account reference shows that account's status only, never its parents", async () => {
    const f = await family();
    await insertOwnSuspension(f.child);
    const props = rendered(await lookup(f.child.childId));
    expect(props.matches).toEqual([
      { kind: "child", accountId: f.child.childId, status: "suspended" },
    ]);
    expect(JSON.stringify(props)).not.toContain(f.main.userId);
  });

  it("1a: a query that matches nothing shows No account matches; an over-long one matches nothing", async () => {
    await family();
    expect(rendered(await lookup("Robin")).matches).toEqual([]);
    expect(rendered(await lookup("x".repeat(300))).matches).toEqual([]);
  });

  it("a read failure shows a retry message with an error ID, and the log holds no query", async () => {
    await family();
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    vi.spyOn(suspensions, "findAccountsForAdmin").mockRejectedValueOnce(
      new Error("invented read failure"),
    );
    const props = rendered(await lookup("Robin Example"));
    expect(props.matches).toBeNull();
    expect(typeof props.errorId).toBe("string");
    expect(JSON.stringify(logged.mock.calls)).not.toContain("Robin");
    vi.restoreAllMocks();
  });

  it("authorization: signed out goes to sign-in; a Main Parent, a Sub Parent and a child are refused", async () => {
    const f = await family();
    signInAs(null);
    expect(await lookup("Robin Example")).toEqual({ redirect: "/sign-in" });
    const child = await insertUserWithRole("child");
    for (const userId of [f.main.userId, f.sub.userId, child.userId]) {
      signInAs(userId);
      expect(await lookup("Robin Example")).toEqual({ forbidden: true });
    }
  });

  it("shows a Sub Parent suspended with its Main Parent as suspended", async () => {
    const f = await family();
    const mainId = await insertOwnSuspension(f.main);
    await insertWithMainParentSuspension(f.sub, mainId);
    const props = rendered(await lookup(f.sub.userId));
    expect(props.matches).toMatchObject([
      { kind: "parent", accountId: f.sub.userId, status: "suspended" },
    ]);
  });
});

describe("/admin/accounts/[kind]/[accountId], the account page (step 2)", () => {
  it("1a: an unknown kind, an ID that does not fit the kind, or an unknown account is not found", async () => {
    const f = await family();
    expect(await account("admin", f.main.userId)).toEqual({ notFound: true });
    expect(await account("parent", f.child.childId)).toEqual({
      notFound: true,
    });
    expect(await account("child", f.main.userId)).toEqual({ notFound: true });
    expect(await account("parent", new ObjectId().toHexString())).toEqual({
      notFound: true,
    });
  });

  it("1a: a child ID of 36 hyphens is not found, as the action refuses it", async () => {
    expect(await account("child", "-".repeat(36))).toEqual({ notFound: true });
  });

  it("a read failure shows a message with an error ID under the back link, and the log holds no account ID", async () => {
    const f = await family();
    const logged = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    vi.spyOn(suspensions, "getAccountStatusForAdmin").mockRejectedValueOnce(
      new Error(`invented read failure for ${f.main.userId}`),
    );
    const result = await account("parent", f.main.userId);
    expect("rendered" in result).toBe(true);
    const shown = JSON.stringify(result);
    expect(shown).toContain("We couldn't load this account.");
    expect(shown).toMatch(/Error ID/);
    expect(shown).not.toContain("invented read failure");
    expect(logged).toHaveBeenCalled();
    expect(JSON.stringify(logged.mock.calls)).not.toContain(f.main.userId);
    vi.restoreAllMocks();
  });

  it("2a: an active account shows its status and no button", async () => {
    const f = await family();
    const { status } = rendered(await account("child", f.child.childId));
    expect(status).toMatchObject({ status: "active", canReinstate: false });
  });

  it("main: a child's own suspension shows its reason and date and offers Reinstate account, with the suspension's ID", async () => {
    const f = await family();
    const id = await insertOwnSuspension(f.child);
    const { status } = rendered(await account("child", f.child.childId));
    expect(status).toMatchObject({
      status: "suspended",
      own: { suspensionId: id.toHexString(), reason: "conduct" },
      canReinstate: true,
    });
  });

  it("2b: an open escalation reaches the confirmation", async () => {
    const f = await family();
    await insertOwnSuspension(f.child, { escalationOpen: true });
    const { status } = rendered(await account("child", f.child.childId));
    expect(status.own?.escalationOpen).toBe(true);
  });

  it("2c, only with the Main Parent: the line, no button; the child's page names no parent, the Sub Parent's links to the Main Parent", async () => {
    const f = await family();
    const mainId = await insertOwnSuspension(f.main);
    await insertWithMainParentSuspension(f.child, mainId);
    await insertWithMainParentSuspension(f.sub, mainId);

    const child = rendered(await account("child", f.child.childId));
    expect(child.status).toMatchObject({
      status: "suspended",
      withMainParent: { reason: "conduct" },
      mainParentSuspended: true,
      canReinstate: false,
    });
    expect(JSON.stringify(child)).not.toContain(f.main.userId);

    const sub = rendered(await account("parent", f.sub.userId));
    expect(sub.status).toMatchObject({
      mainParentId: f.main.userId,
      mainParentSuspended: true,
      canReinstate: false,
    });
  });

  it("2c, both ways: both lines and no button", async () => {
    const f = await family();
    const mainId = await insertOwnSuspension(f.main);
    await insertOwnSuspension(f.child);
    await insertWithMainParentSuspension(f.child, mainId);
    const { status } = rendered(await account("child", f.child.childId));
    expect(status.own).not.toBeNull();
    expect(status.withMainParent).not.toBeNull();
    expect(status.canReinstate).toBe(false);
  });

  it("PRE-2: a revoked family's child shows no button; the page says why", async () => {
    const f = await family();
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(f.familyId) },
        { $set: { revokedAt: new Date() } },
      );
    await insertOwnSuspension(f.child);
    const { status } = rendered(await account("child", f.child.childId));
    expect(status).toMatchObject({ consentActive: false, canReinstate: false });
  });

  it("POST-5: a Main Parent's page shows the counts only", async () => {
    const f = await family();
    const mainId = await insertOwnSuspension(f.main);
    await insertWithMainParentSuspension(f.child, mainId);
    const { status } = rendered(await account("parent", f.main.userId));
    expect(status).toMatchObject({
      parentRole: "main",
      suspendedWithIt: { accounts: 1, alsoOnTheirOwn: 0 },
      canReinstate: true,
    });
    expect(JSON.stringify(status)).not.toContain(f.child.childId);
  });

  it("privacy: no read returns a nickname, an age or a grade", async () => {
    const f = await family();
    await insertOwnSuspension(f.child);
    const text = JSON.stringify(
      rendered(await account("child", f.child.childId)),
    );
    for (const word of ["nickname", "age", "grade"]) {
      expect(text).not.toContain(`"${word}"`);
    }
  });

  it("authorization: signed out goes to sign-in; a Main Parent, a Sub Parent and a child are refused", async () => {
    const f = await family();
    signInAs(null);
    expect(await account("child", f.child.childId)).toEqual({
      redirect: "/sign-in",
    });
    const child = await insertUserWithRole("child");
    for (const userId of [f.main.userId, f.sub.userId, child.userId]) {
      signInAs(userId);
      expect(await account("child", f.child.childId)).toEqual({
        forbidden: true,
      });
    }
  });
});
