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
  await page.getByLabel("Your password").fill("wrong");
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "That password is incorrect." }),
  ).toBeVisible();

  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByText("<b>Likes stories about the ocean</b>", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Child's selected character" }),
  ).toBeVisible();
  const dialog = page.getByRole("dialog", { name: "Stored information" });
  const recommendations = dialog.getByRole("region", {
    name: "Recommendations and reactions",
  });
  const reaction = recommendations
    .locator("summary")
    .filter({ hasText: /^The Otter Who Waited$/ });
  await expect(reaction).toBeVisible();
  await expect(
    recommendations.getByText("Not for me", { exact: true }),
  ).toBeHidden();
  await reaction.click();
  await expect(
    recommendations.getByText("Not for me", { exact: true }),
  ).toBeVisible();
  await recommendations
    .locator("summary")
    .filter({ hasText: /^Recommendation batch 1$/ })
    .click();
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
  await expect(dialog.getByRole("table").first()).toBeVisible();
  await expect(dialog.getByText(childId, { exact: true })).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 740 });
  await expect(dialog).toBeVisible();
  await expect
    .poll(() => dialog.evaluate((node) => node.scrollWidth <= node.clientWidth))
    .toBe(true);
  const pending = db.collection("childDataExportConfirmations");
  await expect.poll(() => pending.countDocuments({ childId })).toBe(1);
  await dialog.getByRole("button", { name: "Close report" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => pending.countDocuments({ childId })).toBe(0);
  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(dialog).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download child data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("bookbuddies-child-data-report.html");
  const html = await readFile(await file.path(), "utf8");
  expect(html).toContain("data:image/png;base64,");
  expect(html).toContain(childId);
  expect(html).toContain("The Otter Who Waited");
  expect(html).toContain("12 January 2030 at 18:00 UTC");
  expect(html).toContain("&lt;b&gt;Likes stories about the ocean&lt;/b&gt;");
  expect(html).not.toContain(bookId);
  expect(html).not.toContain("Private sibling note");
  const offlineReport = await context.newPage();
  const requests: string[] = [];
  offlineReport.on("request", (request) => requests.push(request.url()));
  await context.setOffline(true);
  await offlineReport.setContent(html);
  const offlineAvatar = offlineReport.getByRole("img", {
    name: "Child's selected character",
  });
  await expect(offlineAvatar).toBeVisible();
  await expect
    .poll(() =>
      offlineAvatar.evaluate((node) => (node as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(
    offlineReport.locator('meta[http-equiv="Content-Security-Policy"]'),
  ).toHaveAttribute(
    "content",
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'",
  );
  const consent = offlineReport.getByRole("region", { name: "Family consent" });
  await consent
    .locator("summary")
    .filter({ hasText: /^What these fields mean$/ })
    .click();
  await expect(
    consent.getByText(
      "When a parent acknowledged the privacy notice, recorded to show when the consent process began.",
    ),
  ).toBeVisible();
  const offlineRecommendations = offlineReport.getByRole("region", {
    name: "Recommendations and reactions",
  });
  await offlineRecommendations
    .locator("summary")
    .filter({ hasText: /^What these fields mean$/ })
    .click();
  await expect(
    offlineRecommendations.getByText(
      "The child's response, used to improve later recommendations.",
    ),
  ).toHaveCount(1);
  const offlineReaction = offlineRecommendations
    .locator("summary")
    .filter({ hasText: /^The Otter Who Waited$/ });
  await expect(
    offlineRecommendations.getByText("Not for me", { exact: true }),
  ).toBeHidden();
  await offlineReaction.click();
  await expect(
    offlineRecommendations.getByText("Not for me", { exact: true }),
  ).toBeVisible();
  await expect(
    offlineReport.getByText("<b>Likes stories about the ocean</b>", {
      exact: true,
    }),
  ).toBeVisible();
  expect(requests).toEqual([]);
  await context.setOffline(false);
  await offlineReport.close();
  await expect(
    dialog.getByRole("button", { name: "Download child data" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Review data" })).toBeFocused();
  await expect(page.getByText(/Likes stories/)).toHaveCount(0);

  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(dialog).toBeVisible();
  const responseReady = Promise.withResolvers<void>();
  const releaseResponse = Promise.withResolvers<void>();
  await page.route(
    "**/parent/settings/child-data",
    async (route) => {
      const response = await route.fetch();
      responseReady.resolve();
      await releaseResponse.promise;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  let lateDownload: Promise<boolean> | undefined;
  try {
    await dialog.getByRole("button", { name: "Download child data" }).click();
    await responseReady.promise;
    await dialog.getByRole("button", { name: "Close report" }).click();
    await expect(dialog).toHaveCount(0);
    lateDownload = page.waitForEvent("download", { timeout: 3_000 }).then(
      () => true,
      () => false,
    );
  } finally {
    releaseResponse.resolve();
  }
  await expect(page.getByRole("button", { name: "Review data" })).toBeEnabled();
  expect(await lateDownload).toBe(false);
  await expect(dialog).toHaveCount(0);
  await page.getByLabel("Child", { exact: true }).selectOption(siblingId);
  await expect(
    page.getByRole("heading", { name: "Stored information" }),
  ).toHaveCount(0);
  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByText("Private sibling note", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Likes stories about the ocean/)).toHaveCount(0);
});
