"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type {
  RatingValue,
  ShelfCategory,
} from "@/server/shelf/shelf-collections";
import { CATEGORY_LABELS } from "./categories";
import styles from "./shelf-board.module.css";

export type BoardBook = {
  bookId: string;
  title: string;
  confirmed: boolean;
  /** A rated book's checkmark becomes a gold star. */
  rating: RatingValue | null;
};

export type BoardShelf = { category: ShelfCategory; entries: BoardBook[] };

/** How long a finger holds a book before it lifts. A quicker swipe scrolls the shelf. */
const HOLD_MS = 300;
/** How far a pointer may wander and still count as holding still. */
const SLOP_PX = 8;
/** Going left, a stop this close to the start goes all the way: an arrow and its gap. */
const NEAR_START_PX = 56;

/** The stand-in for a cover until the Catalog has one (`OI-65`). */
function firstLetter(title: string): string {
  return (Array.from(title.trim())[0] ?? "?").toUpperCase();
}

type Drag = {
  book: BoardBook;
  from: ShelfCategory;
  x: number;
  y: number;
  over: ShelfCategory | null;
};

function shelfAt(x: number, y: number): ShelfCategory | null {
  const found = document.elementFromPoint(x, y)?.closest("[data-shelf]");
  return (found?.getAttribute("data-shelf") as ShelfCategory | null) ?? null;
}

/** Press-and-hold on touch, or press-and-pull with a mouse, lifts a book. */
function useDrag(onDrop?: (bookId: string, to: ShelfCategory) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragging = useRef(false);
  const dropped = useRef(false);
  const stop = useRef<() => void>(() => {});

  // Registered up front: a listener added mid-touch cannot stop the browser scrolling.
  useEffect(() => {
    const hold = (event: TouchEvent) => {
      if (dragging.current) event.preventDefault();
    };
    document.addEventListener("touchmove", hold, { passive: false });
    return () => {
      document.removeEventListener("touchmove", hold);
      stop.current();
    };
  }, []);

  function press(
    event: ReactPointerEvent,
    book: BoardBook,
    from: ShelfCategory,
  ) {
    dropped.current = false;
    if (!onDrop || !event.isPrimary || event.button !== 0) return;
    stop.current();
    const touch = event.pointerType !== "mouse";
    const start = { x: event.clientX, y: event.clientY };
    let last = start;

    const lift = () => {
      dragging.current = true;
      setDrag({ book, from, ...last, over: from });
    };
    const timer = touch ? window.setTimeout(lift, HOLD_MS) : undefined;

    const move = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      const far = Math.hypot(last.x - start.x, last.y - start.y) > SLOP_PX;
      if (!dragging.current) {
        if (!far) return;
        // A finger that moves before the hold is up is swiping.
        if (touch) end();
        else lift();
        return;
      }
      setDrag({ book, from, ...last, over: shelfAt(last.x, last.y) });
    };
    const release = (e: PointerEvent) => {
      const lifted = dragging.current;
      end();
      if (!lifted) return;
      // The click that follows a drag must not open the book.
      dropped.current = true;
      const to = shelfAt(e.clientX, e.clientY);
      if (to && to !== from) onDrop(book.bookId, to);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !dragging.current) return;
      end();
      dropped.current = true;
    };
    function end() {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", escape);
      dragging.current = false;
      setDrag(null);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", escape);
    stop.current = end;
  }

  /** True once for the click that ends a drag. */
  function swallowClick(): boolean {
    const was = dropped.current;
    dropped.current = false;
    return was;
  }

  return { drag, press, swallowClick };
}

