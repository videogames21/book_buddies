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

// UC-ADM-reinstate-account, the admin's pages (design/adm.md, Reinstate-account
// acceptance cases: 1a, 2a, 2b, 2c, PRE-2, authorization and privacy). Each page returns
// one view component, so the tests read its props, as the parent book pages' tests do.
// auth() needs a real Next.js request, so the session is mocked. Invented data only.

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));

const { auth } = await import("@/server/identity-access/auth");
const { default: LookupPage } = await import("./page");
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
