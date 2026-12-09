import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import {
  closeE2eDb,
  e2eDb,
  signInChild,
  signInParent,
} from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

// The shelf screens never scroll the page, on any screen (design/shlf.md, issue #172).
// Invented children and books only.
const made: string[] = [];

test.afterAll(async () => {
  const db = await e2eDb();
  await db
    .collection<{ _id: string }>("books")
    .deleteMany({ _id: { $in: made } });
  for (const name of ["shelfEntries", "finishConfirmations", "ratings"]) {
    await db.collection(name).deleteMany({ bookId: { $in: made } });
  }
  await closeE2eDb();
});

const SCREENS = [
  [320, 568],
  [568, 320],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
] as const;
const LONG = "The Extraordinarily Long Adventure of the Lighthouse Keeper";

/** A book with every optional field filled, for the fullest details pop-up. */
const FULL = {
  seriesName: "The Lighthouse Keeper Mysteries",
  genres: ["realistic fiction", "adventure"],
  subjects: ["science & technology", "history & biography"],
  moods: ["spooky-but-safe", "heartwarming"],
  format: "comic/graphic novel",
  readingChallenge: "reading with some help",
  customTags: ["seaside", "family"],
};
/** An invented ISBN: the Catalog allows each one only once. */
const isbn = () => `978${String(randomInt(1e10)).padStart(10, "0")}`;

async function confirmAndRate(childId: string, bookId: string) {
  const db = await e2eDb();
  await db.collection("finishConfirmations").insertOne({
    childId,
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt: new Date(),
  });
  await db
    .collection("ratings")
    .insertOne({ childId, bookId, value: "notForMe", ratedAt: new Date() });
}

async function fill(childId: string) {
  const full = { readingNow: 20, wantToRead: 1, maybeLater: 3, finished: 12 };
  for (const [category, count] of Object.entries(full)) {
    for (let i = 0; i < count; i += 1) {
      const bookId = await addBook(`${LONG} ${category} ${String(i)}`, {
        ...FULL,
        isbn: isbn(),
      });
      made.push(bookId);
      await shelve(childId, bookId, category);
      // The book whose pop-up is checked: confirmed and rated, so it shows the most.
      if (category === "readingNow" && i === 19) {
        await confirmAndRate(childId, bookId);
      }
    }
  }
}

