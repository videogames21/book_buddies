import { describe, expect, it } from "vitest";
import {
  addFavorite,
  createSearchSequence,
  isFull,
  removeFavorite,
} from "./favorite-picker-state";
import { MAX_FAVORITE_BOOKS } from "./schema";

// UC-REC-kid-onboarding 4, picker state (design/rec.md, Tests). Invented books.
const book = (n: number) => ({
  id: `book-${String(n)}`,
  title: `Title ${String(n)}`,
  author: "A. Writer",
});

describe("favorite picker state (UC-REC-kid-onboarding step 4, #176)", () => {
  it("adding a book lists it at the end", () => {
    expect(addFavorite([book(1)], book(2))).toEqual([book(1), book(2)]);
  });

  it("adding a book again changes nothing", () => {
    expect(addFavorite([book(1), book(2)], book(1))).toEqual([
      book(1),
      book(2),
    ]);
  });

  it("nothing is added past the cap", () => {
    const full = Array.from({ length: MAX_FAVORITE_BOOKS }, (_, i) => book(i));
    expect(isFull(full)).toBe(true);
    expect(isFull(full.slice(1))).toBe(false);
    expect(addFavorite(full, book(99))).toEqual(full);
  });

  it("removing takes the book out and keeps the others in order", () => {
    expect(removeFavorite([book(1), book(2), book(3)], "book-2")).toEqual([
      book(1),
      book(3),
    ]);
    expect(removeFavorite([book(1)], "book-1")).toEqual([]);
  });

  it("does not change the list it is given", () => {
    const chosen = [book(1)];
    addFavorite(chosen, book(2));
    removeFavorite(chosen, "book-1");
    expect(chosen).toEqual([book(1)]);
  });

  it("a search response that is not the latest is ignored", () => {
    const sequence = createSearchSequence();
    const first = sequence.next();
    const second = sequence.next();
    expect(sequence.isLatest(first)).toBe(false);
    expect(sequence.isLatest(second)).toBe(true);
    // A cleared query moves on too, so the response still on its way is dropped.
    sequence.next();
    expect(sequence.isLatest(second)).toBe(false);
  });
});
