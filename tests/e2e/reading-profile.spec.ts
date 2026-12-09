import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import type { Document, ObjectId } from "mongodb";
import { SAVE_OUTCOME_UNKNOWN_MESSAGE } from "../../src/shared/recommendation/reading-profile";
import { closeE2eDb, e2eDb, signInParent } from "./session-fixture";

// UC-REC-kid-onboarding, end to end, with the favorite-book search of issue #176
// (design/rec.md, Tests). Invented test data only. The database is shared with the
// other specs, so each test searches for a token of its own.

test.afterAll(async () => {
  await closeE2eDb();
});

async function insertChild(familyId: ObjectId) {
  const db = await e2eDb();
  const _id = randomUUID();
  await db
    .collection<{
      _id: string;
      familyId: ObjectId;
      nickname: string;
      avatar: string;
      createdAt: Date;
    }>("children")
    .insertOne({
      _id,
      familyId,
      nickname: "Starfish",
      avatar: "2",
      createdAt: new Date(),
    });
  return _id;
}

async function insertActiveBook(
  title: string,
  extra: { seriesName?: string; author?: string } = {},
) {
  const db = await e2eDb();
  const _id = randomUUID();
  const author = extra.author ?? "A. Writer";
  // The books collection's validator requires every field (design/adm.md, Data model).
  await db.collection<{ _id: string } & Document>("books").insertOne({
    _id,
    title,
    author,
    matchKey: `${title.toLowerCase()}${author.toLowerCase()}${_id}`,
    year: 2001,
    genres: ["fantasy"],
    moods: ["calm"],
    format: "picture book",
    length: "quick read",
    ageMin: 6,
    ageMax: 8,
    readingChallenge: "reading independently",
    status: "active",
    createdAt: new Date(),
    ...(extra.seriesName && { seriesName: extra.seriesName }),
  });
  return _id;
}

/** A word no other spec's book holds, so a search for it finds only this test's books. */
const token = () => `Zq${randomUUID().slice(0, 8)}`;

async function setUp(context: Parameters<typeof signInParent>[0]) {
  const { familyId } = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const childId = await insertChild(familyId);
  return {
    familyId,
    childId,
    path: `/parent/children/${childId}/reading-profile`,
  };
}

const searchBox = (page: Page) =>
  page.getByRole("searchbox", { name: "Search by title or author" });
const results = (page: Page) =>
  page.getByRole("region", { name: "Search results" });
const favorites = (page: Page) =>
  page.getByRole("region", { name: "Favorite books" });
const details = (page: Page) =>
  page.getByRole("dialog", { name: "Selected book" });
const result = (page: Page, title: string) =>
  results(page).getByRole("button", { name: new RegExp(title) });

/** Searches, opens the book's details and adds it. */
async function addFavorite(page: Page, query: string, title: string) {
  await searchBox(page).fill(query);
  await result(page, title).click();
  await details(page)
    .getByRole("button", { name: "Add to favorite books" })
    .click();
  await expect(details(page)).toHaveCount(0);
  await expect(favorites(page).getByText(title)).toBeVisible();
}

test("main: the parent searches, adds, removes and adds again a favorite, saves and lands on onboarding complete", async ({
  page,
  context,
}) => {
  const { childId, path } = await setUp(context);
  const word = token();
  const many = await Promise.all(
    Array.from({ length: 25 }, (_, i) =>
      insertActiveBook(`${word} Book ${String(i).padStart(2, "0")}`),
    ),
  );
  const title = `${word} Book 03`;
  const bookId = many[3];
  await page.goto(path);

  await expect(page.getByText("Starfish")).toBeVisible();
  await expect(favorites(page)).toContainText("No favorite books added");
  await page.getByLabel("Fantasy and magic").check();

  // One character: at most 20 results, in a box that scrolls.
  await searchBox(page).fill("e");
  const rows = results(page).getByRole("button");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeLessThanOrEqual(20);
  await searchBox(page).fill(word);
  await expect(rows).toHaveCount(20);
  expect(
    await results(page).evaluate((box) => box.scrollHeight > box.clientHeight),
  ).toBe(true);

  await result(page, title).click();
  await expect(details(page)).toBeVisible();
  await details(page)
    .getByRole("button", { name: "Add to favorite books" })
    .click();
  await expect(details(page)).toHaveCount(0);
  await expect(favorites(page).getByText(title)).toBeVisible();

  await favorites(page)
    .getByRole("button", { name: `Remove ${title} from favorite books` })
    .click();
  await expect(favorites(page)).toContainText("No favorite books added");

  await addFavorite(page, word, title);
  await page.getByLabel(/I have read this notice/).check();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page).toHaveURL(
    new RegExp(`/parent/children/${childId}/onboarding-complete$`),
  );
  const db = await e2eDb();
  const profile = await db.collection("readingProfiles").findOne({ childId });
  expect(profile).toMatchObject({
    interests: ["fantasy"],
    favoriteBookIds: [bookId],
    onboardingComplete: true,
  });
});

