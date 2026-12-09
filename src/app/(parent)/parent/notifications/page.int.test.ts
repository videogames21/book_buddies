import { ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertChild } from "../../../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../../../tests/fixtures/family";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../tests/integration/db";
import type { NoticeListProps } from "./notice-list";

// UC-ADM-reinstate-account step 7, the parent's notifications page (design/adm.md,
// Reinstate-account acceptance cases, Notification page). The page returns one view
// component, so the tests read its props. Invented data only.

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));

const { auth } = await import("@/server/identity-access/auth");
const { default: NotificationsPage } = await import("./page");
const { getDb, withTransaction } = await import("@/server/lib/db");
const { createParentNoticeInTx, createParentWarningInTx } =
  await import("@/server/notification/parent-warnings");
const { resetClock, setClock } = await import("@/server/lib/clock");

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const signInAs = (userId: string | null) => {
  mockedAuth.mockResolvedValue(userId ? { user: { id: userId } } : null);
};

async function texts(): Promise<string[]> {
  // The page returns <>{header}{list}</> (§8.2.12): the list is last.
  const page = (await NotificationsPage()) as {
    props: { children: { props: NoticeListProps }[] };
  };
  const list = page.props.children.at(-1);
  return list?.props.notices.map((notice) => notice.text) ?? [];
}

/** A consented Main Parent named Robin, a Sub Parent named Sam, and a child Otterpop. */
async function family() {
  const main = await insertConsentedMainParent();
  const sub = await insertParent({
    parentRole: "sub",
    familyId: new ObjectId(main.familyId),
  });
  const users = getDb().collection("users");
  await users.updateOne(
    { _id: new ObjectId(main.userId) },
    { $set: { name: "Robin" } },
  );
  await users.updateOne(
    { _id: new ObjectId(sub.userId) },
    { $set: { name: "Sam" } },
  );
  const childId = await insertChild(main.familyId, { nickname: "Otterpop" });
  return { main, sub, childId };
}

let tick = 0;
/** Saves notices one second apart, so newest first has one order. */
async function notify(
  recipientId: string,
  notice: Parameters<typeof createParentNoticeInTx>[2],
) {
  tick += 1;
  setClock(() => new Date(Date.UTC(2026, 11, 1, 12, 0, tick)));
  await withTransaction((tx) =>
    createParentNoticeInTx(tx, recipientId, notice),
  );
}

beforeEach(async () => {
  await resetDatabase();
  tick = 0;
});
afterEach(() => {
  resetClock();
  mockedAuth.mockReset();
});

describe("/parent/notifications", () => {
  it("shows a stored warning without kind, and one with it, as the false-report warning", async () => {
    const { main } = await family();
    await getDb()
      .collection("parentWarnings")
      .insertOne({
        recipientId: new ObjectId(main.userId),
        createdAt: new Date("2026-11-01T00:00:00Z"),
      });
    await withTransaction((tx) =>
      createParentWarningInTx(tx, new ObjectId(main.userId)),
    );
    signInAs(main.userId);
    const warning =
      "False reports are not allowed and may lead to your account being suspended.";
    expect(await texts()).toEqual([warning, warning]);
  });

  it("shows a child's reinstatement with the nickname read now and the reason", async () => {
    const { main, childId } = await family();
    await notify(main.userId, {
      kind: "account-reinstated",
      childId,
      reason: "suspension-in-error",
    });
    signInAs(main.userId);
    expect(await texts()).toEqual([
      "Otterpop's account is active again. Reason: Suspension in error.",
    ]);
  });

  it("a Sub Parent's reinstatement: Your account to the Sub Parent, the name to the Main Parent", async () => {
    const { main, sub } = await family();
    for (const recipient of [main.userId, sub.userId]) {
      await notify(recipient, {
        kind: "account-reinstated",
        subjectParentId: sub.userId,
        reason: "other",
      });
    }
    signInAs(sub.userId);
    expect(await texts()).toEqual([
      "Your account is active again. Reason: Other.",
    ]);
    signInAs(main.userId);
    expect(await texts()).toEqual([
      "Sam's account is active again. Reason: Other.",
    ]);
  });

  it("a Main Parent's reinstatement names the accounts suspended with it, and those that stay suspended", async () => {
    const { main, sub } = await family();
    for (const recipient of [main.userId, sub.userId]) {
      await notify(recipient, {
        kind: "account-reinstated",
        subjectParentId: main.userId,
        reason: "resolved-with-parent",
        othersStaySuspended: true,
      });
    }
    signInAs(main.userId);
    expect(await texts()).toEqual([
      "Your account is active again, and so are the family accounts suspended with it. Any account with a suspension of its own stays suspended. Reason: Issue resolved with the parent.",
    ]);
    signInAs(sub.userId);
    expect(await texts()).toEqual([
      "Robin's account is active again, and so are the family accounts suspended with it. Any account with a suspension of its own stays suspended. Reason: Issue resolved with the parent.",
    ]);
  });

  it("shows newest first, and never another family's notices or another family's child", async () => {
    const { main, childId } = await family();
    const other = await family();
    await notify(main.userId, {
      kind: "account-reinstated",
      childId,
      reason: "other",
    });
    await notify(other.main.userId, {
      kind: "account-reinstated",
      childId: other.childId,
      reason: "other",
    });
    // A notice naming another family's child shows nothing about that child.
    await notify(main.userId, {
      kind: "account-reinstated",
      childId: other.childId,
      reason: "other",
    });
    await notify(main.userId, {
      kind: "account-reinstated",
      subjectParentId: main.userId,
      reason: "other",
    });
    signInAs(main.userId);
    expect(await texts()).toEqual([
      "Your account is active again, and so are the family accounts suspended with it. Reason: Other.",
      "Otterpop's account is active again. Reason: Other.",
    ]);
  });

  it("authorization: no session goes to sign-in; a child or an admin gets the 404", async () => {
    await family();
    signInAs(null);
    await expect(NotificationsPage()).rejects.toMatchObject({
      digest: expect.stringContaining("/sign-in") as unknown,
    });
    for (const role of ["child", "admin"] as const) {
      signInAs((await insertUserWithRole(role)).userId);
      await expect(NotificationsPage()).rejects.toMatchObject({
        digest: expect.stringMatching(/;404$/) as unknown,
      });
    }
  });
});
