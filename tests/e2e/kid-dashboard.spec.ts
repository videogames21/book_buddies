import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { closeE2eDb, e2eDb, signInChild } from "./session-fixture";
import { addBook, shelve } from "./shelf-fixture";

// UC-SHLF-kid-dashboard main, end-to-end (design/shlf.md, Tests). Invented children and
// books only.
test.afterAll(closeE2eDb);

test("a child opens My Dashboard from the shelf, sees the three sections, taps a recommended book and comes back to the shelf", async ({
  page,
  context,
}) => {
  const { childId } = await signInChild(context);
  const db = await e2eDb();
  await db
    .collection("childIdentities")
    .insertOne({ childId, age: 7, grade: "2", createdAt: new Date() });

  // A batch a parent confirmed an hour before its deadline.
  const pick = await addBook("Owl Night");
  const releasedAt = new Date(Date.now() - 60 * 60 * 1000);
  await db.collection("recommendationBatches").insertOne({
    _id: new ObjectId(),
    requestId: randomUUID(),
    childId,
    source: "rules",
    status: "released",
    bookIds: [pick],
    createdAt: new Date(releasedAt.getTime() - 60 * 60 * 1000),
    handoffDeadline: new Date(releasedAt.getTime() + 60 * 60 * 1000),
    releasedAt,
  });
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

  await page.goto("/child/shelf");
  await page.getByRole("link", { name: "My Dashboard" }).click();
  await expect(page).toHaveURL(/\/child\/dashboard$/);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Recommended for You",
    "My Interests",
    "My Shelf History",
  ]);
  await expect(page.getByText("Starfish")).toBeVisible();
  await expect(page.locator("svg")).toBeVisible();
  await expect(page.getByText("Moon Garden is in Reading Now")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  await page.getByRole("link", { name: /Owl Night/ }).click();
  await expect(page).toHaveURL(/\/child\/recommendations$/);
  await expect(page.getByRole("heading", { name: "Owl Night" })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/child\/dashboard$/);
  await page.getByRole("link", { name: "Back to My Shelf" }).click();
  await expect(page).toHaveURL(/\/child\/shelf$/);
});