test("2, no catalog sent: before a search the page holds no book title", async ({
  page,
  context,
}) => {
  const { path } = await setUp(context);
  const title = `${token()} Unsent`;
  await insertActiveBook(title);

  const response = await page.goto(path);

  expect(await response?.text()).not.toContain(title);
  await expect(searchBox(page)).toBeVisible();
  await expect(results(page).getByRole("button")).toHaveCount(0);
});

test("4, open details: Enter on a result opens the modal Selected book with title, author and series, and the page behind cannot be focused", async ({
  page,
  context,
}) => {
  const { path } = await setUp(context);
  const word = token();
  const title = `${word} Owl Night`;
  await insertActiveBook(title, {
    seriesName: "Night Owls",
    author: "B. Penn",
  });
  await page.goto(path);

  await searchBox(page).fill(word);
  await result(page, title).focus();
  await page.keyboard.press("Enter");

  const dialog = details(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
  await expect(dialog.getByText("B. Penn")).toBeVisible();
  await expect(dialog.getByText("Night Owls")).toBeVisible();
  // The page behind is inert: Tab never lands on it (past the dialog's last control the
  // browser's own UI takes focus, leaving body active), and it refuses focus outright.
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press("Tab");
    expect(
      await dialog.evaluate((element) => {
        const active = document.activeElement;
        return (
          active === null ||
          active === document.body ||
          element.contains(active)
        );
      }),
    ).toBe(true);
  }
  expect(
    await searchBox(page).evaluate((box) => {
      box.focus();
      return document.activeElement === box;
    }),
  ).toBe(false);
});

