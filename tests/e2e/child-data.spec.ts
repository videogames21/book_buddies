import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import type { BookDocument } from "../../src/server/catalog/books-collection";
import { hashPassword } from "../../src/server/identity-access/passwords";
import { closeE2eDb, e2eDb, signInParent } from "./session-fixture";

test.afterAll(closeE2eDb);

test("a parent confirms their password to review and download the selected child's data", async ({
  page,
  context,
}) => {
  const { familyId } = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const db = await e2eDb();
  const password = "invented browser test password";
  const childId = randomUUID();
  const siblingId = randomUUID();
  const bookId = randomUUID();
  await db
    .collection("users")
    .updateOne(
      { role: "parent", familyId },
      { $set: { passwordHash: await hashPassword(password) } },
    );
  await db
    .collection<{
      _id: string;
      familyId: typeof familyId;
      nickname: string;
      avatar: string;
      createdAt: Date;
    }>("children")
    .insertMany([
      {
        _id: childId,
        familyId,
        nickname: "Puffin",
        avatar: "1-1",
        createdAt: new Date(),
      },
      {
        _id: siblingId,
        familyId,
        nickname: "Finch",
        avatar: "1-1",
        createdAt: new Date(),
      },
    ]);
  await db
    .collection("childIdentities")
    .insertOne({ childId, age: 9, grade: "4", createdAt: new Date() });
  await db.collection<BookDocument>("books").insertOne({
    _id: bookId,
    title: "The Otter Who Waited",
    author: "A. Writer",
    matchKey: `the otter who waited\u001fa writer\u001f${bookId}`,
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
  });
  const batchId = new ObjectId();
  const handoffDeadline = new Date("2030-01-12T18:00:00.000Z");
  await db.collection("recommendationBatches").insertOne({
    _id: batchId,
    requestId: randomUUID(),
    childId,
    source: "rules",
    status: "pending",
    bookIds: [bookId],
    createdAt: new Date(),
    handoffDeadline,
  });
  await db.collection("recommendationReactions").insertOne({
    childId,
    bookId,
    reaction: "notForMe",
    declineReason: "tooHard",
    batchIds: [batchId],
    reactedAt: new Date(),
  });
  await db.collection("ratings").insertOne({
    childId,
    bookId,
    value: "likedIt",
    ratedAt: new Date(),
  });
  await db.collection("parentNotes").insertMany([
    {
      childId,
      text: "<b>Likes stories about the ocean</b>",
      flag: "none",
      savedAt: new Date(),
    },
    {
      childId: siblingId,
      text: "Private sibling note",
      flag: "none",
      savedAt: new Date(),
    },
  ]);
  await page.goto("/parent/settings/child-data");
  await page.getByLabel("Child", { exact: true }).selectOption(childId);
  await expect(page.getByText(/Likes stories/)).toHaveCount(0);
  await page.getByLabel("Your password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "That password is incorrect." }),
  ).toBeVisible();

  const actionPath = "**/parent/settings/child-data";
  const fetched = Promise.withResolvers<undefined>();
  const release = Promise.withResolvers<undefined>();
  await page.route(actionPath, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    fetched.resolve(undefined);
    await release.promise;
    await route.fulfill({ response });
  });
  try {
    await page.getByLabel("Your password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Review data" }).click();
    await fetched.promise;
    await page.getByLabel("Child", { exact: true }).selectOption(siblingId);
    release.resolve(undefined);
    await expect(
      page.getByRole("button", { name: "Review data" }),
    ).toBeEnabled();
    await expect(page.getByText(/Likes stories about the ocean/)).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("button", { name: "Download child data" }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Your password", { exact: true })).toHaveValue(
      "",
    );
  } finally {
    release.resolve(undefined);
    await page.unroute(actionPath);
  }

  await page.getByLabel("Child", { exact: true }).selectOption(childId);
  await page.getByLabel("Your password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByText("<b>Likes stories about the ocean</b>", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Child's selected character" }),
  ).toBeVisible();
  await expect(
    page.getByText("The Otter Who Waited", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("Not for me", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Too hard / too long", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Waiting for parent review", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("12 January 2030 at 18:00 UTC", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(bookId, { exact: true })).toHaveCount(0);
  await expect(page.getByText("notForMe", { exact: true })).toHaveCount(0);
  await expect(page.getByText("tooHard", { exact: true })).toHaveCount(0);
  await expect(page.getByText("1-1", { exact: true })).toHaveCount(0);
  await page.getByLabel("Confirm your password").fill(password);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download child data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("bookbuddies-child-data.json");
  const json = await readFile(await file.path(), "utf8");
  expect(JSON.parse(json)).toMatchObject({
    childId,
    schemaVersion: 1,
    bookTitles: { [bookId]: "The Otter Who Waited" },
  });
  expect(json).toContain("Likes stories about the ocean");
  expect(json).toContain(handoffDeadline.toISOString());
  expect(json).not.toContain("Private sibling note");
  await expect(
    page.getByRole("heading", { name: "Stored information" }),
  ).toBeVisible();
  await page.getByLabel("Child", { exact: true }).selectOption(siblingId);
  await expect(
    page.getByRole("heading", { name: "Stored information" }),
  ).toHaveCount(0);
  await page.getByLabel("Your password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByText("Private sibling note", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Likes stories about the ocean/)).toHaveCount(0);

  await page
    .getByLabel("Your password", { exact: true })
    .fill("unsent password");
  const disclosureAfterHide = await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pagehide", { persisted: true }),
    );
    return document.body.textContent?.includes("Private sibling note");
  });
  expect(disclosureAfterHide).toBe(false);
  await expect(page.getByLabel("Your password", { exact: true })).toHaveValue(
    "",
  );
  await expect(
    page.getByRole("button", { name: "Download child data" }),
  ).toHaveCount(0);

  await page.getByLabel("Your password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByText("Private sibling note", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
  await expect(
    page.getByText("Private sibling note", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Your password", { exact: true })).toHaveValue(
    "",
  );
});
