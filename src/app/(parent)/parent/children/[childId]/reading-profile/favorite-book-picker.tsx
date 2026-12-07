"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BookDetails } from "@/app/_shelf/book-details";
import { Popup } from "@/app/_components/popup";
import popup from "@/app/_components/popup.module.css";
import type { PickerBook } from "@/server/catalog/books";
import { searchFavoriteBooks } from "./actions";
import {
  addFavorite,
  createSearchSequence,
  isFull,
  removeFavorite,
} from "./favorite-picker-state";
import { MAX_FAVORITE_BOOKS, MIN_QUERY_LENGTH } from "./schema";
import styles from "./favorite-book-picker.module.css";

/** How long typing must pause before a search is sent (design/rec.md). */
const SEARCH_DELAY_MS = 250;

/** Shown when the action's promise rejects, as SEARCH_FAILED's sentence without an ID. */
const SEARCH_UNREACHABLE = "We couldn't search the books. Please try again.";

type Search =
  | { state: "idle" }
  | { state: "found"; books: PickerBook[] }
  // A refusal or failure: its sentence replaces the results (review of #199).
  | { state: "refused"; message: string };

/**
 * "Favorite books already read" (UC-REC-kid-onboarding step 4, issue #176): a search
 * box, the results, the shelf's book details pop-up, and the favorite books chosen so
 * far. The chosen books live in the form's state, so they survive a failed save (5a).
 */
