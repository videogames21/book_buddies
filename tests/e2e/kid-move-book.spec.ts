import { expect, test, type Page } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { closeE2eDb, e2eDb, signInChild } from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

// UC-SHLF-kid-move-book in the browser (design/shlf.md, Tests). Invented data only.
test.afterAll(closeE2eDb);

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
const where = (page: Page) => page.getByRole("dialog", { name: "Move where?" });
const retraction = (page: Page) =>
  page.getByRole("dialog", { name: "Take off Finished" });
const message = (page: Page) => page.getByRole("dialog", { name: "Message" });
const onShelf = (page: Page, label: string, title: string) =>
  page
    .getByRole("region", { name: label })
    .getByRole("button", { name: title });

async function openShelf(page: Page) {
  await page.goto("/child/shelf");
  await page.waitForLoadState("networkidle");
}

async function openMove(page: Page, title: string) {
  // A confirmed book also names its Finished icon in the button's accessible name.
  await page.getByRole("button", { name: title }).click();
  await page
    .getByRole("dialog", { name: "Selected book" })
    .getByRole("button", { name: "Move", exact: true })
    .click();
  await expect(where(page)).toBeVisible();
}

/** Press, pull and let go over another shelf, as a mouse does. */
async function drag(page: Page, title: string, from: string, to: string) {
  const book = await onShelf(page, from, title).boundingBox();
  const target = await page.getByRole("region", { name: to }).boundingBox();
  if (!book || !target) throw new Error("nothing to drag");
  await page.mouse.move(book.x + book.width / 2, book.y + book.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + 20, {
    steps: 8,
  });
  await page.mouse.up();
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

test("main: the Move pop-up offers the other three shelves, and the book is moved when it closes", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await shelve(childId, await addBook("Star Map"), "maybeLater");
  await openShelf(page);
  await openMove(page, "Moon Garden");

  // The shelf the book is on is not offered.
  await expect(where(page).getByRole("button")).toHaveText([
    "Want to Read",
    "Maybe Later",
    "Finished",
    "Cancel",
  ]);
  const before = await persistedState(childId, bookId);
  // 3b: Cancel goes back to the book, and Escape closes it.
  await where(page).getByRole("button", { name: "Cancel" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await persistedState(childId, bookId)).toEqual(before);

  await openMove(page, "Moon Garden");
  await choice(page, "Maybe Later").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The moved book goes to the right of the books already there.
  await expect(
    page.getByRole("region", { name: "Maybe Later" }).getByRole("button"),
  ).toHaveText(["S", "M"]);
  await expect
    .poll(async () => (await persistedState(childId, bookId))[0])
    .toMatchObject({ category: "maybeLater", writeVersion: 1 });
});

test("1a and 3a: dragging a book to another shelf moves it; dropping it back writes nothing", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await openShelf(page);
  const before = await persistedState(childId, bookId);
  await drag(page, "Moon Garden", "Reading Now", "Reading Now");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await persistedState(childId, bookId)).toEqual(before);

  await drag(page, "Moon Garden", "Reading Now", "Want to Read");
  await expect(onShelf(page, "Want to Read", "Moon Garden")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(async () => (await persistedState(childId, bookId))[0])
    .toMatchObject({ category: "wantToRead", writeVersion: 1 });
});

test("3c: dragging an unconfirmed finish asks first; every way of cancelling puts it back", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(
    context,
    "Moon Garden",
    "finished",
  );
  await openShelf(page);
  const before = await persistedState(childId, bookId);

  const cancels = [
    () => choice(page, "Keep it in Finished").click(),
    () => page.keyboard.press("Escape"),
    () => page.mouse.click(2, 2),
  ];
  for (const cancel of cancels) {
    await drag(page, "Moon Garden", "Finished", "Maybe Later");
    await expect(retraction(page)).toContainText(
      "Your grown-up hasn’t checked this book yet. Take it off Finished and put it in Maybe Later?",
    );
    // The book has not moved while the child is asked.
    await expect(page.locator('[data-shelf="finished"] button')).toHaveCount(1);
    await expect(page.locator('[data-shelf="maybeLater"] button')).toHaveCount(
      0,
    );
    await cancel();
    await expect(retraction(page)).toHaveCount(0);
    await expect(onShelf(page, "Finished", "Moon Garden")).toBeVisible();
    expect(await persistedState(childId, bookId)).toEqual(before);
  }

  await drag(page, "Moon Garden", "Finished", "Maybe Later");
  await choice(page, "Yes, move it").click();
  await expect(onShelf(page, "Maybe Later", "Moon Garden")).toBeVisible();
  await expect
    .poll(async () => (await persistedState(childId, bookId))[0])
    .toMatchObject({ category: "maybeLater", writeVersion: 1 });
});

