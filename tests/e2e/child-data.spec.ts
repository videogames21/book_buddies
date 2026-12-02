import { randomUUID } from "node:crypto";
import { copyFile, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import type { BookDocument } from "../../src/server/catalog/books-collection";
import { hashPassword } from "../../src/server/identity-access/passwords";
import { closeE2eDb, e2eDb, signInParent } from "./session-fixture";

test.afterAll(closeE2eDb);

test("a parent reviews grouped data in a modal and downloads an accessible, matching report", async ({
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
  const pageUrl = page.url();
  await page.getByLabel("Child", { exact: true }).selectOption(childId);
  await expect(page.getByText(/Likes stories/)).toHaveCount(0);
  await page.getByLabel("Your password").fill("wrong");
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "That password is incorrect." }),
  ).toBeVisible();

  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  const dialog = page.getByRole("dialog");
  const reportHeading = page.getByRole("heading", {
    name: "Stored information",
  });
  await expect(reportHeading).toBeVisible();
  await expect(reportHeading).toBeFocused();
  await expect(page).toHaveURL(pageUrl);
  await expect(
    page.getByRole("heading", { name: "Review child data", level: 1 }),
  ).toBeVisible();
  await expect(page.getByLabel("Child", { exact: true })).toHaveValue(childId);
  await expect(dialog.locator("section[data-category]")).toHaveCount(12);
  await expect(
    dialog.locator("section[data-category='notes'] table"),
  ).toHaveCount(1);
  await expect(
    dialog.getByText("<b>Likes stories about the ocean</b>", { exact: true }),
  ).toBeVisible();
  const noteRow = dialog.getByRole("row").filter({ hasText: "Likes stories" });
  await expect(noteRow.locator("td").first()).toContainText(
    "A note you wrote about your child's reading",
  );
  await expect(
    dialog.getByRole("img", { name: "Child's selected character" }),
  ).toBeVisible();
  await expect(
    dialog.getByText("The Otter Who Waited", { exact: true }).first(),
  ).toBeVisible();
  await expect(dialog.getByText("Not for me", { exact: true })).toBeVisible();
  await expect(
    dialog.getByText("Too hard / too long", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText("Waiting for parent review", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText("12 January 2030 at 18:00 UTC", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByText(bookId, { exact: true })).toHaveCount(0);
  await expect(dialog.getByText("notForMe", { exact: true })).toHaveCount(0);
  await expect(dialog.getByText("tooHard", { exact: true })).toHaveCount(0);
  await expect(dialog.getByText("1-1", { exact: true })).toHaveCount(0);

  // Native modal focus containment includes the close, export and table controls.
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(
        () => document.activeElement?.closest("dialog") !== null,
      ),
    ).toBe(true);
  }

  const webpageCaptions = await dialog
    .locator("table caption")
    .allTextContents();
  await page.getByLabel("Confirm your password").fill(password);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download report" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("bookbuddies-child-data-report.html");
  const filePath = await file.path();
  if (!filePath) throw new Error("The downloaded report has no local path");
  const html = await readFile(filePath, "utf8");
  expect(html).toContain("<!doctype html>");
  expect(html).toContain("&lt;b&gt;Likes stories about the ocean&lt;/b&gt;");
  expect(html).toContain("The Otter Who Waited");
  expect(html).toContain("What it means and why we keep it");
  expect(html).not.toContain("Private sibling note");
  expect(html).not.toContain('"schemaVersion"');
  expect(html).not.toContain('"passwordHash"');

  // Parse and interact with the actual downloaded document, rather than merely
  // checking its filename or MIME type. It must work as an offline local file.
  // Playwright's temporary download path has no extension; save with the same
  // .html suffix a browser uses so Chromium parses rather than displays source.
  const savedReportPath = join(dirname(filePath), "bookbuddies-report.html");
  await copyFile(filePath, savedReportPath);
  const reportPage = await context.newPage();
  const externalRequests: string[] = [];
  reportPage.on("request", (request) => {
    if (/^https?:/.test(request.url())) externalRequests.push(request.url());
  });
  await reportPage.goto(pathToFileURL(savedReportPath).href);
  await expect(
    reportPage.getByRole("heading", { name: "Stored information" }),
  ).toBeVisible();
  await expect(reportPage.locator("section[data-category]")).toHaveCount(12);
  expect(await reportPage.locator("table caption").allTextContents()).toEqual(
    webpageCaptions,
  );
  await expect(
    reportPage.getByText("<b>Likes stories about the ocean</b>", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(reportPage.getByText("Private sibling note")).toHaveCount(0);
  const downloadedAvatar = reportPage.getByRole("img", {
    name: "Child's selected character",
  });
  await expect(downloadedAvatar).toHaveAttribute("src", /^data:image\//);
  expect(
    await downloadedAvatar.evaluate(
      (image: HTMLImageElement) => image.complete,
    ),
  ).toBe(true);
  expect(externalRequests).toEqual([]);
  const selectedText = await reportPage
    .getByText("<b>Likes stories about the ocean</b>", { exact: true })
    .evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return selection?.toString();
    });
  expect(selectedText).toBe("<b>Likes stories about the ocean</b>");

  await reportPage.setViewportSize({ width: 390, height: 844 });
  expect(
    await reportPage.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await reportPage.close();

  // Export refreshes the visible report; dismissing the modal clears it without
  // changing the URL or putting child data into client-side persistence.
  await expect(reportHeading).toBeVisible();
  await expect(page).toHaveURL(pageUrl);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText(/Likes stories/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Review data" })).toBeFocused();
  expect(await page.evaluate(() => window.localStorage.length)).toBe(0);
  expect(await page.evaluate(() => window.sessionStorage.length)).toBe(0);

  await page.getByLabel("Child", { exact: true }).selectOption(siblingId);
  await page.getByLabel("Your password").fill(password);
  await page.getByRole("button", { name: "Review data" }).click();
  await expect(
    page.getByText("Private sibling note", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Likes stories about the ocean/)).toHaveCount(0);
});
