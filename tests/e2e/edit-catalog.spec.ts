import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  closeE2eDb,
  e2eDb,
  signInParent,
  signInWithRole,
} from "./session-fixture";

test.afterAll(closeE2eDb);

async function draft() {
  const id = randomUUID();
  await (
    await e2eDb()
  )
    .collection<{ _id: string } & import("mongodb").Document>("books")
    .insertOne({
      _id: id,
      matchKey: id,
      title: "Draft for editor",
      author: "A. Writer",
      year: 2001,
      status: "draft",
      createdAt: new Date(),
      genres: ["fantasy"],
      moods: ["calm"],
      format: "picture book",
      length: "quick read",
      ageMin: 6,
      ageMax: 8,
      readingChallenge: "reading independently",
    });
  return id;
}

for (const width of [320, 1280]) {
  test(`catalog editor saves and publishes at ${width}px`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    const id = await draft();
    await signInWithRole(context, "admin");
    await page.goto(`/admin/catalog/${id}`);
    await expect(
      page.getByRole("heading", { name: "Edit a catalog book" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to Catalog" }),
    ).toHaveAttribute("href", "/admin/catalog");
    await expect(page.getByLabel("This book has no ISBN")).toBeChecked();
    await page.getByLabel("Title").fill(`Updated editor book ${width}`);
    await page.getByLabel("Title").press("Enter");
    await expect(page.getByRole("status")).toHaveText("Book saved.");
    await expect(page.getByText("Status: Draft")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Title")).toHaveValue(
      `Updated editor book ${width}`,
    );
    await expect(page.getByText("Status: Draft")).toBeVisible();
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("status")).toHaveText("Book published.");
    await expect(page.getByText("Status: Active")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish" })).toHaveCount(0);
    expect(
      await page.locator("html").evaluate((html) => html.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.getByLabel("calm", { exact: true }).uncheck();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "Return to draft?" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText("Status: Active")).toBeVisible();
  });
}

test("the catalog editor rejects non-admins and signed-out visitors", async ({
  context,
  page,
}) => {
  const id = await draft();
  const path = `/admin/catalog/${id}`;
  for (const role of ["parent", "child"] as const) {
    await context.clearCookies();
    if (role === "parent")
      await signInParent(context, {
        parentRole: "main",
        consentConfirmed: true,
      });
    else await signInWithRole(context, role);
    expect((await page.goto(path))?.status()).toBe(403);
  }
  await context.clearCookies();
  await page.goto(path);
  await expect(page).toHaveURL(/\/sign-in/);
});
