import { describe, expect, it } from "vitest";
import { booksPhrase, lineWording, summarySentence } from "./recap-wording";

// UC-PAR-view-growth-report (design/par.md, Tests "counts" and "wording").

describe("summary", () => {
  it("says zero as no books, one as 1 book, more as <n> books", () => {
    expect([0, 1, 2, 12].map(booksPhrase)).toEqual([
      "no books",
      "1 book",
      "2 books",
      "12 books",
    ]);
  });

  it("names the period and every count", () => {
    expect(
      summarySentence("Starfish", "week", {
        finished: 2,
        rated: 1,
        shelved: 0,
      }),
    ).toBe(
      "In the past week, Starfish finished 2 books, rated 1 book and added or moved no books on the shelf.",
    );
    expect(
      summarySentence("Starfish", "month", {
        finished: 0,
        rated: 0,
        shelved: 3,
      }),
    ).toBe(
      "In the past month, Starfish finished no books, rated no books and added or moved 3 books on the shelf.",
    );
  });
});

describe("wording", () => {
  it("renders each history line kind with its template; a finish names no parent", () => {
    const base = { bookId: "b1", title: "Owl Night" };
    expect(
      lineWording({ ...base, kind: "shelved", category: "readingNow" }, "Sam"),
    ).toBe("Owl Night is in Reading Now");
    expect(lineWording({ ...base, kind: "finished" }, "Sam")).toBe(
      "Finish confirmed: Owl Night",
    );
    expect(
      lineWording({ ...base, kind: "rated", rating: "lovedIt" }, "Sam"),
    ).toBe("Sam rated Owl Night: Loved it");
  });
});