/** Moving a book needs the family's confirmed consent. */
async function confirmConsent(childId: string) {
  const db = await e2eDb();
  const child = await db
    .collection<{ _id: string; familyId: ObjectId }>("children")
    .findOne({ _id: childId });
  const at = new Date();
  await db.collection("consentRecords").insertOne({
    familyId: child?.familyId,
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
}

/** Nothing reaches past the window, so there is nothing to scroll the page to. */
async function expectNoScroll(page: Page, size: string) {
  const over = await page.evaluate(() => ({
    x: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    y: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
  }));
  expect(over, size).toEqual({ x: 0, y: 0 });
}

/** The open pop-up is on screen whole, with nothing inside it to scroll. */
async function expectPopupFits(page: Page, size: string) {
  const over = await page
    .getByRole("dialog")
    .evaluate((dialog) => dialog.scrollHeight - dialog.clientHeight);
  expect(over, size).toBeLessThanOrEqual(0);
}

/**
 * The parent shell (§8.2.12): the order every shell has, Sign out in the header bar, and
 * Sort with the title, all inside the window.
 */
async function checkParentTop(
  page: Page,
  size: string,
  width: number,
  title: { y: number },
) {
  await checkShellTop(page, size, title);
  const signOut = (await page
    .getByRole("banner")
    .getByRole("button", { name: "Sign out" })
    .boundingBox())!;
  expect(signOut.x + signOut.width, size).toBeLessThanOrEqual(width);
  const sort = (await page
    .getByRole("button", { name: /^Sort/ })
    .boundingBox())!;
  expect(sort.x, size).toBeGreaterThanOrEqual(0);
  expect(sort.x + sort.width, size).toBeLessThanOrEqual(width);
  // On the title's line or below it, never up in the header bar. The line centers its
  // items, so the taller button's top may sit a little above the heading's.
  expect(sort.y + sort.height, size).toBeGreaterThan(title.y);
  expect(sort.y, size).toBeGreaterThanOrEqual(signOut.y + signOut.height);
}

/** A shell's order (§8.2.12): the header bar on top, the back link, the title. */
async function checkShellTop(page: Page, size: string, title: { y: number }) {
  const header = (await page.getByRole("banner").boundingBox())!;
  const back = (await page
    .getByRole("link", { name: "Back to home" })
    .boundingBox())!;
  expect(header.y, size).toBeLessThan(1);
  expect(back.y, size).toBeGreaterThanOrEqual(header.y + header.height - 1);
  expect(title.y, size).toBeGreaterThanOrEqual(back.y + back.height - 1);
}

/** The open sort menu is on screen whole, and over the books. */
async function checkSortMenu(
  page: Page,
  size: string,
  width: number,
  height: number,
) {
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /^Sort/ }).click();
  const menu = page
    .getByRole("list")
    .filter({ hasText: "Alphabetical Inverse" });
  await page.screenshot({ path: `test-results/layout/${size} sort.png` });
  const box = (await menu.boundingBox())!;
  expect(box.x, size).toBeGreaterThanOrEqual(0);
  expect(box.y, size).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, size).toBeLessThanOrEqual(width);
  expect(box.y + box.height, size).toBeLessThanOrEqual(height);
  const covered = await menu.evaluate((list) => {
    const { left, right, top, bottom } = list.getBoundingClientRect();
    return [0.1, 0.5, 0.9].some((part) => {
      const found = document.elementFromPoint(
        (left + right) / 2,
        top + (bottom - top) * part,
      );
      return !list.contains(found);
    });
  });
  expect(covered, size).toBe(false);
  await expectNoScroll(page, size);
  await page.keyboard.press("Escape");
}

async function checkScreens(page: Page, path: string, who: string) {
  for (const [width, height] of SCREENS) {
    const size = `${who} ${String(width)}x${String(height)}`;
    await page.setViewportSize({ width, height });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 2 })).toHaveCount(4);
    await page.screenshot({ path: `test-results/layout/${size}.png` });
    await expectNoScroll(page, size);
    const title = (await page
      .getByRole("heading", { level: 1 })
      .boundingBox())!;
    if (who === "child") await checkShellTop(page, size, title);
    else await checkParentTop(page, size, width, title);
    await checkSortMenu(page, size, width, height);
    for (const region of await page.getByRole("region").all()) {
      const box = await region.boundingBox();
      expect(box!.y + box!.height, size).toBeLessThanOrEqual(height);
      // Each shelf's name stands above its books.
      const name = (await region.getByRole("heading").boundingBox())!;
      const books = (await region.getByRole("list").boundingBox())!;
      expect(name.y + name.height, size).toBeLessThanOrEqual(books.y + 1);
    }
    const book = await page
      .getByRole("region")
      .first()
      .getByRole("listitem")
      .first()
      .getByRole("button")
      .boundingBox();
    expect(book!.height, size).toBeGreaterThanOrEqual(24);
    expect(book!.width, size).toBeGreaterThanOrEqual(44);
  }
}

async function checkPopups(
  page: Page,
  path: string,
  who: string,
  action: string,
) {
  for (const [width, height] of SCREENS) {
    const size = `${who} ${String(width)}x${String(height)}`;
    await page.setViewportSize({ width, height });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("button", { name: new RegExp(`^${LONG} readingNow 19(,|$)`) })
      .click();
    await page.screenshot({ path: `test-results/layout/${size} details.png` });
    await expectPopupFits(page, `${size} details`);
    await page.getByRole("button", { name: action, exact: true }).click();
    await page.screenshot({ path: `test-results/layout/${size} action.png` });
    await expectPopupFits(page, `${size} ${action}`);
    await expectNoScroll(page, size);
  }
}

