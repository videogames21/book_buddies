"use client";

import { useCallback, useEffect, useState } from "react";
import { Popup } from "@/app/_components/popup";
import popup from "@/app/_components/popup.module.css";
import type { RemovedBook } from "@/server/shelf/parent-shelf";
import { loadRemovedBooks } from "./actions";
import styles from "./removed-books-popup.module.css";

const LOAD_FAILED = "We couldn't read the removed books.";

/**
 * UC-SHLF-parent-view-shelf 3b: the books with a confirmed finish that are no longer on
 * the shelf, each with "Edit note" (UC-SHLF-par-finish-book 4c).
 */
export function RemovedBooksPopup({
  childId,
  onEditNote,
  onClose,
}: {
  childId: string;
  onEditNote: (bookId: string) => void;
  onClose: () => void;
}) {
  const [books, setBooks] = useState<RemovedBook[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailure(null);
    try {
      const result = await loadRemovedBooks(childId);
      if (result.ok) {
        setBooks(result.data);
      } else if (result.error.code === "NOT_SIGNED_IN") {
        window.location.replace("/sign-in");
      } else {
        setFailure(result.error.message);
      }
    } catch {
      setFailure(LOAD_FAILED);
    }
  }, [childId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <Popup label="Removed confirmed books" onClose={onClose}>
      <h2>Removed confirmed books</h2>
      {!books && !failure && <p role="status">Opening�</p>}
      {failure && (
        <>
          <p className={popup.error} role="alert">
            {failure}
          </p>
          <button
            type="button"
            className={popup.primary}
            onClick={() => {
              void load();
            }}
          >
            Try again
          </button>
        </>
      )}
      {books?.length === 0 && <p>No removed books have a confirmed finish.</p>}
      {books && books.length > 0 && (
        <>
          <p>
            Only books with a confirmed finish are listed here. Other removed
            books are not shown.
          </p>
          <ul className={styles.list}>
            {books.map((book) => (
              <li key={book.bookId}>
                <span>
                  <strong>{book.title}</strong>
                  <br />
                  {book.author}
                </span>
                <button
                  type="button"
                  className={popup.primary}
                  aria-label={`Edit note for ${book.title}`}
                  onClick={() => {
                    onEditNote(book.bookId);
                  }}
                >
                  Edit note
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" className={popup.secondary} onClick={onClose}>
        Close
      </button>
    </Popup>
  );
}
