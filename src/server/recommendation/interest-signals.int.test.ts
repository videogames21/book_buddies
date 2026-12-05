import { Collection, ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertReaction } from "../../../tests/fixtures/reactions";
import { insertRating } from "../../../tests/fixtures/shelf";
import { resetDatabase } from "../../../tests/integration/db";
import type { InterestKey } from "./interests";

const { getInterestProfileForChild, INTEREST_STRENGTH_CAP } =
  await import("./interest-signals");
const { getDb } = await import("@/server/lib/db");

// UC-SHLF-kid-dashboard step 5 (design/shlf.md, Tests "5, strength" and "5c"). Invented
// data only. Signals and their weights are design/rec-field-values.md's.

const CHILD = "child-dashboard-1";

async function onboarding(childId: string, interests: InterestKey[]) {
  await getDb()
    .collection("readingProfiles")
    .insertOne({
      _id: new ObjectId(),
      childId,
      interests,
      favoriteBookIds: [],
      onboardingComplete: true,
      savedAt: new Date("2026-11-01T12:00:00Z"),
    });
}

/** A book with exactly these genres and no subjects, unless given. */
const book = (genres: string[], subjects: string[] = []) =>
  insertBook("active", "Moon Garden", { genres, subjects });

async function yesTo(childId: string, bookId: string) {
  await insertReaction({ childId, bookId, reaction: "yes" });
}

const profile = (childId = CHILD) => getInterestProfileForChild(childId);

beforeEach(async () => {
  await resetDatabase();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("getInterestProfileForChild (UC-SHLF-kid-dashboard 5)", () => {
  it("5, strength: a lone weak interest keeps its own size and is not stretched to 1", async () => {
    await onboarding(CHILD, ["fantasy"]);
    expect(await profile()).toEqual([
      { key: "fantasy", label: "fantasy", strength: 2 / INTEREST_STRENGTH_CAP },
    ]);
  });

  it("5, strength: a total at the cap gives 1, and above it stays 1", async () => {
    await onboarding(CHILD, ["fantasy"]);
    await yesTo(CHILD, await book(["fantasy"]));
    await yesTo(CHILD, await book(["fantasy"]));
    expect(await profile()).toEqual([
      { key: "fantasy", label: "fantasy", strength: 1 },
    ]);
    await yesTo(CHILD, await book(["fantasy"]));
    expect((await profile())[0].strength).toBe(1);
  });

  it("5, strength: an interest with only negative or zero signals is not shown", async () => {
    await onboarding(CHILD, ["adventure"]);
    // mystery: declined for its style, −2. realistic fiction: rated "It was okay", 0.
    // non-fiction: rated "Not for me", −1.
    await insertReaction({
      childId: CHILD,
      bookId: await book(["mystery"]),
      reaction: "notForMe",
      declineReason: "notMyStyle",
    });
    await insertRating(CHILD, await book(["realistic fiction"]), "okay");
    await insertRating(CHILD, await book(["non-fiction"]), "notForMe");
    expect((await profile()).map((i) => i.key)).toEqual(["adventure"]);
  });

  it("5c: more than six current interests gives the six strongest, strongest first, ties in the fixed list's order", async () => {
    // Every onboarding option: +2 to all six genres and to the subject "animals".
    await onboarding(CHILD, [
      "realistic-fiction",
      "fantasy",
      "animals",
      "adventure",
      "mystery",
      "non-fiction",
    ]);
    // non-fiction to 4, and "space" to 2.
    await yesTo(CHILD, await book(["non-fiction"], ["space"]));

    const interests = await profile();
    expect(interests.map((i) => i.key)).toEqual([
      "non-fiction",
      "realistic fiction",
      "fantasy",
      "animal story",
      "mystery",
      "adventure",
    ]);
    expect(interests[0].strength).toBe(4 / INTEREST_STRENGTH_CAP);
  });

  it("5b: no signals gives no interests; another child's signals never count", async () => {
    await onboarding("child-dashboard-2", ["fantasy"]);
    await yesTo("child-dashboard-2", await book(["mystery"]));
    expect(await profile()).toEqual([]);
  });

  it("2a: a failed read throws", async () => {
    await onboarding(CHILD, ["fantasy"]);
    vi.spyOn(Collection.prototype, "findOne").mockRejectedValueOnce(
      new Error("invented read failure"),
    );
    await expect(profile()).rejects.toThrow();
  });
});
