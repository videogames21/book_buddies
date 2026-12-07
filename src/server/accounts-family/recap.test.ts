import { describe, expect, it } from "vitest";
import type { TimedHistoryLine } from "@/server/shelf/shelf-history";
import { countLines, keepBatches, keepLines, periodStart } from "./recap";

// UC-PAR-view-growth-report (design/par.md, Tests "period" and "counts"). Pure helpers
// with a fixed time in place of the clock. Invented titles only.

const NOW = new Date("2026-12-06T18:00:00Z");
const DAY = 86_400_000;
const ms = (date: Date, delta: number) => new Date(date.getTime() + delta);

const shelved = (
  at: Date,
  bookId: string,
  category: "wantToRead" | "finished" = "wantToRead",
): TimedHistoryLine => ({
  at,
  line: { kind: "shelved", bookId, title: bookId, category },
});
const finished = (at: Date, bookId: string): TimedHistoryLine => ({
  at,
  line: { kind: "finished", bookId, title: bookId },
});
const rated = (at: Date, bookId: string): TimedHistoryLine => ({
  at,
  line: { kind: "rated", bookId, title: bookId, rating: "likedIt" },
});

describe("period", () => {
  it("starts exactly 7 or 30 days before now", () => {
    expect(periodStart("week", NOW)).toEqual(new Date("2026-11-29T18:00:00Z"));
    expect(periodStart("month", NOW)).toEqual(new Date("2026-11-06T18:00:00Z"));
  });

  it("keeps a line at the start and drops one a millisecond before it", () => {
    const start = periodStart("week", NOW);
    expect(
      keepLines(
        [shelved(start, "at-start"), shelved(ms(start, -1), "before")],
        start,
      ).map(({ line }) => line.bookId),
    ).toEqual(["at-start"]);
  });

  it("keeps a batch confirmed at the start and drops one a millisecond before it, and one with no book left", () => {
    const start = periodStart("month", NOW);
    const book = { id: "b1", title: "T", author: "A" } as const;
    const batch = (batchId: string, confirmedAt: Date, books = [book]) => ({
      batchId,
      confirmedAt,
      books: books.map((b) => ({
        ...b,
        genres: [],
        subjects: [],
        moods: [],
        length: "short",
      })),
    });
    expect(
      keepBatches(
        [
          batch("empty", NOW, []),
          batch("at-start", start),
          batch("before", ms(start, -1)),
        ],
        start,
      ),
    ).toEqual([
      {
        batchId: "at-start",
        confirmedAt: start,
        books: [{ bookId: "b1", title: "T", author: "A" }],
      },
    ]);
  });
});

describe("counts", () => {
  it("count the kept lines, one per book and kind; a confirmed finish counts once, not also as shelved", () => {
    const start = periodStart("week", NOW);
    const recent = ms(NOW, -DAY);
    const kept = keepLines(
      [
        rated(recent, "done"),
        finished(recent, "done"),
        shelved(recent, "done", "finished"),
        // Moved twice in the period: one stored entry, one line.
        shelved(recent, "moved"),
        shelved(recent, "added"),
        shelved(ms(start, -1), "old"),
      ],
      start,
    );
    expect(kept.map(({ line }) => `${line.kind}:${line.bookId}`)).toEqual([
      "rated:done",
      "finished:done",
      "shelved:moved",
      "shelved:added",
    ]);
    expect(countLines(kept)).toEqual({ finished: 1, rated: 1, shelved: 2 });
  });

  it("a Finished line of a book confirmed before the period is still dropped, so the finish is not counted as shelved", () => {
    const start = periodStart("week", NOW);
    const kept = keepLines(
      [
        shelved(ms(NOW, -DAY), "done", "finished"),
        finished(ms(start, -DAY), "done"),
      ],
      start,
    );
    expect(countLines(kept)).toEqual({ finished: 0, rated: 0, shelved: 0 });
  });

  it("an empty period counts zero of each", () => {
    expect(countLines([])).toEqual({ finished: 0, rated: 0, shelved: 0 });
  });
});
