import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import {
  closeE2eDb,
  e2eDb,
  signInChild,
  signInWithRole,
} from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

test.afterAll(closeE2eDb);

test("a reported book disappears from the child's shelf after a confirmed admin block", async ({
  browser,
  context,
  page,
}) => {
  const title = "Paper Planets";
  const bookId = await addBook(title);
  const childContext = await browser.newContext();
  try {
    const { childId } = await signInChild(childContext);
    await shelve(childId, bookId, "readingNow");
    await (await e2eDb()).collection("bookReports").insertOne({
      bookId,
      childId,
      reportedByUserId: new ObjectId(),
      reason: "other",
      comment: "Private report comment",
      status: "open",
      reportedAt: new Date(),
    });
    const child = await childContext.newPage();
    await child.goto("/child/shelf");
    await expect(child.getByRole("button", { name: title })).toBeVisible();

    await signInWithRole(context, "admin");
    await page.goto("/admin/reports");
    await page.getByRole("link", { name: title }).click();
    await expect(page.getByText("Private report comment")).toHaveCount(0);
    await expect(page.getByText(/1 shelf entries/)).toBeVisible();
    const block = page.getByRole("button", { name: "Block book", exact: true });
    await page.getByLabel("Reason").selectOption("content concern");
    const form = page.locator("form").filter({ has: block });
    await form.getByLabel("Confirm this decision").check();
    await block.click();
    await expect(page).toHaveURL(/\/admin\/reports\?decision=blocked$/);
    await expect(page.getByRole("status")).toHaveText("Book blocked.");
    await expect(page.getByRole("link", { name: title })).toHaveCount(0);

    await child.reload();
    await expect(child).toHaveURL(/\/child\/shelf$/);
    await expect(child.getByRole("button", { name: title })).toHaveCount(0);
  } finally {
    await childContext.close();
  }
});

// §8.2.12's named exception for the reported-book page (design/adm.md, Screens, Admin
// page navigation): each entry screen has its own fixed back target, and its back link
// and every Cancel go there (#216).
test("the reported-book page goes back to the screen it was opened from: the Catalog or Reported books", async ({
  context,
  page,
}) => {
  const title = "Lantern Lake";
  const bookId = await addBook(title);
  await (await e2eDb()).collection("bookReports").insertOne({
    bookId,
    childId: randomUUID(),
    reportedByUserId: new ObjectId(),
    reason: "other",
    status: "open",
    reportedAt: new Date(),
  });
  await signInWithRole(context, "admin");

  const screens = [
    {
      open: async () => {
        await page.goto("/admin/catalog");
        await page
          .getByRole("row", { name: new RegExp(title) })
          .getByRole("link", { name: "Block book" })
          .click();
      },
      back: "Back to Catalog",
      target: /\/admin\/catalog$/,
    },
    {
      open: async () => {
        await page.goto("/admin/reports");
        await page.getByRole("link", { name: title }).click();
      },
      back: "Back to reported books",
      target: /\/admin\/reports$/,
    },
  ];
  for (const { open, back, target } of screens) {
    await open();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("link", { name: back }).click();
    await expect(page).toHaveURL(target);

    await open();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    const cancels = page.getByRole("link", { name: "Cancel" });
    expect(await cancels.count()).toBeGreaterThan(0);
    for (const cancel of await cancels.all()) {
      await expect(cancel).toHaveAttribute("href", target);
    }
    await cancels.first().click();
    await expect(page).toHaveURL(target);
  }
});