/** The button keeps its words on one line inside the window, and its pop-up fits. */
async function checkRemovedBooks(page: Page, path: string) {
  for (const [width, height] of SCREENS) {
    const size = `parent ${String(width)}x${String(height)} removed`;
    await page.setViewportSize({ width, height });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const button = page.getByRole("button", {
      name: "Removed confirmed books",
      exact: true,
    });
    const box = (await button.boundingBox())!;
    expect(box.x, size).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, size).toBeLessThanOrEqual(width);
    // Two lines of words would make it taller than the shared minimum (2.75rem).
    expect(box.height, size).toBeLessThanOrEqual(45);
    expect(
      await button.evaluate((own) => own.scrollWidth - own.clientWidth),
      size,
    ).toBeLessThanOrEqual(0);
    await button.click();
    await expect(
      page.getByRole("button", { name: `Edit note for ${LONG} removed` }),
    ).toBeVisible();
    await page.screenshot({ path: `test-results/layout/${size}.png` });
    await expectPopupFits(page, size);
    expect(
      await page
        .getByRole("dialog")
        .evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth),
      size,
    ).toBeLessThanOrEqual(0);
    await expectNoScroll(page, size);
  }
}

test("the child's shelf and its pop-ups fit every screen", async ({
  page,
  context,
}) => {
  const { childId } = await signInChild(context);
  await fill(childId);
  await checkScreens(page, "/child/shelf", "child");
  await expect(
    page.getByRole("link", { name: "Privacy notice" }),
  ).toBeInViewport();
  await checkPopups(page, "/child/shelf", "child", "Move");
});

test("the parent's shelf and its report pop-up fit every screen", async ({
  page,
  context,
}) => {
  const { familyId } = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const childId = randomUUID();
  const db = await e2eDb();
  await db.collection<{ _id: string }>("children").insertOne({
    _id: childId,
    familyId: familyId as ObjectId,
    nickname: "W".repeat(20),
    avatar: "1-1",
    createdAt: new Date(),
  } as { _id: string });
  await fill(childId);
  const removed = await addBook(`${LONG} removed`);
  made.push(removed);
  await confirmAndRate(childId, removed);
  const path = `/parent/children/${childId}/shelf`;
  await checkScreens(page, path, "parent");
  await checkPopups(page, path, "parent", "Report");
  await checkRemovedBooks(page, path);
});

test("the rating and removal pop-ups fit every screen", async ({
  page,
  context,
}) => {
  const { childId } = await signInChild(context);
  await confirmConsent(childId);
  const bookId = await addBook(LONG);
  made.push(bookId);
  await shelve(childId, bookId, "finished");
  const db = await e2eDb();
  await db.collection("finishConfirmations").insertOne({
    childId,
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt: new Date(),
  });
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    for (const action of ["Rate", "Remove"]) {
      const size = `child ${String(width)}x${String(height)} ${action}`;
      await page.goto("/child/shelf");
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: LONG }).click();
      await page.getByRole("button", { name: action, exact: true }).click();
      await page.screenshot({ path: `test-results/layout/${size}.png` });
      await expectPopupFits(page, size);
    }
  }
});

