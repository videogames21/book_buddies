import { expect, test, type Page } from "@playwright/test";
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

/** Longer than the interval at which an open page reads again. */
const LIVE = { timeout: 15_000 };

const finishPopup = (page: Page) =>
  page.getByRole("dialog", { name: "Confirm finished" });

async function openBook(page: Page) {
  await page.getByRole("button", { name: /Moon Garden/ }).click();
  return page.getByRole("dialog", { name: "Selected book" });
}

async function moveTo(page: Page, shelf: string) {
  const book = await openBook(page);
  await book.getByRole("button", { name: "Move", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Move where?" })
    .getByRole("button", { name: shelf, exact: true })
    .click();
}

async function retractTo(page: Page, shelf: string) {
  await moveTo(page, shelf);
  const retraction = page.getByRole("dialog", { name: "Take off Finished" });
  await retraction
    .getByRole("button", { name: "Yes, move it", exact: true })
    .click();
  await expect(retraction).toHaveCount(0);
}

async function finishAndAcknowledge(page: Page) {
  await moveTo(page, "Finished");
  const message = page.getByRole("dialog", { name: "Message" });
  await expect(message).toContainText(
    "Ask a parent to confirm that you finished reading this book.",
  );
  await message.getByRole("button", { name: "OK" }).click();
}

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
    const unrated = await openBook(childPage);
    await expect(
      unrated.getByRole("button", { name: "Rate", exact: true }),
    ).toHaveCount(0);
    await unrated.getByRole("button", { name: "Close" }).click();

    await page.goto("/parent");
    const request = page.getByRole("link", { name: "Starfish: Moon Garden" });
    await expect(request).toHaveCount(0);
    await finishAndAcknowledge(childPage);
    // The open home page picks up each move without a reload.
    await expect(request).toBeVisible(LIVE);
    await retractTo(childPage, "Reading Now");
    await expect(request).toHaveCount(0, LIVE);
    await finishAndAcknowledge(childPage);

    await request.click(LIVE);
    await finishPopup(page)
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
    const note = page.getByLabel("Note (optional)");
    // Nothing is confirmed yet, so leaving this step cancels.
    await expect(
      finishPopup(page).getByRole("button", { name: "Cancel" }),
    ).toBeVisible();
    await note.fill("   ");
    await expect(
      page.getByRole("button", { name: "Skip note", exact: true }),
    ).toBeEnabled();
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
    // The child's open shelf picks up the confirmation without a reload.
    await expect(
      childPage.getByRole("button", { name: "Moon Garden, Finished" }),
    ).toBeVisible(LIVE);
    await finishPopup(page).getByRole("button", { name: "Done" }).click();
    await expect(finishPopup(page)).toHaveCount(0);
    await expect(page).toHaveURL(`/parent/children/${childId}/shelf`);
    const mark = page.getByRole("img", { name: "Finish confirmed" });
    await expect(mark).toHaveText("✓");
    await expect(mark).toHaveCSS("color", "rgb(255, 254, 249)");

    const confirmed = await openBook(childPage);
    await expect(
      childPage.getByText("More stories about the moon"),
    ).toHaveCount(0);
    await confirmed.getByRole("button", { name: "Rate", exact: true }).click();
    await childPage
      .getByRole("button", { name: "Loved it", exact: true })
      .click();
    await expect(childPage.getByRole("status")).toHaveText("Thanks, Starfish!");
    expect(
      await db.collection("ratings").findOne({ childId, bookId }),
    ).toMatchObject({
      value: "lovedIt",
    });
    await childPage.getByRole("button", { name: "Done" }).click();
    // A rated book's checkmark becomes a gold star, on the parent's open shelf too.
    const gold = "rgb(255, 201, 60)";
    await expect(
      childPage.getByRole("img", { name: "Finished, Rated" }),
    ).toHaveCSS("color", gold, LIVE);
    await expect(
      page.getByRole("img", { name: "Finish confirmed, Rated" }),
    ).toHaveCSS("color", gold, LIVE);
    await expect(
      page.getByRole("img", { name: "Finish confirmed, Rated" }),
    ).toHaveText("★");

    await page.goto("/parent");
    await expect(
      page.getByRole("heading", { name: "Books to confirm" }),
    ).toHaveCount(0);
  } finally {
    await childContext.close();
  }
});