export function FavoriteBookPicker({
  childId,
  chosen,
  onChosenChange,
}: {
  childId: string;
  chosen: PickerBook[];
  onChosenChange: (chosen: PickerBook[]) => void;
}) {
  const ids = useId();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ state: "idle" });
  // A search is on its way; the last results stay shown until it lands.
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<PickerBook | null>(null);
  const sequence = useRef(createSearchSequence());
  const searchBox = useRef<HTMLInputElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  // After a removal, the book whose X takes focus, or null for the search box.
  const focusAfterRemoval = useRef<string | null | undefined>(undefined);
  // The result that opened the pop-up, for focus when its row is gone.
  const openedFrom = useRef<string | null>(null);

  // A search 250 ms after typing stops; shorter text clears the results and sends
  // nothing. Every change moves the sequence on, so a late response is dropped.
  useEffect(() => {
    const sequenceNumber = sequence.current.next();
    const text = query.trim();
    if (text.length < MIN_QUERY_LENGTH) {
      setSearch({ state: "idle" });
      setBusy(false);
      return;
    }
    const timer = setTimeout(() => {
      setBusy(true);
      searchFavoriteBooks({ childId, query: text }).then(
        (result) => {
          if (!sequence.current.isLatest(sequenceNumber)) return;
          setBusy(false);
          if (result.ok) {
            setSearch({ state: "found", books: result.data.books });
            return;
          }
          const { message, errorId } = result.error;
          setSearch({
            state: "refused",
            message: errorId ? `${message} (Error ID: ${errorId})` : message,
          });
        },
        () => {
          if (!sequence.current.isLatest(sequenceNumber)) return;
          setBusy(false);
          setSearch({ state: "refused", message: SEARCH_UNREACHABLE });
        },
      );
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [childId, query]);

  // Focus after a removal: the next X, else the last one, else the search box.
  useEffect(() => {
    const target = focusAfterRemoval.current;
    if (target === undefined) return;
    focusAfterRemoval.current = undefined;
    const button = target ? removeButtons.current.get(target) : undefined;
    (button ?? searchBox.current)?.focus();
  }, [chosen]);

  // The dialog gives focus back to the result that opened it. If a search response
  // took that row away while the pop-up was open, the search box takes it instead.
  useEffect(() => {
    if (open || openedFrom.current === null) return;
    const stillListed =
      search.state === "found" &&
      search.books.some((book) => book.id === openedFrom.current);
    openedFrom.current = null;
    if (!stillListed) searchBox.current?.focus();
  }, [open, search]);

  function remove(book: PickerBook) {
    const index = chosen.findIndex((found) => found.id === book.id);
    const next = removeFavorite(chosen, book.id);
    focusAfterRemoval.current = next.at(index)?.id ?? next.at(-1)?.id ?? null;
    onChosenChange(next);
  }

  const close = () => {
    setOpen(null);
  };

  const alreadyChosen = open !== null && chosen.some((b) => b.id === open.id);
  const full = isFull(chosen);

  return (
    <fieldset className={styles.picker}>
      <legend>Favorite books already read</legend>
      <p className={styles.hint} id={`${ids}-hint`}>
        Choose up to {MAX_FAVORITE_BOOKS}. {chosen.length} chosen.
      </p>

      <label className={styles.searchLabel} htmlFor={`${ids}-search`}>
        Search by title or author
      </label>
      <input
        ref={searchBox}
        id={`${ids}-search`}
        name="favoriteBookSearch"
        className={styles.searchBox}
        type="search"
        autoComplete="off"
        spellCheck={false}
        aria-describedby={`${ids}-hint`}
        aria-controls={`${ids}-results`}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          // Enter searches as typing does; it never submits the reading profile.
          if (event.key === "Enter") event.preventDefault();
        }}
      />

      <div
        id={`${ids}-results`}
        className={styles.results}
        role="region"
        aria-label="Search results"
        aria-busy={busy}
      >
        <SearchResults
          search={search}
          onChoose={(book) => {
            openedFrom.current = book.id;
            setOpen(book);
          }}
        />
      </div>

      <h2 className={styles.listHeading} id={`${ids}-chosen`}>
        Favorite books
      </h2>
      <div
        className={styles.chosen}
        role="region"
        aria-labelledby={`${ids}-chosen`}
      >
        {chosen.length === 0 ? (
          <p className={styles.empty}>No favorite books added</p>
        ) : (
          <ul className={styles.list}>
            {chosen.map((book) => (
              <li key={book.id} className={styles.row}>
                <span className={styles.book}>
                  <span className={styles.title}>{book.title}</span>{" "}
                  <span className={styles.author}>by {book.author}</span>
                </span>
                <button
                  ref={(element) => {
                    if (element) removeButtons.current.set(book.id, element);
                    else removeButtons.current.delete(book.id);
                  }}
                  type="button"
                  className={styles.remove}
                  aria-label={`Remove ${book.title} from favorite books`}
                  onClick={() => {
                    remove(book);
                  }}
                >
                  <span aria-hidden="true">✕</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {open && (
        <Popup label="Selected book" wide onClose={close}>
          <h2>{open.title}</h2>
          <p>{open.author}</p>
          <BookDetails details={[["Series", open.seriesName]]} />
          <div className={popup.status}>
            {alreadyChosen ? (
              <p>Already in favorite books</p>
            ) : (
              full && (
                <p>You can choose up to {MAX_FAVORITE_BOOKS} favorite books.</p>
              )
            )}
          </div>
          {/* Close on the left, the main action on the right (§8.2.12). */}
          <div className={popup.buttons}>
            <button type="button" className={popup.secondary} onClick={close}>
              Close
            </button>
            {!alreadyChosen && (
              <button
                type="button"
                className={popup.primary}
                disabled={full}
                onClick={() => {
                  onChosenChange(addFavorite(chosen, open));
                  close();
                }}
              >
                Add to favorite books
              </button>
            )}
          </div>
        </Popup>
      )}
    </fieldset>
  );
}

function SearchResults({
  search,
  onChoose,
}: {
  search: Search;
  onChoose: (book: PickerBook) => void;
}) {
  // Nothing typed yet, or too little: the box is empty and its CSS hides it.
  if (search.state === "idle") return null;
  if (search.state === "refused") {
    return (
      <p className={styles.error} role="alert">
        {search.message}
      </p>
    );
  }
  if (search.books.length === 0) {
    return (
      <p className={styles.empty} role="status">
        No books match
      </p>
    );
  }
  return (
    <ul className={styles.list}>
      {search.books.map((book) => (
        // Keyed by book ID, so the row that opened the pop-up survives a response.
        <li key={book.id}>
          <button
            type="button"
            className={styles.result}
            onClick={() => {
              onChoose(book);
            }}
          >
            <span className={styles.title}>{book.title}</span>{" "}
            <span className={styles.author}>by {book.author}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
