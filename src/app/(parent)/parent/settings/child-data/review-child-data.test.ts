import { describe, expect, it } from "vitest";
import {
  buildChildDataReport,
  formatFieldLabel,
  formatRecordValue,
} from "./report-model";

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

  it("distinguishes different records for the same book in report expanders", () => {
    const at = "2026-12-01T18:00:00.000Z";
    const bookId = "book-1";
    const report = buildChildDataReport({
      schemaVersion: 1,
      generatedAt: at,
      childId: "reviewed-child",
      bookTitles: titles,
      categories: [
        {
          key: "shelf",
          label: "Shelf and history",
          purpose: "Book activity",
          records: [
            { bookId, category: "finished" },
            { bookId, confirmedAt: at },
          ],
        },
        {
          key: "reports",
          label: "Reports and exclusions",
          purpose: "Book reporting activity",
          records: [
            { bookId, kind: "report" },
            { bookId, kind: "exclusion" },
          ],
        },
        {
          key: "recommendations",
          label: "Recommendations and reactions",
          purpose: "Book preferences",
          records: [{ bookId, reaction: "notForMe" }],
        },
      ],
    });

    expect(
      report.map(({ records }) => records.map(({ summary }) => summary)),
    ).toEqual([
      [
        "The Otter Who Waited (shelf entry)",
        "The Otter Who Waited (finish confirmed)",
      ],
      ["The Otter Who Waited (report)", "The Otter Who Waited (exclusion)"],
      ["The Otter Who Waited"],
    ]);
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
