import { expect, test, type Page } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { closeE2eDb, e2eDb, signInChild } from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

// UC-SHLF-kid-remove-book in the browser (design/shlf.md, Tests: main, 3a, 1a, and 5a's
// rejected call). The child's shelf entry, rating and finish confirmation are seeded directly, since no flow
// on main writes all three. Invented data only.
test.afterAll(closeE2eDb);

const KEPT_RECORDS =
  "Any rating you gave and any finish your grown-up confirmed will stay saved. A finished mark comes back if you put the book back.";

/** A signed-in child whose family's consent is confirmed, with a rated, confirmed book. */
async function childWithFinishedBook(
  context: Parameters<typeof signInChild>[0],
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
  const bookId = await addBook("Moon Garden");
  await shelve(child.childId, bookId, "finished");
  await db.collection("finishConfirmations").insertOne({
    childId: child.childId,
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt: at,
  });
  await db.collection("ratings").insertOne({
    childId: child.childId,
    bookId,
    value: "lovedIt",
    ratedAt: at,
  });
  return { ...child, bookId };
}

const removeDialog = (page: Page) =>
  page.getByRole("dialog", { name: "Remove from shelf" });

async function openRemoveFromShelf(page: Page, title: string) {
  await page.goto("/child/shelf");
  await page.waitForLoadState("networkidle");
  // A confirmed book also names its Finished icon in the button's accessible name.
  await page.getByRole("button", { name: title }).click();
  await page
    .getByRole("dialog", { name: "Selected book" })
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(removeDialog(page)).toBeVisible();
}

async function stored(childId: string, bookId: string) {
  const db = await e2eDb();
  return {
    entry: await db
      .collection("shelfEntries")
      .countDocuments({ childId, bookId }),
    ratings: await db.collection("ratings").countDocuments({ childId, bookId }),
    confirmations: await db
      .collection("finishConfirmations")
      .countDocuments({ childId, bookId }),
  };
}

const removeButton = (page: Page) =>
  page.getByRole("button", { name: "Remove from my shelf", exact: true });

test("3a: “Keep it on my shelf” returns to the shelf and writes nothing", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithFinishedBook(context);
  await openRemoveFromShelf(page, "Moon Garden");

  await expect(
    page.getByRole("heading", { name: "Remove Moon Garden from your shelf?" }),
  ).toBeVisible();
  await expect(page.getByText(KEPT_RECORDS)).toBeVisible();
  // It opens on the safe choice, so Enter keeps the book (§8.2.12).
  const keep = page.getByRole("button", { name: "Keep it on my shelf" });
  await expect(keep).toBeFocused();
  await keep.click();

  await expect(removeDialog(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Moon Garden/ })).toBeVisible();
  expect(await stored(childId, bookId)).toEqual({
    entry: 1,
    ratings: 1,
    confirmations: 1,
  });
});

test("main: the removal closes the pop-up on a shelf without the book and keeps the records", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithFinishedBook(context);
  await openRemoveFromShelf(page, "Moon Garden");
  await expect(page.getByText(KEPT_RECORDS)).toBeVisible();

  // Hold the action's request, so the pending state can be seen.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/child/shelf", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });

  await removeButton(page).click();
  await expect(removeButton(page)).toBeDisabled();
  // Pending: Escape does not pretend to cancel a request already sent.
  await page.keyboard.press("Escape");
  await expect(removeDialog(page)).toBeVisible();
  release();

  await expect(removeDialog(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Moon Garden/ })).toHaveCount(
    0,
  );
  expect(await stored(childId, bookId)).toEqual({
    entry: 0,
    ratings: 1,
    confirmations: 1,
  });
});

test("1a: a book that left the shelf while it was open says so, and goes back", async ({
  page,
  context,
}) => {
  const { childId, bookId } = await childWithFinishedBook(context);
  await openRemoveFromShelf(page, "Moon Garden");
  await (
    await e2eDb()
  )
    .collection("shelfEntries")
    .deleteOne({ childId, bookId });

  await removeButton(page).click();

  await expect(
    page.getByText("This book is already off your shelf."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to my shelf" }).click();
  await expect(removeDialog(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Moon Garden/ })).toHaveCount(
    0,
  );
});

test("5a, rejected call: the page says to look at the shelf, with no Remove button, never that the book is still there", async ({
  page,
  context,
}) => {
  await childWithFinishedBook(context);
  await openRemoveFromShelf(page, "Moon Garden");
  await page.route("**/child/shelf", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );

  await removeButton(page).click();

  await expect(
    page.getByText("We’re not sure that worked. Look at your shelf to check."),
  ).toBeVisible();
  await expect(removeButton(page)).toHaveCount(0);
  await expect(page.getByText("Your book is still on your shelf")).toHaveCount(
    0,
  );
});
