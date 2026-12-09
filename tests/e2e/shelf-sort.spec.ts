import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import {
  closeE2eDb,
  e2eDb,
  signInChild,
  signInParent,
} from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

// The sort menu of both shelves (UC-SHLF-kid-view-shelf 3g, UC-SHLF-parent-view-shelf
// 3a). Invented children and books only.
const made: string[] = [];

test.afterAll(async () => {
  const db = await e2eDb();
  await db
    .collection<{ _id: string }>("books")
    .deleteMany({ _id: { $in: made } });
  await db.collection("shelfEntries").deleteMany({ bookId: { $in: made } });
  await closeE2eDb();
});

/** Shelved in this order, so Most Recent Move reads B, C, A. */
async function shelveThree(childId: string) {
  for (const [title, year] of [
    ["Banana Boat", 1990],
    ["Cherry Cove", 2020],
    ["Apple Ark", 2005],
  ] as const) {
    const bookId = await addBook(title, { year });
    made.push(bookId);
    await shelve(childId, bookId, "readingNow");
  }
}

async function childWithThree(context: BrowserContext) {
  const child = await signInChild(context);
  await shelveThree(child.childId);
  return child;
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

const books = (page: Page) =>
  page.getByRole("region", { name: "Reading Now" }).getByRole("listitem");
const sortButton = (page: Page) => page.getByRole("button", { name: /^Sort/ });
const choice = (page: Page, label: string) =>
  page.getByRole("button", { name: label });
async function pick(page: Page, label: string) {
  await sortButton(page).click();
  await choice(page, label).click();
  await expect(sortButton(page)).toHaveAttribute("aria-expanded", "false");
}

const ORDERS = [
  ["Alphabetical (A–Z)", ["A", "B", "C"]],
  ["Alphabetical Inverse (Z–A)", ["C", "B", "A"]],
  ["Year (Oldest–Newest)", ["B", "A", "C"]],
  ["Year (Newest–Oldest)", ["C", "A", "B"]],
  ["Most Recent Move", ["B", "C", "A"]],
] as const;

test("3g: the child's sort menu explains each choice, reorders the shelf and is remembered", async ({
  page,
  context,
}) => {
  await childWithThree(context);
  await open(page, "/child/shelf");
  await expect(books(page)).toHaveText(["B", "C", "A"]);

  await sortButton(page).click();
  for (const hint of [
    "The book you moved last is at the end.",
    "Book names in ABC order.",
    "Book names in backwards ABC order.",
    "The oldest books come first.",
    "The newest books come first.",
  ]) {
    await expect(page.getByText(hint)).toBeVisible();
  }
  await expect(choice(page, "Most Recent Move")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(choice(page, "Most Recent Move")).toHaveCount(0);
  await expect(sortButton(page)).toBeFocused();
  await sortButton(page).click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(choice(page, "Most Recent Move")).toHaveCount(0);

  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  for (const [label, order] of ORDERS) {
    await pick(page, label);
    await expect(books(page)).toHaveText([...order]);
  }
  expect(requests).toEqual([]);

  await pick(page, "Alphabetical (A–Z)");
  await open(page, "/child/shelf");
  await expect(books(page)).toHaveText(["A", "B", "C"]);

  // Another child on the same browser has their own choice.
  await childWithThree(context);
  await open(page, "/child/shelf");
  await expect(books(page)).toHaveText(["B", "C", "A"]);
});

test("3g: a browser that refuses to store the choice still sorts", async ({
  page,
  context,
}) => {
  await childWithThree(context);
  await context.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("invented refusal");
    };
  });
  await open(page, "/child/shelf");
  await pick(page, "Alphabetical (A–Z)");
  await expect(books(page)).toHaveText(["A", "B", "C"]);
});

test("3g: a new choice applies when storing it fails over an older one", async ({
  page,
  context,
}) => {
  await childWithThree(context);
  await open(page, "/child/shelf");
  await pick(page, "Alphabetical (A–Z)");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("invented refusal", "QuotaExceededError");
    };
  });
  await pick(page, "Alphabetical Inverse (Z–A)");
  await expect(books(page)).toHaveText(["C", "B", "A"]);
});

test("3a: the parent's sort button matches the shell's buttons, and one choice covers every child", async ({
  page,
  context,
}) => {
  const { familyId } = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const db = await e2eDb();
  const children = [randomUUID(), randomUUID()];
  for (const [index, childId] of children.entries()) {
    await db.collection<{ _id: string }>("children").insertOne({
      _id: childId,
      familyId: familyId as ObjectId,
      nickname: `Reader ${String(index)}`,
      avatar: "1-1",
      createdAt: new Date(),
    } as { _id: string });
    await shelveThree(childId);
  }
  await open(page, `/parent/children/${children[0]}/shelf`);

  // Sort, Removed confirmed books and Sign out share the secondary button style
  // (§8.2.12); Sort sits beside Removed confirmed books, on the title's line.
  const style = (name: RegExp) =>
    page.getByRole("button", { name }).evaluate((element) => {
      const css = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return {
        top: box.top,
        height: box.height,
        border: css.border,
        radius: css.borderRadius,
        color: css.color,
        background: css.backgroundColor,
        font: css.font,
      };
    });
  const sort = await style(/^Sort/);
  expect(await style(/^Removed confirmed books$/)).toEqual(sort);
  // Sign out is in the header bar, so only its top differs.
  const signOut = await style(/^Sign out$/);
  expect({ ...signOut, top: sort.top }).toEqual(sort);

  await sortButton(page).click();
  await expect(page.getByText("Book names in ABC order.")).toHaveCount(0);
  await choice(page, "Year (Newest–Oldest)").click();
  await expect(books(page)).toHaveText(["C", "A", "B"]);

  await open(page, `/parent/children/${children[1]}/shelf`);
  await expect(books(page)).toHaveText(["C", "A", "B"]);

  // The menu belongs to a shelf only.
  await open(page, "/parent");
  await expect(sortButton(page)).toHaveCount(0);
});