test("3c: an unconfirmed finish stays on Finished while the server has not answered", async ({
  page,
  context,
}) => {
  await childWithShelf(context, "Moon Garden", "finished");
  await openShelf(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let sent = 0;
  await page.route("**/child/shelf", async (route) => {
    if (route.request().method() === "POST") {
      sent += 1;
      await held;
    }
    await route.fallback();
  });

  await drag(page, "Moon Garden", "Finished", "Maybe Later");
  await expect.poll(() => sent).toBeGreaterThan(0);
  await expect(onShelf(page, "Finished", "Moon Garden")).toBeVisible();
  await expect(onShelf(page, "Maybe Later", "Moon Garden")).toHaveCount(0);

  release();
  await expect(retraction(page)).toBeVisible();
});

test("3c: a finish the open page has not seen yet goes back while the child is asked", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await openShelf(page);
  const db = await e2eDb();
  await db
    .collection("shelfEntries")
    .updateOne({ childId, bookId }, { $set: { category: "finished" } });

  await drag(page, "Moon Garden", "Reading Now", "Maybe Later");

  await expect(retraction(page)).toBeVisible();
  await expect(page.locator('[data-shelf="maybeLater"] button')).toHaveCount(0);
});

test("an opaque Catalog ID moves", async ({ page, context }) => {
  const child = await childWithShelf(context);
  const bookId = "catalog / one:?#%";
  await addBook("An Exact ID", { _id: bookId });
  await shelve(child.childId, bookId, "readingNow");
  await openShelf(page);
  await openMove(page, "An Exact ID");
  await choice(page, "Maybe Later").click();
  await expect(onShelf(page, "Maybe Later", "An Exact ID")).toBeVisible();
  await expect
    .poll(async () => (await persistedState(child.childId, bookId))[0])
    .toMatchObject({ category: "maybeLater" });
  const db = await e2eDb();
  await db.collection<{ _id: string }>("books").deleteOne({ _id: bookId });
});

test("step 6: moving to Finished grays the book and tells the child to ask a parent", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await openShelf(page);
  await openMove(page, "Moon Garden");

  await choice(page, "Finished").click();

  await expect(message(page)).toContainText(
    "Ask a parent to confirm that you finished reading this book.",
  );
  await choice(page, "OK").click();
  await expect(onShelf(page, "Finished", "Moon Garden")).toHaveCSS(
    "background-color",
    "rgb(230, 230, 224)",
  );
  expect((await persistedState(childId, bookId))[0]).toMatchObject({
    category: "finished",
    previousCategory: "readingNow",
  });
});

test("2a: a book removed while it is open leaves the shelf with a message", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await openShelf(page);
  await openMove(page, "Moon Garden");
  const db = await e2eDb();
  await db.collection("shelfEntries").deleteOne({ childId, bookId });

  await choice(page, "Want to Read").click();

  await expect(message(page)).toContainText(
    "This book isn’t on your shelf right now.",
  );
  await choice(page, "OK").click();
  await expect(page.getByRole("button", { name: "Moon Garden" })).toHaveCount(
    0,
  );
});

test("5a: a request that is lost says to check the shelf, and puts the book back", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithShelf(context);
  await openShelf(page);
  await openMove(page, "Moon Garden");
  await page.route("**/child/shelf", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );

  await choice(page, "Finished").click();

  await expect(message(page)).toContainText("We couldn’t check that it saved.");
  await expect(
    page.locator('[data-shelf="readingNow"] [data-shelf-book]'),
  ).toHaveCount(0);
  await expect(page.locator('[data-shelf="readingNow"] button')).toHaveCount(1);
  expect((await persistedState(childId, bookId))[0]).toMatchObject({
    category: "readingNow",
  });
});

test("3d: a confirmed finish and its rating survive moving away and back", async ({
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

  await openShelf(page);
  await openMove(page, "Moon Garden");
  await choice(page, "Reading Now").click();
  await expect(onShelf(page, "Reading Now", "Moon Garden")).toBeVisible();
  await expect
    .poll(async () => (await persistedState(childId, bookId))[0])
    .toMatchObject({ category: "readingNow" });
  await openMove(page, "Moon Garden");
  await choice(page, "Finished").click();
  await expect
    .poll(async () => (await persistedState(childId, bookId))[0])
    .toMatchObject({ _id: before?._id, category: "finished", writeVersion: 2 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    await db.collection("ratings").findOne({ childId, bookId }),
  ).toMatchObject({ value: "likedIt" });
});