test("4, add the favorite: Add lists the book, closes the pop-up and returns focus to the result; opened again it says Already in favorite books", async ({
  page,
  context,
}) => {
  const { path } = await setUp(context);
  const word = token();
  const title = `${word} Fox Tale`;
  await insertActiveBook(title);
  await page.goto(path);

  await searchBox(page).fill(word);
  await result(page, title).click();
  const dialog = details(page);
  // Close on the left, the main action on the right (§8.2.12).
  const buttons = dialog.getByRole("button");
  await expect(buttons).toHaveText(["Close", "Add to favorite books"]);
  await dialog.getByRole("button", { name: "Add to favorite books" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(result(page, title)).toBeFocused();
  await expect(favorites(page).getByText(title)).toBeVisible();

  await result(page, title).click();
  await expect(dialog.getByText("Already in favorite books")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Add to favorite books" }),
  ).toHaveCount(0);
});

test("4, dismiss with the keyboard: Escape and Close add nothing and return focus to the result; each X is reachable by keyboard and named for its book", async ({
  page,
  context,
}) => {
  const { path } = await setUp(context);
  const word = token();
  const first = `${word} Alpha`;
  const second = `${word} Beta`;
  await insertActiveBook(first);
  await insertActiveBook(second);
  await page.goto(path);

  await searchBox(page).fill(word);
  await result(page, first).focus();
  await page.keyboard.press("Enter");
  await expect(details(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details(page)).toHaveCount(0);
  await expect(result(page, first)).toBeFocused();

  await page.keyboard.press("Enter");
  await details(page).getByRole("button", { name: "Close" }).click();
  await expect(details(page)).toHaveCount(0);
  await expect(result(page, first)).toBeFocused();
  await expect(favorites(page)).toContainText("No favorite books added");

  await addFavorite(page, word, first);
  await addFavorite(page, word, second);
  const removeFirst = favorites(page).getByRole("button", {
    name: `Remove ${first} from favorite books`,
  });
  const removeSecond = favorites(page).getByRole("button", {
    name: `Remove ${second} from favorite books`,
  });
  // Tab from the last result reaches the X buttons.
  await result(page, second).focus();
  await page.keyboard.press("Tab");
  await expect(removeFirst).toBeFocused();
  await page.keyboard.press("Enter");
  // After a removal focus moves to the next X, then to the search box.
  await expect(removeSecond).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(searchBox(page)).toBeFocused();
  await expect(favorites(page)).toContainText("No favorite books added");
});

test("4a, cap in the form: with 10 favorites the add button is disabled and says up to 10; the list keeps its size and scrolls; the X is red and fills on hover", async ({
  page,
  context,
}) => {
  const { path } = await setUp(context);
  const word = token();
  const titles = Array.from(
    { length: 11 },
    (_, i) => `${word} Cap ${String(i).padStart(2, "0")}`,
  );
  for (const title of titles) await insertActiveBook(title);
  await page.goto(path);
  const emptyHeight = await favorites(page).evaluate(
    (box) => box.getBoundingClientRect().height,
  );

  for (const title of titles.slice(0, 10)) {
    await addFavorite(page, word, title);
  }

  const list = favorites(page);
  expect(await list.evaluate((box) => box.getBoundingClientRect().height)).toBe(
    emptyHeight,
  );
  expect(
    await list.evaluate((box) => box.scrollHeight > box.clientHeight),
  ).toBe(true);

  const x = list.getByRole("button", {
    name: `Remove ${titles[0]} from favorite books`,
  });
  const danger = "rgb(157, 49, 41)";
  await expect(x).toHaveCSS("color", danger);
  await x.hover();
  await expect(x).toHaveCSS("background-color", danger);

  await result(page, titles[10]).click();
  const dialog = details(page);
  await expect(
    dialog.getByRole("button", { name: "Add to favorite books" }),
  ).toBeDisabled();
  await expect(
    dialog.getByText("You can choose up to 10 favorite books."),
  ).toBeVisible();
});

test("4, refused search on screen: after a revocation, and after a save in a second tab, typing shows the sentence and keeps every selection", async ({
  page,
  context,
}) => {
  const { path } = await setUp(context);
  const word = token();
  const title = `${word} Kept`;
  await insertActiveBook(title);
  await page.goto(path);
  await page.getByLabel("Mystery").check();
  await addFavorite(page, word, title);

  // Saved in a second tab first.
  const second = await context.newPage();
  await second.goto(path);
  await second.getByLabel(/I have read this notice/).check();
  await second.getByRole("button", { name: "Save" }).click();
  await expect(second).toHaveURL(/onboarding-complete$/);
  await second.close();

  await searchBox(page).fill(`${word} K`);
  await expect(
    results(page).getByRole("alert").filter({
      hasText: "This reading profile is already complete.",
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Mystery")).toBeChecked();
  await expect(favorites(page).getByText(title)).toBeVisible();

  // Consent revoked in another family's form, still open.
  const other = await setUp(context);
  await page.goto(other.path);
  await page.getByLabel("Adventure").check();
  await addFavorite(page, word, title);
  const db = await e2eDb();
  await db
    .collection("consentRecords")
    .updateOne(
      { familyId: other.familyId },
      { $set: { revokedAt: new Date() } },
    );

  await searchBox(page).fill(`${word} Ke`);
  await expect(
    results(page).getByRole("alert").filter({
      hasText:
        "Your family's consent must be confirmed before you can search for favorite books.",
    }),
  ).toBeVisible();
  await expect(results(page).getByRole("button")).toHaveCount(0);
  await expect(page.getByLabel("Adventure")).toBeChecked();
  await expect(favorites(page).getByText(title)).toBeVisible();
});

test("narrow window: at 320 px the search, the pop-up and the list work with no sideways scroll", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { path } = await setUp(context);
  const word = token();
  const title = `${word} A Rather Long Title For A Narrow Phone Screen`;
  await insertActiveBook(title, { seriesName: "Long Series Name" });
  await page.goto(path);

  await searchBox(page).fill(word);
  await result(page, title).click();
  const dialog = details(page);
  for (const name of ["Close", "Add to favorite books"]) {
    await expect(dialog.getByRole("button", { name })).toBeInViewport();
  }
  await dialog.getByRole("button", { name: "Add to favorite books" }).click();
  await expect(favorites(page).getByText(title)).toBeVisible();
  await expect(
    favorites(page).getByRole("button", { name: /^Remove / }),
  ).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("abandoned: leaving the form without saving writes nothing", async ({
  page,
  context,
}) => {
  const { childId, path } = await setUp(context);
  await page.goto(path);
  await page.getByLabel("Adventure").check();

  await page.goto("/privacy-notice");

  const db = await e2eDb();
  expect(
    await db.collection("readingProfiles").countDocuments({ childId }),
  ).toBe(0);
  expect(
    await db
      .collection<{ _id: string }>("children")
      .countDocuments({ _id: childId }),
  ).toBe(1);
});

test("notice: Save stays disabled until the parent ticks the box, and the notice link opens the notice in a new tab", async ({
  page,
  context,
}) => {
  const { path } = await setUp(context);
  await page.goto(path);
  const agree = page.getByLabel(/I have read this notice/);
  const save = page.getByRole("button", { name: "Save" });

  await expect(agree).not.toBeChecked();
  await expect(save).toBeDisabled();
  await agree.check();
  await expect(save).toBeEnabled();

  const link = page.getByRole("link", { name: "privacy notice" });
  await expect(link).toHaveAttribute("target", "_blank");
  const popup = context.waitForEvent("page");
  await link.click();
  const notice = await popup;
  await expect(notice).toHaveURL(/\/privacy-notice$/);
  await expect(notice.getByText("Close this tab to go back")).toBeVisible();
  await notice.close();
  await expect(page.getByLabel(/I have read this notice/)).toBeChecked();
});

test("5a: after a failed save every selection is still in the form", async ({
  page,
  context,
}) => {
  const { childId, path } = await setUp(context);
  const word = token();
  const title = `${word} Sea Glass`;
  await insertActiveBook(title);
  await page.goto(path);
  await page.getByLabel("Mystery").check();
  await addFavorite(page, word, title);
  await page.getByLabel(/I have read this notice/).check();
  await page.route("**/*", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );

  await page.getByRole("button", { name: "Save" }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "couldn" }),
  ).toBeVisible();
  await expect(page.getByLabel("Mystery")).toBeChecked();
  await expect(favorites(page).getByText(title)).toBeVisible();
  const db = await e2eDb();
  expect(
    await db.collection("readingProfiles").countDocuments({ childId }),
  ).toBe(0);
});

test("1a: a completed child shows the parent an error and no form", async ({
  page,
  context,
}) => {
  const { childId, path } = await setUp(context);
  const db = await e2eDb();
  await db.collection("readingProfiles").insertOne({
    childId,
    interests: [],
    favoriteBookIds: [],
    onboardingComplete: true,
    savedAt: new Date(),
  });

  await page.goto(path);

  await expect(
    page.getByRole("alert").filter({ hasText: "already complete" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Back to home" }),
  ).toHaveAttribute("href", "/parent");
  // The child's own account is untouched.
  expect(
    await db
      .collection<{ _id: string }>("children")
      .countDocuments({ _id: childId }),
  ).toBe(1);
});

test("1a, saved elsewhere: a save after another tab saved, and a retry after a save whose response was lost, show the page's 1a view under its back link to /parent", async ({
  page,
  context,
}) => {
  // The form reloads the page, which shows its 1a view in place of the form (§8.2.12).
  const alreadySaved = (p: Page) =>
    p.getByRole("alert").filter({
      hasText: "reading profile is already complete.",
    });
  const db = await e2eDb();

  // Two tabs: the second saves first.
  const { childId, path } = await setUp(context);
  await page.goto(path);
  await page.getByLabel("Mystery").check();
  await page.getByLabel(/I have read this notice/).check();
  const second = await context.newPage();
  await second.goto(path);
  await second.getByLabel(/I have read this notice/).check();
  await second.getByRole("button", { name: "Save" }).click();
  await expect(second).toHaveURL(/onboarding-complete$/);
  await second.close();

  await page.getByRole("button", { name: "Save" }).click();

  await expect(alreadySaved(page)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to home" }),
  ).toHaveAttribute("href", "/parent");
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
  expect(
    await db.collection("readingProfiles").countDocuments({ childId }),
  ).toBe(1);

  // A retry after the first save applied but its outcome never reached the form. The
  // server's OUTCOME_UNKNOWN cannot be caused from the browser (the integration test
  // covers it), so the save reaches the server and its response is then dropped.
  const retry = await setUp(context);
  await page.goto(retry.path);
  await page.getByLabel(/I have read this notice/).check();
  let dropped = false;
  await page.route("**/*", async (route) => {
    if (route.request().method() !== "POST" || dropped) {
      await route.continue();
      return;
    }
    dropped = true;
    await route.fetch(); // the save runs and commits on the server
    await route.abort();
  });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: SAVE_OUTCOME_UNKNOWN_MESSAGE }),
  ).toBeVisible();
  expect(
    await db
      .collection("readingProfiles")
      .countDocuments({ childId: retry.childId }),
  ).toBe(1);

  await page.getByRole("button", { name: "Save" }).click();

  await expect(alreadySaved(page)).toBeVisible();
  expect(
    await db
      .collection("readingProfiles")
      .countDocuments({ childId: retry.childId }),
  ).toBe(1);
});

test("PRE-2: another family's child is not found", async ({
  page,
  context,
}) => {
  await signInParent(context, { parentRole: "main", consentConfirmed: true });
  const other = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const childId = await insertChild(other.familyId);
  // The second sign-in replaced the cookie with the other family's parent, so sign in
  // as a fresh family and open that child.
  await context.clearCookies();
  await signInParent(context, { parentRole: "main", consentConfirmed: true });

  const response = await page.goto(
    `/parent/children/${childId}/reading-profile`,
  );

  expect(response?.status()).toBe(404);
});
