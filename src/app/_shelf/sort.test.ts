import { describe, expect, it } from "vitest";
import { SHELF_SORTS, sortShelves, type ShelfSort } from "./sort";

const book = (title: string, year: number) => ({ title, year });
// In the order the server sends them: the last one was moved most recently.
const shelves = [
  {
    category: "readingNow" as const,
    entries: [
      book("banana 10", 1990),
      book("Cherry", 2020),
      book("apple", 2005),
      book("Banana 2", 1990),
    ],
  },
  { category: "finished" as const, entries: [] },
];
const titles = (sort: ShelfSort) =>
  sortShelves(shelves, sort)[0].entries.map((entry) => entry.title);

describe("sortShelves", () => {
  it.each<[ShelfSort, string[]]>([
    ["recent", ["banana 10", "Cherry", "apple", "Banana 2"]],
    ["titleAZ", ["apple", "Banana 2", "banana 10", "Cherry"]],
    ["titleZA", ["Cherry", "banana 10", "Banana 2", "apple"]],
    ["yearOldest", ["Banana 2", "banana 10", "apple", "Cherry"]],
    ["yearNewest", ["Cherry", "apple", "Banana 2", "banana 10"]],
  ])("%s orders a shelf", (sort, expected) => {
    expect(titles(sort)).toEqual(expected);
  });

  it("keeps every shelf and leaves the given list as it was", () => {
    const before = structuredClone(shelves);
    for (const { value } of SHELF_SORTS) {
      expect(
        sortShelves(shelves, value).map((shelf) => shelf.category),
      ).toEqual(["readingNow", "finished"]);
    }
    expect(shelves).toEqual(before);
  });
});
