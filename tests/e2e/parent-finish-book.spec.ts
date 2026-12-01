import { expect, test } from "@playwright/test";
import {
  closeE2eDb,
  e2eDb,
  signInChild,
  signInParent,
} from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

test.afterAll(closeE2eDb);

test("a parent confirms a Finished book and the child can then rate it", async ({
  browser,
  context,
  page,
}) => {
  const { familyId } = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const childContext = await browser.newContext();
  try {
    const { childId } = await signInChild(childContext);
    const db = await e2eDb();
    await db
      .collection<{ _id: string }>("children")
      .updateOne({ _id: childId }, { $set: { familyId } });
    const bookId = await addBook("Moon Garden");
    await shelve(childId, bookId, "finished");
    const childPage = await childContext.newPage();
    await childPage.goto("/child/shelf");
    await childPage.getByRole("button", { name: "Moon Garden" }).click();
    await expect(
      childPage.getByRole("link", { name: "Rate", exact: true }),
    ).toHaveCount(0);

    await page.goto("/parent");
    await page.getByRole("link", { name: "Starfish: Moon Garden" }).click();
    await page
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
    const note = page.getByLabel("Note (optional)");
    await note.fill("x".repeat(251));
    await expect(
      page.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await note.fill("More stories about the moon");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText("Finished confirmed. Your child can now rate this book."),
    ).toBeVisible();
    expect(
      await db.collection("parentNotes").findOne({ childId, bookId }),
    ).toMatchObject({
      text: "More stories about the moon",
    });
    await page.goto("/parent");
    await expect(
      page.getByRole("heading", { name: "Books to confirm" }),
    ).toHaveCount(0);

    await childPage.reload();
    await childPage.getByRole("button", { name: "Moon Garden" }).click();
    await expect(
      childPage.getByRole("link", { name: "Rate", exact: true }),
    ).toBeVisible();
    await expect(
      childPage.getByText("More stories about the moon"),
    ).toHaveCount(0);
  } finally {
    await childContext.close();
  }
});
