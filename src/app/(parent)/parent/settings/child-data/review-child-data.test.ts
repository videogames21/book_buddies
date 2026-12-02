import { describe, expect, it } from "vitest";
import { formatFieldLabel, formatRecordValue } from "./review-child-data";
import { explainField } from "./review-report";

const titles = { "book-1": "The Otter Who Waited" };

describe("parent-facing child-data presentation", () => {
  it("shows catalog titles instead of book IDs for every book-reference shape", () => {
    expect(formatRecordValue("ratings", "bookId", "book-1", titles)).toBe(
      "The Otter Who Waited",
    );
    expect(
      formatRecordValue("recommendations", "bookIds", ["book-1"], titles),
    ).toBe("The Otter Who Waited");
    expect(
      formatRecordValue(
        "recommendations",
        "removedBookIds",
        ["book-1", "deleted-book"],
        titles,
      ),
    ).toBe(
      "The Otter Who Waited, Title unavailable (the book is no longer in the catalog)",
    );
    expect(formatRecordValue("identity", "favoriteBookIds", [], titles)).toBe(
      "None",
    );
  });

  it("uses the shared reaction and decline-reason labels, not internal codes", () => {
    expect(
      formatRecordValue("recommendations", "reaction", "notForMe", titles),
    ).toBe("Not for me");
    expect(
      formatRecordValue("recommendations", "declineReason", "tooHard", titles),
    ).toBe("Too hard / too long");
    expect(
      formatRecordValue("recommendations", "reaction", "maybeLater", titles),
    ).toBe("Maybe later");
  });

  it("explains neighboring category values and replaces raw field names", () => {
    expect(formatRecordValue("shelf", "category", "readingNow", titles)).toBe(
      "Reading Now",
    );
    expect(formatRecordValue("ratings", "value", "lovedIt", titles)).toBe(
      "Loved it",
    );
    expect(
      formatRecordValue("reports", "reason", "too-difficult", titles),
    ).toBe("Too difficult");
    expect(
      formatRecordValue("recommendations", "status", "pending", titles),
    ).toBe("Waiting for parent review");
    expect(formatRecordValue("identity", "avatar", "2", titles)).toBe(
      "Selected character",
    );
    expect(formatFieldLabel("identity", "favoriteBookIds")).toBe(
      "Favorite books",
    );
    expect(formatFieldLabel("identity", "readingLevelScale")).toBe(
      "Reading-level scale",
    );
  });

  it("gives every datum a plain-language explanation and a collection purpose", () => {
    const category = {
      key: "notes",
      label: "Parent notes",
      purpose: "Gives the recommender context.",
      records: [],
    };
    expect(explainField(category, "text")).toContain(
      "context for recommendations",
    );
    expect(explainField(category, "savedAt")).toBe("When you saved this note.");
    expect(explainField(category, "futureField")).toContain(category.purpose);
    expect(explainField({ ...category, key: "consent" }, "confirmedAt")).toBe(
      "When you confirmed your consent.",
    );
  });

  it("formats the parent review deadline in UTC", () => {
    expect(
      formatRecordValue(
        "recommendations",
        "handoffDeadline",
        "2026-12-01T18:00:00.000Z",
        titles,
      ),
    ).toBe("1 December 2026 at 18:00 UTC");
  });
});
