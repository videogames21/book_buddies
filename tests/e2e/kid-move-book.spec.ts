import { expect, test, type Page } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { closeE2eDb, e2eDb, signInChild } from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

// UC-SHLF-kid-move-book in the browser (design/shlf.md, Tests). Invented data only.
test.afterAll(closeE2eDb);

const MOVE_PAGE_TITLE = "Move a book · BookBuddies";

async function childWithShelf(
  context: Parameters<typeof signInChild>[0],
  title = "Moon Garden",
  category = "readingNow",
) {
  const child = await signInChild(context);
  const db = await e2eDb();
  const doc = await db
    .collection<{ _id: string; familyId: ObjectId }>("children")
    .findOne({ _id: child.childId });
  const at = new Date();
  await db.collection("consentRecords").insertOne({
    familyId: doc?.familyId,
    parentUserId: new ObjectId(),
    noticeVersion: "e2e",
    method: "email-plus",
    acknowledgedAt: at,
    confirmBy: new Date(at.getTime() + 14 * 24 * 60 * 60 * 1000),
    confirmationTokenHash: createHash("sha256")
      .update(randomBytes(32))
      .digest("hex"),
    confirmedAt: at,
  });
  const bookId = await addBook(title);
  await shelve(child.childId, bookId, category);
  return { ...child, familyId: String(doc?.familyId), bookId };
}

const choice = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });

async function openMoveFromShelf(page: Page, title: string) {
  await page.goto("/child/shelf");
  // A confirmed book also exposes its Finished icon in the button's accessible name.
  await page.getByRole("button", { name: title }).click();
  await page
    .getByRole("complementary", { name: "Selected book" })
    .getByRole("link", { name: "Move", exact: true })
    .click();
  await expect(page).toHaveTitle(MOVE_PAGE_TITLE);
}

async function persistedState(childId: string, bookId: string) {
  const db = await e2eDb();
  return Promise.all([
    db.collection("shelfEntries").findOne({ childId, bookId }),
    db.collection<{ _id: string }>("children").findOne({ _id: childId }),
    db.collection("consentRecords").findOne({}),
    db.collection("ratings").find({ childId, bookId }).toArray(),
    db.collection("finishConfirmations").find({ childId, bookId }).toArray(),
  ]);
}

test("main flow: category selection, keyboard, ordering, Cancel and same-category no-op", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await shelve(childId, await addBook("Star Map"), "maybeLater");
  await openMoveFromShelf(page, "Moon Garden");

  for (const label of [
    "Reading Now",
    "Want to Read",
    "Maybe Later",
    "Finished",
  ]) {
    await expect(choice(page, label)).toBeVisible();
    const box = await choice(page, label).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await expect(choice(page, "Reading Now")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(choice(page, "Want to Read")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(choice(page, "Reading Now")).toContainText("Current");
  await expect(page.getByRole("main")).not.toContainText(
    /streak|score|points|\d+\s+books/i,
  );

  await choice(page, "Maybe Later").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/child\/shelf$/);
  const maybeLater = page
    .getByRole("heading", { name: "Maybe Later", exact: true })
    .locator("..");
  await expect(maybeLater.getByRole("button")).toHaveText([
    "Moon Garden",
    "Star Map",
  ]);
  expect((await persistedState(childId, bookId))[0]).toMatchObject({
    category: "maybeLater",
    writeVersion: 1,
  });

  const beforeCancel = await persistedState(childId, bookId);
  await openMoveFromShelf(page, "Moon Garden");
  await page.getByRole("link", { name: "Cancel", exact: true }).click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
  expect(await persistedState(childId, bookId)).toEqual(beforeCancel);

  await openMoveFromShelf(page, "Moon Garden");
  await choice(page, "Maybe Later").click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
  expect(await persistedState(childId, bookId)).toEqual(beforeCancel);
});

test("an opaque Catalog ID round-trips through the shelf URL and the move action", async ({
  page,
  context,
}) => {
  const child = await childWithShelf(context);
  const bookId = "catalog / one:?#%";
  await addBook("An Exact ID", { _id: bookId });
  await shelve(child.childId, bookId, "finished");

  await openMoveFromShelf(page, "An Exact ID");
  expect(new URL(page.url()).pathname).toBe(
    `/child/shelf/${encodeURIComponent(bookId)}/move`,
  );
  await expect(
    page.getByRole("heading", { name: "An Exact ID", exact: true }),
  ).toBeVisible();
  await choice(page, "Maybe Later").click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await choice(page, "Retract completion").click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
  const db = await e2eDb();
  expect(
    await db
      .collection("shelfEntries")
      .findOne({ childId: child.childId, bookId }),
  ).toMatchObject({ category: "maybeLater", writeVersion: 1 });
  expect(
    await db
      .collection<{ _id: string }>("books")
      .countDocuments({ _id: bookId }),
  ).toBe(1);
});

test("leaving unconfirmed Finished requires a second explicit choice, with no prompt write", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(
    context,
    "Moon Garden",
    "finished",
  );
  const db = await e2eDb();
  await db
    .collection("shelfEntries")
    .updateOne(
      { childId, bookId },
      { $set: { previousCategory: "wantToRead" } },
    );
  await openMoveFromShelf(page, "Moon Garden");
  const before = await persistedState(childId, bookId);

  await choice(page, "Maybe Later").click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Your parent hasn't confirmed this yet. Do you want to retract your completion?",
  );
  await expect(page.getByText("Move to Maybe Later.")).toBeVisible();
  await expect(page).toHaveTitle(MOVE_PAGE_TITLE);
  expect(await persistedState(childId, bookId)).toEqual(before);

  await choice(page, "Want to Read").click();
  await expect(page.getByText("Move to Want to Read.")).toBeVisible();
  expect(await persistedState(childId, bookId)).toEqual(before);

  await choice(page, "Retract completion").click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
  const entry = await db
    .collection("shelfEntries")
    .findOne({ childId, bookId });
  expect(entry).toMatchObject({ category: "wantToRead", writeVersion: 1 });
  expect(entry).not.toHaveProperty("previousCategory");
});

