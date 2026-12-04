import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import { closeE2eDb, e2eDb, signInChild } from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

// UC-SHLF-kid-dashboard main and layout, end-to-end (design/shlf.md, Tests). Invented
// children and books only.
test.afterAll(closeE2eDb);

/** A batch a parent confirmed an hour before its deadline. */
async function confirmBatch(childId: string, bookIds: string[]) {
  const db = await e2eDb();
  const releasedAt = new Date(Date.now() - 60 * 60 * 1000);
  await db.collection("recommendationBatches").insertOne({
    _id: new ObjectId(),
    requestId: randomUUID(),
    childId,
    source: "rules",
    status: "released",
    bookIds,
    createdAt: new Date(releasedAt.getTime() - 60 * 60 * 1000),
    handoffDeadline: new Date(releasedAt.getTime() + 60 * 60 * 1000),
    releasedAt,
  });
}

async function layout(page: Page) {
  const box = async (found: Locator) => {
    const bounds = await found.boundingBox();
    if (!bounds) throw new Error("Part of the dashboard is not on the page");
    return { top: bounds.y, bottom: bounds.y + bounds.height };
  };
  return {
    picks: await box(page.getByRole("region", { name: "Recommended for You" })),
    history: await box(page.getByRole("region", { name: "My Shelf History" })),
    nickname: await box(page.getByRole("heading", { level: 1 })),
    lastButton: await box(
      page.getByRole("button", { name: "Get recommendations" }),
    ),
  };
}

test("a child lands on the dashboard at home, sees the three sections, taps a recommended book, comes back and opens My Shelf", async ({
  page,
  context,
}) => {
  const { childId } = await signInChild(context);
  const db = await e2eDb();
  await db
    .collection("childIdentities")
    .insertOne({ childId, age: 7, grade: "2", createdAt: new Date() });

  await confirmBatch(childId, [await addBook("Owl Night")]);
  // Three interests from onboarding.
  await db.collection("readingProfiles").insertOne({
    _id: new ObjectId(),
    childId,
    interests: ["fantasy", "adventure", "mystery"],
    favoriteBookIds: [],
    onboardingComplete: true,
    savedAt: new Date(),
  });
  await shelve(childId, await addBook("Moon Garden"), "readingNow");

  await page.goto("/child");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Recommended for You",
    "My Shelf History",
    "My Interests",
  ]);
  await expect(page.getByText("Starfish")).toBeVisible();
  await expect(page.locator("svg")).toBeVisible();
  await expect(page.getByText("Moon Garden is in Reading Now")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  await page.getByRole("link", { name: /Owl Night/ }).click();
  await expect(page).toHaveURL(/\/child\/recommendations$/);
  await expect(page.getByRole("heading", { name: "Owl Night" })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/child$/);
  await page.getByRole("link", { name: "My Shelf", exact: true }).click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/child$/);
});

test("on a wide screen, picks fill their own space and move nothing, and the history ends level with the buttons", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const { childId } = await signInChild(context);
  const db = await e2eDb();
  await db
    .collection("childIdentities")
    .insertOne({ childId, age: 7, grade: "2", createdAt: new Date() });
  await shelve(childId, await addBook("Moon Garden"), "readingNow");

  await page.goto("/child");
  const empty = await layout(page);
  expect(Math.abs(empty.history.bottom - empty.lastButton.bottom)).toBeLessThan(
    1,
  );

  const picks: string[] = [];
  for (let i = 0; i < 6; i++) picks.push(await addBook("Owl Night"));
  await confirmBatch(childId, picks);
  await page.reload();
  await expect(page.getByRole("link", { name: /Owl Night/ })).toHaveCount(6);

  expect(await layout(page)).toEqual(empty);
  const list = page
    .getByRole("region", { name: "Recommended for You" })
    .getByRole("list");
  expect(
    await list.evaluate((node) => node.scrollHeight > node.clientHeight),
  ).toBe(true);
});
