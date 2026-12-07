import type { PickerBook } from "@/server/catalog/books";
import { MAX_FAVORITE_BOOKS } from "./schema";

// The favorite-book picker's state rules (UC-REC-kid-onboarding step 4, issue #176;
// design/rec.md). Pure, so they are unit-tested apart from the component. The chosen
// books (ID, title, author) live in the form until Save, which sends the IDs only.

/** Adds a book to the end. A book already chosen, or one past the cap, changes nothing. */
export function addFavorite(
  chosen: readonly PickerBook[],
  book: PickerBook,
): PickerBook[] {
  if (
    chosen.length >= MAX_FAVORITE_BOOKS ||
    chosen.some((found) => found.id === book.id)
  ) {
    return [...chosen];
  }
  return [...chosen, book];
}

/** Takes a book out; the others keep their order. */
export function removeFavorite(
  chosen: readonly PickerBook[],
  bookId: string,
): PickerBook[] {
  return chosen.filter((book) => book.id !== bookId);
}

/** Whether the cap is reached, so the pop-up disables Add. */
export function isFull(chosen: readonly PickerBook[]): boolean {
  return chosen.length >= MAX_FAVORITE_BOOKS;
}

/**
 * Numbers each search request, so a response that is not the latest is dropped. A
 * cleared or shortened query also calls `next()`, so a response still on its way is
 * dropped too.
 */
export function createSearchSequence() {
  let latest = 0;
  return {
    next: () => ++latest,
    isLatest: (sequence: number) => sequence === latest,
  };
}
