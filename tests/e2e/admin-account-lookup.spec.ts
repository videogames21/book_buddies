import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { expect, test, type Page, type Request } from "@playwright/test";
import { closeE2eDb, e2eDb, signInWithRole } from "./session-fixture";

// UC-ADM-reinstate-account step 1, the account lookup, end to end (review of #218): the
// query travels in a POST body and never in a URL, and every admin page has Sign out
// (§8.2.12). No suspension is needed to look an account up. Invented data only.

test.afterAll(async () => {
  await closeE2eDb();
});

/** A Main Parent with an invented name and email, and no children. */
async function insertNamedParent() {
  const db = await e2eDb();
  const userId = new ObjectId();
  const suffix = randomUUID().slice(0, 8);
  const name = `Lookup Parent ${suffix}`;
  const email = `lookup-${suffix}@example.test`;
  await db.collection("users").insertOne({
    _id: userId,
    role: "parent",
    parentRole: "main",
    familyId: new ObjectId(),
    email,
    name,
  });
  return { userId: userId.toHexString(), name, email };
}

/** Every request URL the page sends while `act` runs, and each request's method. */
async function requestsDuring(page: Page, act: () => Promise<void>) {
  const sent: { url: string; method: string; body: string }[] = [];
  const record = (request: Request) => {
    sent.push({
      url: request.url(),
      method: request.method(),
      body: request.postData() ?? "",
    });
  };
  page.on("request", record);
  await act();
  page.off("request", record);
  return sent;
}

test("step 1: a search by email or full name keeps the query out of every URL", async ({
  page,
  context,
}) => {
  const parent = await insertNamedParent();
  await signInWithRole(context, "admin");
  await page.goto("/admin/accounts");
  const box = page.getByLabel(
    "Account reference, or a parent's email, username or full name",
  );

  for (const query of [parent.email, parent.name.toUpperCase()]) {
    const sent = await requestsDuring(page, async () => {
      await box.fill(query);
      await page.getByRole("button", { name: "Find" }).click();
      await expect(
        page.getByRole("link", { name: `Main Parent: ${parent.name}` }),
      ).toBeVisible();
    });

    expect(new URL(page.url()).pathname).toBe("/admin/accounts");
    expect(new URL(page.url()).search).toBe("");
    for (const request of sent) {
      expect(decodeURIComponent(request.url)).not.toContain(query);
      expect(decodeURIComponent(request.url).toLowerCase()).not.toContain(
        parent.email,
      );
    }
    // The query went to the server, in a POST body.
    expect(
      sent.some(
        (request) => request.method === "POST" && request.body.includes(query),
      ),
    ).toBe(true);
  }
});

test("1a: no match says No account matches, still with nothing in the URL", async ({
  page,
  context,
}) => {
  await signInWithRole(context, "admin");
  await page.goto("/admin/accounts");
  await page
    .getByLabel("Account reference, or a parent's email, username or full name")
    .fill("nobody-here@example.test");
  await page.getByRole("button", { name: "Find" }).click();
  await expect(page.getByText("No account matches.")).toBeVisible();
  expect(page.url()).not.toContain("nobody-here");
});

test("§8.2.12: the lookup and the account page show Sign out, which ends the admin's session", async ({
  page,
  context,
}) => {
  const parent = await insertNamedParent();
  await signInWithRole(context, "admin");
  await page.goto("/admin/accounts");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await page
    .getByLabel("Account reference, or a parent's email, username or full name")
    .fill(parent.email);
  await page.getByRole("button", { name: "Find" }).click();
  await page.getByRole("link", { name: `Main Parent: ${parent.name}` }).click();
  await expect(page).toHaveURL(`/admin/accounts/parent/${parent.userId}`);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto("/admin/accounts");
  await expect(page).toHaveURL(/\/sign-in/);
});