test("Cancel on the note step confirms nothing, and Skip note confirms without one", async ({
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
  const path = `/parent/children/${childId}/shelf?finish=${bookId}`;
  const confirmations = () =>
    db.collection("finishConfirmations").countDocuments({ childId, bookId });
  const openNoteStep = async () => {
    await page.goto(path);
    await finishPopup(page)
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
  };

  await openNoteStep();
  await finishPopup(page).getByRole("button", { name: "Cancel" }).click();
  await expect(finishPopup(page)).toHaveCount(0);
  expect(await confirmations()).toBe(0);

  await openNoteStep();
  await page.getByRole("button", { name: "Skip note", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Finished confirmed. Your child can now rate this book.",
  );
  await expect(
    finishPopup(page).getByRole("button", { name: "Done" }),
  ).toBeVisible();
  expect(await confirmations()).toBe(1);
  expect(
    await db.collection("parentNotes").countDocuments({ childId, bookId }),
  ).toBe(0);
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
    await page.goto(`/parent/children/${childId}/shelf?finish=${bookId}`);
    await finishPopup(page)
      .getByRole("button", { name: "Confirm finished", exact: true })
      .click();
    const note = page.getByLabel("Note (optional)");
    const draft = "More stories about the moon";
    await note.fill(draft);
    const attempt = page.locator('input[name="attemptId"]');
    const staleAttempt = await attempt.inputValue();

    const childPage = await childContext.newPage();
    await childPage.goto("/child/shelf");
    await retractTo(childPage, "Reading Now");
    await finishAndAcknowledge(childPage);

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
  await page.goto(`/parent/children/${childId}/shelf?finish=${bookId}`);
  await finishPopup(page)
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
  await expect(finishPopup(page).getByRole("alert")).toHaveText(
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
  await expect(finishPopup(otherTab).getByRole("alert")).toHaveText(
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
    await childPage.goto("/child/shelf");
    await finishAndAcknowledge(childPage);

    await page.goto("/parent");
    await page.getByRole("link", { name: "Starfish: Moon Garden" }).click();
    await page
      .getByRole("button", { name: "Not finished yet", exact: true })
      .click();
    await expect(finishPopup(page).getByRole("status")).toHaveText(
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
      "Whoops! Looks like you didn’t finish Moon Garden. It went back to where it was.";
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
    await page.goto(`/parent/children/${childId}/shelf?finish=${bookId}`);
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
    await openBook(childPage);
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

test("a removed book's note is edited from Removed confirmed books (3b, 4c)", async ({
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
  const removed = page.getByRole("dialog", { name: "Removed confirmed books" });
  const openRemoved = () =>
    page
      .getByRole("button", { name: "Removed confirmed books", exact: true })
      .click();
  await page.goto(`/parent/children/${childId}/shelf`);
  await openRemoved();
  await expect(removed).toContainText(
    "No removed books have a confirmed finish.",
  );
  await removed.getByRole("button", { name: "Close" }).click();

  await page.goto(`/parent/children/${childId}/shelf?finish=${bookId}`);
  await finishPopup(page)
    .getByRole("button", { name: "Confirm finished", exact: true })
    .click();
  await page.getByLabel("Note (optional)").fill("Loves moon stories");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await finishPopup(page).getByRole("button", { name: "Done" }).click();

  const book = await openBook(page);
  await book.getByRole("button", { name: "Remove from shelf" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Back to Reader’s shelf" }).click();
  await expect(
    page.getByText("Reader has no books on the shelf"),
  ).toBeVisible();

  await openRemoved();
  await removed
    .getByRole("button", { name: "Edit note for Moon Garden" })
    .click();
  const note = page.getByLabel("Your note about this book");
  await expect(note).toHaveValue("Loves moon stories");
  await note.fill("Try more space adventures");
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await expect(finishPopup(page).getByRole("status")).toHaveText("Saved");
  await finishPopup(page).getByRole("button", { name: "Close" }).click();
  await openRemoved();
  await removed
    .getByRole("button", { name: "Edit note for Moon Garden" })
    .click();
  await expect(note).toHaveValue("Try more space adventures");
  expect(
    await db.collection("shelfEntries").countDocuments({ childId, bookId }),
  ).toBe(0);
});

test("an unknown note save shows the saved note beside the typed one, each time (8a)", async ({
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
  await db.collection("finishConfirmations").insertOne({
    childId,
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt: new Date(),
  });
  await page.goto(`/parent/children/${childId}/shelf?finish=${bookId}`);
  const note = page.getByLabel("Your note about this book");
  await expect(note).toHaveValue("");

  // The save goes through, what is stored then changes, and the answer is replaced by
  // "unknown", so the typed and the saved text differ.
  let afterSave = async () => {
    await db
      .collection("parentNotes")
      .updateMany(
        { childId, bookId },
        { $set: { text: "Another saved note" } },
      );
  };
  await page.route("**/shelf**", async (route) => {
    const request = route.request();
    const type = request.headers()["content-type"] ?? "";
    if (request.method() !== "POST" || !type.startsWith("multipart/")) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const body = await response.text();
    const saved = '{"ok":true,"data":{"saved":true}}';
    expect(body).toContain(saved);
    await afterSave();
    await route.fulfill({
      response,
      body: body.replace(
        saved,
        '{"ok":false,"error":{"code":"OUTCOME_UNKNOWN","message":"Unknown outcome."}}',
      ),
    });
  });

  const popupNow = finishPopup(page);
  const save = page.getByRole("button", { name: "Save note", exact: true });
  await note.fill("What I typed");
  await save.click();
  await expect(popupNow.getByRole("alert")).toHaveText("Unknown outcome.");
  await expect(popupNow.getByRole("status")).toHaveText(
    "The note saved now:Another saved note",
  );
  await expect(note).toHaveValue("What I typed");

  afterSave = async () => {
    await db.collection("parentNotes").deleteMany({ childId, bookId });
  };
  await save.click();
  await expect(popupNow.getByRole("status")).toHaveText(
    "There's no saved note now.",
  );
  await expect(note).toHaveValue("What I typed");
});