test("an arrow scrolls a full shelf along, and back", async ({
  page,
  context,
}) => {
  const { childId } = await signInChild(context);
  await fill(childId);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/child/shelf");
  const shelf = page.getByRole("region", { name: "Reading Now" });
  const left = shelf.getByRole("button", { name: "Scroll Reading Now left" });
  const scrolled = () =>
    shelf.getByRole("list").evaluate((list) => list.scrollLeft);
  await expect(left).toHaveCount(0);
  const right = shelf.getByRole("button", { name: "Scroll Reading Now right" });
  const firstBookX = async (name: string) =>
    (await page
      .getByRole("region", { name })
      .getByRole("listitem")
      .first()
      .boundingBox())!.x;
  // At its start a full shelf lines up with a shelf that has no arrows.
  await expect(right).toBeVisible();
  expect(await firstBookX("Reading Now")).toBe(
    await firstBookX("Want to Read"),
  );
  /** No arrow lies over the books. */
  const expectBeside = async (arrow: typeof left) => {
    const box = (await arrow.boundingBox())!;
    const books = (await shelf.getByRole("list").boundingBox())!;
    expect(
      box.x + box.width <= books.x + 0.5 ||
        box.x >= books.x + books.width - 0.5,
    ).toBe(true);
  };
  await expectBeside(right);
  await right.click();
  await expect.poll(scrolled).toBeGreaterThan(0);
  await expect(left).toBeVisible();
  await expectBeside(left);
  await left.click();
  await expect.poll(scrolled).toBe(0);
  // A shelf with room to spare has no arrows.
  await expect(
    page.getByRole("region", { name: "Want to Read" }).getByRole("button"),
  ).toHaveCount(1);
});

test("a book moved onto a full shelf goes to the right end, in sight", async ({
  page,
  context,
}) => {
  const { childId } = await signInChild(context);
  await confirmConsent(childId);
  await fill(childId);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/child/shelf");
  await page.waitForLoadState("networkidle");
  const title = `${LONG} wantToRead 0`;
  await page.getByRole("button", { name: title }).click();
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await page.getByRole("button", { name: "Reading Now", exact: true }).click();
  const shelf = page.getByRole("region", { name: "Reading Now" });
  const last = shelf.getByRole("listitem").last().getByRole("button");
  await expect(last).toHaveAccessibleName(title);
  await expect(last).toBeInViewport({ ratio: 0.9 });
});

test("a book moved into the middle of a full shelf stays in sight beside the arrows", async ({
  page,
  context,
}) => {
  const { childId } = await signInChild(context);
  await confirmConsent(childId);
  await fill(childId);
  // Alphabetically this one lands among the books already on Reading Now.
  const title = `${LONG} readingNow 5 and a half`;
  const bookId = await addBook(title);
  made.push(bookId);
  await shelve(childId, bookId, "wantToRead");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/child/shelf");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /^Sort/ }).click();
  await page.getByRole("button", { name: /^Alphabetical \(A/ }).click();
  await page.getByRole("button", { name: title }).click();
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await page.getByRole("button", { name: "Reading Now", exact: true }).click();
  const shelf = page.getByRole("region", { name: "Reading Now" });
  await expect(
    shelf.getByRole("button", { name: "Scroll Reading Now left" }),
  ).toBeVisible();
  await expect(shelf.getByRole("button", { name: title })).toBeInViewport({
    ratio: 0.99,
  });
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("press and hold lifts a book; a quick swipe does not", async ({
    page,
    context,
  }) => {
    const { childId } = await signInChild(context);
    const bookId = await addBook("Held Book");
    made.push(bookId);
    await shelve(childId, bookId, "readingNow");
    await confirmConsent(childId);
    await page.goto("/child/shelf");
    await page.waitForLoadState("networkidle");
    const cdp = await context.newCDPSession(page);
    const from = await page
      .getByRole("button", { name: "Held Book" })
      .boundingBox();
    const to = await page
      .getByRole("region", { name: "Maybe Later" })
      .boundingBox();
    const start = {
      x: from!.x + from!.width / 2,
      y: from!.y + from!.height / 2,
    };
    const end = { x: to!.x + 100, y: to!.y + to!.height / 2 };
    const pull = async (holdMs: number) => {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [start],
      });
      if (holdMs) await page.waitForTimeout(holdMs);
      for (let i = 1; i <= 6; i += 1) {
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [
            {
              x: start.x + ((end.x - start.x) * i) / 6,
              y: start.y + ((end.y - start.y) * i) / 6,
            },
          ],
        });
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    };
    const category = async () => {
      const db = await e2eDb();
      const entry = await db.collection("shelfEntries").findOne({ bookId });
      return entry?.category as string;
    };

    await pull(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await category()).toBe("readingNow");

    await pull(500);
    await expect.poll(category).toBe("maybeLater");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