test("moving to Finished tells the child to ask a parent to confirm", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await openMoveFromShelf(page, "Moon Garden");

  await choice(page, "Finished").click();

  await expect(page).toHaveURL(/\/child\/shelf\?move=awaiting-parent$/);
  await expect(
    page.getByText(
      "Ask a parent to confirm that you finished reading this book.",
    ),
  ).toBeVisible();
  expect((await persistedState(childId, bookId))[0]).toMatchObject({
    category: "finished",
    previousCategory: "readingNow",
  });
});

test("a book removed while the picker is open returns the child to the shelf", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await openMoveFromShelf(page, "Moon Garden");
  const db = await e2eDb();
  await db.collection("shelfEntries").deleteOne({ childId, bookId });

  await choice(page, "Want to Read").click();

  await expect(page).toHaveURL(/\/child\/shelf\?move=unavailable$/);
  await expect(
    page.getByText("This book isn’t on your shelf right now."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "My Shelf" })).toBeVisible();
  await expect(choice(page, "Want to Read")).toHaveCount(0);
  expect((await persistedState(childId, bookId))[0]).toBeNull();
});

test("confirmed Finished and its rating survive moving away and back in the browser", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(
    context,
    "Moon Garden",
    "finished",
  );
  const db = await e2eDb();
  await db.collection("finishConfirmations").insertOne({
    childId,
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt: new Date(),
  });
  await db.collection("ratings").insertOne({
    childId,
    bookId,
    value: "likedIt",
    ratedAt: new Date(),
  });
  const before = await db
    .collection("shelfEntries")
    .findOne({ childId, bookId });

  await openMoveFromShelf(page, "Moon Garden");
  await choice(page, "Reading Now").click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
  await openMoveFromShelf(page, "Moon Garden");
  await choice(page, "Finished").click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
  const after = await db
    .collection("shelfEntries")
    .findOne({ childId, bookId });
  expect(after).toMatchObject({
    _id: before?._id,
    category: "finished",
    writeVersion: 2,
  });
  expect(after).not.toHaveProperty("previousCategory");
  expect(
    await db.collection("ratings").findOne({ childId, bookId }),
  ).toMatchObject({ value: "likedIt" });
  expect(
    await db
      .collection("finishConfirmations")
      .countDocuments({ childId, bookId }),
  ).toBe(1);
});

test("missing and blocked books have the same safe Back to shelf state; narrow layout stays usable", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  const blocked = await addBook("Blocked Book", { status: "blocked" });
  await shelve(childId, blocked, "readingNow");

  for (const id of ["no-such-book", blocked]) {
    const response = await page.goto(
      `/child/shelf/${encodeURIComponent(id)}/move`,
    );
    expect(response?.status()).toBe(200);
    await expect(
      page.getByText("This book isn’t available to move right now."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to shelf", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button")).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Back to shelf", exact: true }).click();
  await expect(page).toHaveURL(/\/child\/shelf$/);

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/child/shelf/${encodeURIComponent(bookId)}/move`);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= 320),
  ).toBe(true);
  for (const label of [
    "Reading Now",
    "Want to Read",
    "Maybe Later",
    "Finished",
  ]) {
    const box = await choice(page, label).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  }
});
