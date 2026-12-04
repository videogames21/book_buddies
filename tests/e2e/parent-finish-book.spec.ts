import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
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

test("a stale finish form refreshes to the new request and keeps the parent's note", async ({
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
    await page.goto(`/parent/children/${childId}/shelf/${bookId}/finish`);
    await page
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
    const note = page.getByLabel("Note (optional)");
    const draft = "More stories about the moon";
    await note.fill(draft);
    const attempt = page.locator('input[name="attemptId"]');
    const staleAttempt = await attempt.inputValue();

    const childPage = await childContext.newPage();
    const moveUrl = `/child/shelf/${bookId}/move`;
    await childPage.goto(moveUrl);
    await childPage
      .getByRole("button", { name: "Reading Now", exact: true })
      .click();
    await childPage
      .getByRole("button", { name: "Retract completion", exact: true })
      .click();
    await childPage.waitForURL("**/child/shelf");
    await childPage.goto(moveUrl);
    await childPage
      .getByRole("button", { name: "Finished", exact: true })
      .click();
    await childPage.waitForURL("**/child/shelf?move=awaiting-parent");

    const save = page.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await expect(attempt).not.toHaveValue(staleAttempt);
    await expect(note).toHaveValue(draft);
    await expect(note).toBeEditable();
    await expect(save).toBeEnabled();
    expect(
      await db
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(0);

    await save.click();
    await expect(page.getByRole("status")).toHaveText(
      "Finished confirmed. Your child can now rate this book.",
    );
    expect(
      await db.collection("parentNotes").findOne({ childId, bookId }),
    ).toMatchObject({ text: draft });
  } finally {
    await childContext.close();
  }
});

test("a failed save stays retryable and a losing tab keeps its unsaved note", async ({
  context,
  page,
}) => {
  const { familyId } = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const db = await e2eDb();
  const childId = randomUUID();
  await db
    .collection<{ _id: string; [field: string]: unknown }>("children")
    .insertOne({
      _id: childId,
      familyId,
      nickname: "Reader",
      avatar: "1-1",
      createdAt: new Date(),
    });
  const bookId = await addBook("Moon Garden");
  await shelve(childId, bookId, "finished");
  await page.goto(`/parent/children/${childId}/shelf/${bookId}/finish`);
  await page
    .getByRole("button", { name: "Confirm finished", exact: true })
    .click();
  const otherTab = await context.newPage();
  await otherTab.goto(page.url());
  await otherTab
    .getByRole("button", { name: "Confirm finished", exact: true })
    .click();
  await otherTab.getByLabel("Note (optional)").fill("An unsaved second note");
  const attemptId = new ObjectId(
    await page.locator('input[name="attemptId"]').inputValue(),
  );
  await db.collection("finishConfirmations").insertOne({
    _id: attemptId,
    childId: randomUUID(),
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt: new Date(),
  });
  const note = page.getByLabel("Note (optional)");
  await note.fill("A retryable note");
  const save = page.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "We couldn't save that. Nothing was saved.",
  );
  await expect(note).toHaveValue("A retryable note");
  await expect(note).toBeEditable();
  await db.collection("finishConfirmations").deleteOne({ _id: attemptId });
  await save.click();
  await expect(page.getByRole("status")).toHaveText(
    "Finished confirmed. Your child can now rate this book.",
  );
  expect(
    await db.collection("parentNotes").findOne({ childId, bookId }),
  ).toMatchObject({
    text: "A retryable note",
  });
  await otherTab.getByRole("button", { name: "Save", exact: true }).click();
  await expect(otherTab.getByRole("main").getByRole("alert")).toHaveText(
    "This book's finish was already confirmed.",
  );
  const unsaved = otherTab.getByLabel("Your note wasn't saved");
  await expect(unsaved).toHaveValue("An unsaved second note");
  await expect(unsaved).not.toBeEditable();
  await expect(
    otherTab.getByRole("button", { name: "Save", exact: true }),
  ).toHaveCount(0);
});

test("Not finished yet moves the book back and the child sees the notice until OK", async ({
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
    await shelve(childId, bookId, "wantToRead");
    const childPage = await childContext.newPage();
    await childPage.goto(`/child/shelf/${bookId}/move`);
    await childPage
      .getByRole("button", { name: "Finished", exact: true })
      .click();
    await childPage.waitForURL("**/child/shelf?move=awaiting-parent");

    await page.goto("/parent");
    await page.getByRole("link", { name: "Starfish: Moon Garden" }).click();
    await page
      .getByRole("button", { name: "Not finished yet", exact: true })
      .click();
    await expect(page.getByRole("status")).toHaveText(
      "Saved. The book went back on your child's shelf, and they'll see a note about it.",
    );
    await expect(page.getByLabel("Note (optional)")).toHaveCount(0);
    expect(
      await db.collection("shelfEntries").findOne({ childId, bookId }),
    ).toMatchObject({ category: "wantToRead" });
    expect(
      await db.collection("finishConfirmations").countDocuments({ childId }),
    ).toBe(0);
    await page.goto("/parent");
    await expect(
      page.getByRole("link", { name: "Starfish: Moon Garden" }),
    ).toHaveCount(0);

    const notice =
      "Whoops! Looks like you didn’t finish your book. It went back to where it was.";
    await childPage.goto("/child/shelf");
    await expect(childPage.getByText(notice)).toBeVisible();
    await childPage.reload();
    await expect(childPage.getByText(notice)).toBeVisible();
    await childPage.getByRole("button", { name: "OK", exact: true }).click();
    await expect(childPage.getByText(notice)).toHaveCount(0);
    await childPage.reload();
    await expect(childPage.getByText(notice)).toHaveCount(0);
  } finally {
    await childContext.close();
  }
});

test("Edit note changes and clears a confirmed book's note, and the child never sees it", async ({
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
    await page.goto(`/parent/children/${childId}/shelf/${bookId}/finish`);
    await page
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
    await page.getByLabel("Note (optional)").fill("Loves moon stories");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Finished confirmed. Your child can now rate this book.",
    );

    await page.reload();
    const note = page.getByLabel("Your note about this book");
    await expect(note).toHaveValue("Loves moon stories");
    const save = page.getByRole("button", { name: "Save note", exact: true });
    await note.fill("x".repeat(251));
    await expect(save).toBeDisabled();
    await expect(note).toHaveValue("x".repeat(251));
    await note.fill("Try more space adventures");
    await save.click();
    await expect(page.getByRole("status")).toHaveText("Saved");
    await page.reload();
    await expect(note).toHaveValue("Try more space adventures");
    expect(
      await db.collection("parentNotes").countDocuments({ childId, bookId }),
    ).toBe(1);

    const childPage = await childContext.newPage();
    await childPage.goto("/child/shelf");
    await childPage.getByRole("button", { name: "Moon Garden" }).click();
    await expect(childPage.getByText("Try more space adventures")).toHaveCount(
      0,
    );

    await note.fill("");
    await save.click();
    await expect(page.getByRole("status")).toHaveText("Saved");
    expect(
      await db.collection("parentNotes").countDocuments({ childId, bookId }),
    ).toBe(0);
    expect(
      await db
        .collection("finishConfirmations")
        .countDocuments({ childId, bookId }),
    ).toBe(1);
  } finally {
    await childContext.close();
  }
});
