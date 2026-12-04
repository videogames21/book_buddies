import type { ShelfCategory } from "@/server/shelf/shelf-collections";

export const SHELF_SORTS = [
  {
    value: "recent",
    label: "Most Recent Move",
    hint: "The book you moved last is at the end.",
  },
  {
    value: "titleAZ",
    label: "Alphabetical (A–Z)",
    hint: "Book names in ABC order.",
  },
  {
    value: "titleZA",
    label: "Alphabetical Inverse (Z–A)",
    hint: "Book names in backwards ABC order.",
  },
  {
    value: "yearOldest",
    label: "Year (Oldest–Newest)",
    hint: "The oldest books come first.",
  },
  {
    value: "yearNewest",
    label: "Year (Newest–Oldest)",
    hint: "The newest books come first.",
  },
] as const;

export type ShelfSort = (typeof SHELF_SORTS)[number]["value"];

type Sortable = { title: string; year: number };

const byTitle = (a: Sortable, b: Sortable) =>
  a.title.localeCompare(b.title, "en", { numeric: true, sensitivity: "base" });

const COMPARE: Record<
  Exclude<ShelfSort, "recent">,
  (a: Sortable, b: Sortable) => number
> = {
  titleAZ: byTitle,
  titleZA: (a, b) => byTitle(b, a),
  yearOldest: (a, b) => a.year - b.year || byTitle(a, b),
  yearNewest: (a, b) => b.year - a.year || byTitle(a, b),
};

/** Each shelf's books in the chosen order. `recent` is the order the server sent. */
export function sortShelves<Entry extends Sortable>(
  shelves: { category: ShelfCategory; entries: Entry[] }[],
  sort: ShelfSort,
): { category: ShelfCategory; entries: Entry[] }[] {
  if (sort === "recent") return shelves;
  return shelves.map((shelf) => ({
    ...shelf,
    entries: [...shelf.entries].sort(COMPARE[sort]),
  }));
}