function Shelf({
  shelf,
  emptyText,
  confirmedLabel,
  target,
  liftedId,
  onSelect,
  onPress,
}: {
  shelf: BoardShelf;
  emptyText?: string;
  confirmedLabel: string;
  target: boolean;
  liftedId?: string;
  onSelect: (bookId: string) => void;
  onPress: (event: ReactPointerEvent, book: BoardBook) => void;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const { category, entries } = shelf;
  const label = CATEGORY_LABELS[category];
  const ids = entries.map((entry) => entry.bookId).join(" ");
  const shownIds = useRef(ids);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((was) =>
      was.left === left && was.right === right ? was : { left, right },
    );
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [measure, entries.length]);

  // A book that arrives may stand out of sight, so scroll to show it. An arrow that
  // then appears narrows the shelf, so show it again until the shelf is next touched.
  const showing = useRef<string | null>(null);
  useEffect(() => {
    const before = shownIds.current.split(" ");
    shownIds.current = ids;
    const arrived = ids.split(" ").find((id) => id && !before.includes(id));
    if (arrived) showing.current = arrived;
    if (showing.current) {
      document
        .getElementById(`shelf-book-${showing.current}`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    measure();
  }, [ids, more.left, more.right, measure]);

  function leaveBe() {
    showing.current = null;
  }

  function scroll(direction: 1 | -1) {
    const el = track.current;
    if (!el) return;
    const to = el.scrollLeft + direction * el.clientWidth * 0.8;
    // The left arrow takes room, so a step back can fall just short of the start.
    el.scrollTo({
      left: direction < 0 && to < NEAR_START_PX ? 0 : to,
      behavior: "smooth",
    });
  }

  return (
    <section
      aria-labelledby={`shelf-${category}`}
      data-shelf={category}
      className={target ? `${styles.shelf} ${styles.target}` : styles.shelf}
    >
      <h2 id={`shelf-${category}`} className={styles.label}>
        {label}
      </h2>
      <div
        className={styles.row}
        onPointerDownCapture={leaveBe}
        onWheelCapture={leaveBe}
        onKeyDownCapture={leaveBe}
      >
        {more.left && (
          <button
            type="button"
            className={styles.arrow}
            aria-label={`Scroll ${label} left`}
            onClick={() => {
              scroll(-1);
            }}
          >
            ←
          </button>
        )}
        {/* An empty shelf is its board and label, plus a message only if given. */}
        {entries.length === 0 ? (
          emptyText && <p className={styles.empty}>{emptyText}</p>
        ) : (
          <ul ref={track} className={styles.track} onScroll={measure}>
            {entries.map((book) => {
              const rated = book.confirmed && book.rating !== null;
              const mark = rated ? `${confirmedLabel}, Rated` : confirmedLabel;
              const waiting = category === "finished" && !book.confirmed;
              const classes = [
                styles.book,
                waiting && styles.waiting,
                book.bookId === liftedId && styles.lifted,
              ];
              return (
                <li key={book.bookId}>
                  <button
                    type="button"
                    id={`shelf-book-${book.bookId}`}
                    className={classes.filter(Boolean).join(" ")}
                    aria-label={
                      book.confirmed ? `${book.title}, ${mark}` : book.title
                    }
                    onPointerDown={(event) => {
                      onPress(event, book);
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                    }}
                    onClick={() => {
                      onSelect(book.bookId);
                    }}
                  >
                    <span aria-hidden="true">{firstLetter(book.title)}</span>
                    {book.confirmed && (
                      <span
                        className={
                          rated
                            ? `${styles.confirmed} ${styles.rated}`
                            : styles.confirmed
                        }
                        role="img"
                        aria-label={mark}
                      >
                        {rated ? "★" : "✓"}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {more.right && (
          <button
            type="button"
            className={styles.arrow}
            aria-label={`Scroll ${label} right`}
            onClick={() => {
              scroll(1);
            }}
          >
            →
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * The four shelves, in the order given. They share whatever height the screen leaves, so
 * all four show without the page scrolling. Dragging is on only when `onDrop` is given.
 */
export function ShelfBoard({
  shelves,
  confirmedLabel,
  emptyText,
  onSelect,
  onDrop,
}: {
  shelves: BoardShelf[];
  confirmedLabel: string;
  emptyText?: string;
  onSelect: (bookId: string) => void;
  onDrop?: (bookId: string, to: ShelfCategory) => void;
}) {
  const { drag, press, swallowClick } = useDrag(onDrop);
  return (
    <div className={styles.board}>
      {shelves.map((shelf) => (
        <Shelf
          key={shelf.category}
          shelf={shelf}
          emptyText={emptyText}
          confirmedLabel={confirmedLabel}
          target={
            drag !== null &&
            drag.over === shelf.category &&
            drag.from !== shelf.category
          }
          liftedId={drag?.book.bookId}
          onSelect={(bookId) => {
            if (!swallowClick()) onSelect(bookId);
          }}
          onPress={(event, book) => {
            press(event, book, shelf.category);
          }}
        />
      ))}
      {drag && (
        <div
          className={styles.ghost}
          style={{ left: drag.x, top: drag.y }}
          aria-hidden="true"
        >
          {firstLetter(drag.book.title)}
        </div>
      )}
    </div>
  );
}
