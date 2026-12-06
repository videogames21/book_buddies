import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { closeE2eDb, e2eDb, signInParent } from "./session-fixture";

// UC-PAR-view-growth-report steps 1-4, end to end (design/par.md, Tests). Invented test
// data only. Nothing in the app writes this history in one go, so the test puts it in.

// The browser tests share one database, so this spec removes its books and their
// records when it finishes, and its titles repeat no other spec's.
const createdBookIds: string[] = [];
const DAY = 86_400_000;

test.afterAll(async () => {
  const db = await e2eDb();
  const bookId = { $in: createdBookIds };
  await db.collection<{ _id: string }>("books").deleteMany({ _id: bookId });
  await db.collection("shelfEntries").deleteMany({ bookId });
  await db.collection("finishConfirmations").deleteMany({ bookId });
  await closeE2eDb();
});

async function insertChild(
  familyId: ObjectId,
  nickname: string,
  createdAt: Date,
) {
  const db = await e2eDb();
  const _id = randomUUID();
  await db
    .collection<{ _id: string; [field: string]: unknown }>("children")
    .insertOne({ _id, familyId, nickname, avatar: "1-1", createdAt });
  // Recommendation reads the age for its age band (design/par.md, risks).
  await db
    .collection("childIdentities")
    .insertOne({ childId: _id, age: 7, grade: "2", createdAt });
  return _id;
}

async function insertBook(title: string) {
  const db = await e2eDb();
  const _id = randomUUID();
  // The `books` validator requires every field below (design/adm.md, Data model).
  await db.collection("books").insertOne({
    _id: _id as never,
    title,
    author: "A. Writer",
    matchKey: `${title.toLowerCase()}a writer${_id}`,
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
  createdBookIds.push(_id);
  return _id;
}

test("steps 1-4: a parent opens View recap beside the second child, sees that child's week, switches to Past month and goes back to home", async ({
  context,
  page,
}) => {
  const { familyId } = await signInParent(context, {
    parentRole: "main",
    consentConfirmed: true,
  });
  const now = Date.now();
  await insertChild(familyId, "Comet", new Date(now - 60_000));
  const nova = await insertChild(familyId, "Nova", new Date(now));
  const db = await e2eDb();
  const recent = await insertBook("Recap Lantern Path");
  await db.collection("shelfEntries").insertOne({
    childId: nova,
    bookId: recent,
    category: "readingNow",
    movedAt: new Date(now - 2 * DAY),
  });
  const older = await insertBook("Recap Quiet Harbor");
  await db.collection("shelfEntries").insertOne({
    childId: nova,
    bookId: older,
    category: "finished",
    movedAt: new Date(now - 12 * DAY),
  });
  await db.collection("finishConfirmations").insertOne({
    childId: nova,
    bookId: older,
    confirmedByParentId: new ObjectId(),
    confirmedAt: new Date(now - 12 * DAY),
  });

  await page.goto("/parent");
  await expect(
    page.getByRole("heading", { name: "Your children" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View recap for Nova" }).click();

  await expect(page).toHaveURL(new RegExp(`/parent/children/${nova}/recap$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Nova’s recap" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Past week" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByText("Recap Lantern Path is in Reading Now"),
  ).toBeVisible();
  await expect(
    page.getByText("Finish confirmed: Recap Quiet Harbor"),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "Past month" }).click();
  await expect(page).toHaveURL(/\?period=month$/);
  await expect(
    page.getByText("Finish confirmed: Recap Quiet Harbor"),
  ).toBeVisible();
  await expect(
    page.getByText(
      "In the past month, Nova finished 1 book, rated no books and added or moved 1 book on the shelf.",
    ),
  ).toBeVisible();

  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/parent$/);
});
