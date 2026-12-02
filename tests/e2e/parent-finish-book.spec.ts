import { expect, test } from "@playwright/test";
import {
  closeE2eDb,
  e2eDb,
  signInChild,
  signInParent,
} from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

test.afterAll(closeE2eDb);

test("the child moves a book, the parent confirms it, and the child rates it", async ({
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
    await shelve(childId, bookId, "readingNow");
    const childPage = await childContext.newPage();
    await childPage.goto("/child/shelf");
    await childPage.getByRole("button", { name: "Moon Garden" }).click();
    await expect(
      childPage.getByRole("link", { name: "Rate", exact: true }),
    ).toHaveCount(0);
    await childPage.getByRole("link", { name: "Move", exact: true }).click();
    await childPage
      .getByRole("button", { name: "Finished", exact: true })
      .click();
    await expect(
      childPage.getByText(
        "Ask a parent to confirm that you finished reading this book.",
      ),
    ).toBeVisible();

    await page.goto("/parent");
    const request = page.getByRole("link", { name: "Starfish: Moon Garden" });
    await expect(request).toBeVisible();

    await childPage.getByRole("button", { name: "Moon Garden" }).click();
    await childPage.getByRole("link", { name: "Move", exact: true }).click();
    await childPage
      .getByRole("button", { name: "Reading Now", exact: true })
      .click();
    await childPage
      .getByRole("button", { name: "Retract completion", exact: true })
      .click();
    await childPage.waitForURL("**/child/shelf");
    await page.reload();
    await expect(request).toHaveCount(0);

    await childPage.getByRole("button", { name: "Moon Garden" }).click();
    await childPage.getByRole("link", { name: "Move", exact: true }).click();
    await childPage
      .getByRole("button", { name: "Finished", exact: true })
      .click();
    await childPage.waitForURL("**/child/shelf?move=awaiting-parent");
    await page.reload();
    await request.click();
    await page
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
    const note = page.getByLabel("Note (optional)");
    await note.fill("x".repeat(250));
    await expect(
      page.getByRole("button", { name: "Save", exact: true }),
    ).toBeEnabled();
    await expect(page.getByText("250 of 250 characters")).toBeVisible();
    await note.fill("x".repeat(251));
    await expect(
      page.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await expect(note).toHaveValue("x".repeat(251));
    await expect(page.getByText("251 of 250 characters")).toBeVisible();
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
    await page.goto(`/parent/children/${childId}/shelf`);
    await expect(
      page.getByRole("img", { name: "Finish confirmed" }),
    ).toBeVisible();

    await childPage.reload();
    await childPage.getByRole("button", { name: "Moon Garden" }).click();
    await expect(
      childPage.getByRole("link", { name: "Rate", exact: true }),
    ).toBeVisible();
    await expect(
      childPage.getByText("More stories about the moon"),
    ).toHaveCount(0);
    await childPage.getByRole("link", { name: "Rate", exact: true }).click();
    await childPage
      .getByRole("button", { name: "Loved it", exact: true })
      .click();
    await expect(childPage.getByRole("status")).toHaveText("Thanks, Starfish!");
    expect(
      await db.collection("ratings").findOne({ childId, bookId }),
    ).toMatchObject({
      value: "lovedIt",
    });
  } finally {
    await childContext.close();
  }
});

test("a failed save preserves the note text without saving", async ({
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
    const bookId = await addBook("The Note That Stayed");
    await shelve(childId, bookId, "finished");
    const finishPath = `/parent/children/${childId}/shelf/${bookId}/finish`;
    await page.goto(finishPath);
    await page
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
    const note = page.getByLabel("Note (optional)");
    const noteText = "Keep this exact note after the failed save";
    await note.fill(noteText);
    await page.waitForLoadState("networkidle");
    await page.route(`**${finishPath}`, (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );

    await page.getByRole("button", { name: "Save", exact: true }).click();

    await expect(page.getByRole("alert")).toBeVisible();
    await expect(note).toHaveValue(noteText);
    expect(
      await db
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(0);
    expect(
      await db.collection("parentNotes").countDocuments({ childId, bookId }),
    ).toBe(0);
  } finally {
    await childContext.close();
  }
});
