import "server-only";
import { getBooksForShelf } from "@/server/catalog/books";
import { requireChild } from "@/server/identity-access/sessions";
import { isOnShelf } from "@/server/shelf/shelf-entries";
import { CHILD_SIGN_IN_PATH } from "../../../paths";

export type ChildRemoveView =
  | { redirect: string }
  | { notFound: true }
  | { state: "offShelf" }
  /** The payload: the book ID and title only (§8.2.11). */
  | { state: "confirm"; bookId: string; title: string };

/** The title when the Catalog does not return a book that is still on the shelf (1b). */
export const UNTITLED_BOOK = "this book";

/**
 * What the remove page shows (UC-SHLF-kid-remove-book steps 1 to 3, 1a, 1b), decided on
 * the server for every request (§8.1). `bookSegment` is the raw path segment. The child
 * is the session's, so `isOnShelf` alone decides 1a: an unknown, malformed or other
 * child's book is the same off-shelf state and reveals nothing about anyone else. A book
 * the Catalog does not return (a draft, or a blocked book whose entry survived) is still
 * offered, as "this book".
 */
export async function removeBookViewForChild(
  bookSegment: string,
): Promise<ChildRemoveView> {
  const session = await requireChild();
  if (!session.ok) {
    return session.error.code === "NOT_SIGNED_IN"
      ? { redirect: CHILD_SIGN_IN_PATH }
      : { notFound: true };
  }

  let bookId: string;
  try {
    bookId = decodeURIComponent(bookSegment);
  } catch {
    return { state: "offShelf" };
  }
  if (!(await isOnShelf(session.data.childId, bookId))) {
    return { state: "offShelf" };
  }

  const book = (await getBooksForShelf([bookId])).at(0);
  return { state: "confirm", bookId, title: book?.title ?? UNTITLED_BOOK };
}
