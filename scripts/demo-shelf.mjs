// Part of the local demo harness: one invented child with a filled shelf and
// recommendation history, stored in the demo's temporary database only.
import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";

export async function seedDemoShelf(db, { familyId, parentId, passwordHash }) {
  const books = db.collection("books");
  const picked = await books
    .find({ status: "active" })
    .sort({ title: 1 })
    .limit(25)
    .toArray();
  if (picked.length < 5) throw new Error("The demo shelf needs five books.");
  const [rated, wanted, waiting, finished, removed, ...more] = picked;
  // The seed catalog fills no series name. A numbered title gives the demo one.
  const [seriesName, number] = rated.title.split(" #");
  if (number) {
    await books.updateOne({ _id: rated._id }, { $set: { seriesName } });
  }

  const now = new Date();
  const minutesAgo = (minutes) => new Date(now.getTime() - minutes * 60 * 1000);
  const childId = randomUUID();
  await db.collection("children").insertOne({
    _id: childId,
    familyId,
    nickname: "Comet",
    avatar: "2",
    createdAt: now,
  });
  await db
    .collection("childIdentities")
    .insertOne({ childId, age: 8, grade: "3", createdAt: now });
  await db.collection("users").insertOne({
    _id: new ObjectId(),
    role: "child",
    username: "demo_reader",
    passwordHash,
    childId,
    createdAt: now,
  });

  // Newest move last within a category. Maybe Later stays empty (3a).
  await db.collection("shelfEntries").insertMany(
    [
      [rated, "readingNow"],
      [wanted, "wantToRead"],
      [waiting, "finished"],
      [finished, "finished"],
      // Enough more that Want to Read has to scroll.
      ...more.map((book) => [book, "wantToRead"]),
    ].map(([book, category], index) => ({
      childId,
      bookId: book._id,
      category,
      movedAt: minutesAgo(index),
    })),
  );
  // The other finished book has neither record, so it awaits confirmation (3c). The
  // second finish is 12 days old, so the parent recap's Past month shows more than its
  // Past week (UC-PAR-view-growth-report).
  for (const [book, value, at] of [
    [rated, "lovedIt", now],
    [finished, "likedIt", minutesAgo(12 * 24 * 60)],
  ]) {
    const key = { childId, bookId: book._id };
    await db.collection("finishConfirmations").insertOne({
      ...key,
      confirmedByParentId: parentId,
      confirmedAt: at,
    });
    await db.collection("ratings").insertOne({ ...key, value, ratedAt: at });
  }
  await db.collection("childNotices").insertMany([
    {
      childId,
      kind: "book-removed",
      bookId: removed._id,
      createdAt: minutesAgo(1),
    },
    {
      childId,
      kind: "finish-declined",
      declinedBookId: wanted._id,
      createdAt: now,
    },
  ]);

  const { insertedId: batchId } = await db
    .collection("recommendationBatches")
    .insertOne({
      childId,
      requestId: randomUUID(),
      source: "rules",
      status: "released",
      bookIds: [rated._id, removed._id],
      createdAt: minutesAgo(60),
      handoffDeadline: new Date(now.getTime() + 23 * 60 * 60 * 1000),
      releasedAt: minutesAgo(55),
    });
  await db.collection("recommendationReactions").insertMany([
    {
      childId,
      bookId: rated._id,
      reaction: "yes",
      batchIds: [batchId],
      reactedAt: minutesAgo(54),
    },
    {
      childId,
      bookId: removed._id,
      reaction: "notForMe",
      declineReason: "tooHard",
      batchIds: [batchId],
      reactedAt: minutesAgo(53),
    },
  ]);
}
