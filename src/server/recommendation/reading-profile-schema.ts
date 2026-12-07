import "server-only";
import type { Db } from "mongodb";
import { ensureCollection } from "@/server/lib/collections";

// The schema of Recommendation's `readingProfiles` (design/rec.md, Data model). Kept
// apart from reading-profiles.ts so the index setup script, which runs outside Next.js,
// loads no session code (as batch-schema.ts and book-report-schema.ts do).

// Recommendation's reading profiles: one document per child with a completed
// onboarding, keyed by the opaque child ID (design/rec.md, Data model). No name, age,
// grade or reading level lives here (KD-pii-segregation).
export const READING_PROFILES = "readingProfiles";

export async function ensureReadingProfileIndexes(db: Db): Promise<void> {
  await ensureCollection(db, READING_PROFILES, {
    bsonType: "object",
    required: [
      "_id",
      "childId",
      "interests",
      "favoriteBookIds",
      "onboardingComplete",
      "savedAt",
    ],
    additionalProperties: false,
    properties: {
      _id: { bsonType: "objectId" },
      childId: { bsonType: "string", minLength: 1 },
      interests: { bsonType: "array", items: { bsonType: "string" } },
      favoriteBookIds: { bsonType: "array", items: { bsonType: "string" } },
      onboardingComplete: { enum: [true] },
      savedAt: { bsonType: "date" },
    },
  });
  // The unique index is what makes "already complete" (1a) race-free (§8.2.8).
  await db
    .collection(READING_PROFILES)
    .createIndex({ childId: 1 }, { unique: true, name: "childId_unique" });
}
