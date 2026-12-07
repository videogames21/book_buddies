"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { BackLink } from "@/app/_components/back-link";
import { buttonClass } from "@/app/_components/buttons";
import { BookDetails } from "@/app/_shelf/book-details";
import { capitalize, capitalizeList } from "@/app/_shelf/capitalize";
import { CATEGORY_LABELS, RATING_LABELS } from "@/app/_shelf/categories";
import { Popup } from "@/app/_components/popup";
import popup from "@/app/_components/popup.module.css";
import { ShelfBoard } from "@/app/_shelf/shelf-board";
import board from "@/app/_shelf/shelf-board.module.css";
import { useSavedSort } from "@/app/_shelf/saved-sort";
import { sortShelves } from "@/app/_shelf/sort";
import { useLive } from "@/app/_shelf/use-live";
import { SortMenu } from "@/app/_shelf/sort-menu";
import type {
  ChildShelfEntry,
  ChildShelfNotice,
  ChildShelfView,
} from "@/server/shelf/child-shelf";
import type { ShelfCategory } from "@/server/shelf/shelf-collections";
import { CHILD_HOME_PATH, CHILD_SIGN_IN_PATH } from "../paths";
import { moveBook } from "./[bookId]/move/actions";
import { RateForm } from "./[bookId]/rate/rate-form";
import { RemoveConfirm } from "./[bookId]/remove/remove-confirm";
import { dismissChildNotice, loadChildShelf } from "./actions";

const OUTCOME_UNKNOWN =
  "We couldn’t check that it saved. Look at the book on your shelf before trying again.";

/**
 * A notice's wording. The removal wording is the team's, asked of the client in OI-71;
 * it gives no reason and names no one.
 */
function NoticeText({ notice }: { notice: ChildShelfNotice }) {
  if (notice.kind === "finish-declined") {
    return (
      <p>
        Whoops! Looks like you didn’t finish{" "}
        {notice.title ? <em>{notice.title}</em> : "your book"}. It went back to
        where it was.
      </p>
    );
  }
  return notice.title ? (
    <p>
      <em>{notice.title}</em> was taken off your shelf.
    </p>
  ) : (
    <p>A book was taken off your shelf.</p>
  );
}

/**
 * A pending notice. Only OK marks it seen. Escape or a tap outside puts it away for this
 * visit, and it comes back the next time the shelf is opened (3d, 3f).
 */
function NoticePopup({
  notice,
  onClose,
}: {
  notice: ChildShelfNotice;
  onClose: () => void;
}) {
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function dismiss() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await dismissChildNotice(notice.id);
      if (result.ok) {
        onClose();
        return;
      }
      const { code } = result.error;
      if (code === "NOT_SIGNED_IN" || code === "NOT_A_CHILD") {
        window.location.replace(CHILD_SIGN_IN_PATH);
        return;
      }
      setError(result.error.message);
    } catch {
      setError("That didn’t work. Try again or ask a grown-up.");
    }
    inFlight.current = false;
    setSaving(false);
  }

  return (
    <Popup label="Notice" busy={saving} onClose={onClose}>
      <NoticeText notice={notice} />
      {error && (
        <p className={popup.error} role="alert">
          {error}
        </p>
      )}
      <ActionRow
        main={
          <button
            type="button"
            className={buttonClass("primary")}
            disabled={saving}
            onClick={() => {
              void dismiss();
            }}
          >
            OK
          </button>
        }
      />
    </Popup>
  );
}

type Open =
  | { kind: "details"; bookId: string }
  | { kind: "where"; bookId: string }
  | { kind: "retract"; bookId: string; to: ShelfCategory }
  // A copy of the entry: the action refreshes the shelf while its pop-up is still open.
  | { kind: "remove"; entry: ChildShelfEntry }
  | { kind: "rate"; entry: ChildShelfEntry }
  | { kind: "message"; text: string };

/** A move shown before the server has answered, over the shelf it was made on. */
type Moving = { bookId: string; to: ShelfCategory; base: ChildShelfView };

function withMove(view: ChildShelfView, moving: Moving) {
  const entry = view.categories
    .flatMap((group) => group.entries)
    .find((found) => found.bookId === moving.bookId);
  if (!entry) return view.categories;
  return view.categories.map((group) => {
    const rest = group.entries.filter((other) => other !== entry);
    return {
      category: group.category,
      entries: group.category === moving.to ? [...rest, entry] : rest,
    };
  });
}

async function readShelf(): Promise<ChildShelfView | null> {
  const result = await loadChildShelf();
  if (result.ok) return result.data;
  const { code } = result.error;
  if (code === "NOT_SIGNED_IN" || code === "NOT_A_CHILD") {
    window.location.replace(CHILD_SIGN_IN_PATH);
  }
  return null;
}

/**
 * Steps 3 to 5 of UC-SHLF-kid-view-shelf and the moves of UC-SHLF-kid-move-book. The
 * whole shelf arrives at once, so opening a book makes no request and changes no
 * address. Every action happens in a pop-up over the shelf. The open page also picks up
 * changes made elsewhere, such as a parent confirming a finish.
 */
export function ShelfBrowser({
  view: loaded,
  nickname,
  sortKey,
}: {
  view: ChildShelfView;
  nickname: string;
  /** Where this browser keeps this child's shelf order. */
  sortKey: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [sort, setSort] = useSavedSort(sortKey);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [putAway, setPutAway] = useState<ReadonlySet<string>>(new Set());
  const inFlight = useRef(false);
  // Not while a move is being saved: an earlier shelf would put the book back on screen.
  const view = useLive(loaded, readShelf, () => inFlight.current);

  const entries = view.categories.flatMap((group) =>
    group.entries.map((entry) => ({ ...entry, category: group.category })),
  );
  const found = (bookId: string) =>
    entries.find((entry) => entry.bookId === bookId);
  const shown =
    moving?.base === view ? withMove(view, moving) : view.categories;
  const notice = view.notices.find((other) => !putAway.has(other.id));
  // A pop-up on a book that has since left the shelf counts as closed.
  const bookGone =
    (open?.kind === "details" || open?.kind === "where") && !found(open.bookId);

  function putBack(message?: string) {
    setMoving(null);
    setOpen(message ? { kind: "message", text: message } : null);
  }

  /** The book moves on screen at once; the server's answer keeps it or puts it back. */
  async function move(
    bookId: string,
    to: ShelfCategory,
    retractConfirmed = false,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setOpen(null);
    // A book awaiting confirmation stays on Finished until the child has said yes.
    const source = found(bookId);
    const mayAsk =
      !retractConfirmed && source?.category === "finished" && !source.confirmed;
    setMoving(mayAsk ? null : { bookId, to, base: view });
    try {
      const result = await moveBook({
        bookId,
        category: to,
        retractConfirmed,
      });
      if (result.ok) {
        const { outcome, awaitingConfirmation } = result.data;
        if (outcome === "retraction-required") {
          setMoving(null);
          setOpen({ kind: "retract", bookId, to });
        } else if (outcome === "unchanged") {
          putBack();
          router.refresh();
        } else if (awaitingConfirmation) {
          setOpen({
            kind: "message",
            text: "Ask a parent to confirm that you finished reading this book.",
          });
        }
        return;
      }
      const { code, message } = result.error;
      if (code === "NOT_SIGNED_IN" || code === "NOT_A_CHILD") {
        window.location.replace(CHILD_SIGN_IN_PATH);
        return;
      }
      putBack(message);
      if (code === "OUTCOME_UNKNOWN" || code === "FINISH_ALREADY_CONFIRMED") {
        router.refresh();
      }
    } catch {
      // The request may have reached the server, so this is not "nothing was saved".
      putBack(OUTCOME_UNKNOWN);
      router.refresh();
    } finally {
      inFlight.current = false;
    }
  }

  const close = () => {
    setOpen(null);
  };
  /** After a pop-up that may have changed the shelf, or found it already changed. */
  const closeAndReload = () => {
    setOpen(null);
    router.refresh();
  };

  function openPopup() {
    if (!open || bookGone) {
      return (
        notice && (
          <NoticePopup
            key={notice.id}
            notice={notice}
            onClose={() => {
              setPutAway((was) => new Set(was).add(notice.id));
            }}
          />
        )
      );
    }
    if (open.kind === "message") {
      return (
        <Popup key="message" label="Message" onClose={close}>
          <p role="status">{open.text}</p>
          <ActionRow
            main={
              <button
                type="button"
                className={buttonClass("primary")}
                onClick={close}
              >
                OK
              </button>
            }
          />
        </Popup>
      );
    }
    if (open.kind === "remove") {
      return (
        <RemoveConfirm
          key="remove"
          bookId={open.entry.bookId}
          title={open.entry.title}
          onClose={close}
          onDone={closeAndReload}
        />
      );
    }
    if (open.kind === "rate") {
      return (
        <RateForm
          key="rate"
          view={{
            bookId: open.entry.bookId,
            title: open.entry.title,
            rating: open.entry.rating,
            nickname,
          }}
          onClose={closeAndReload}
        />
      );
    }
    if (open.kind === "retract") {
      const cancel = () => {
        putBack();
      };
      return (
        <Popup key="retract" label="Take off Finished" onClose={cancel}>
          <p role="alert">
            Your grown-up hasn’t checked this book yet. Take it off Finished and
            put it in {CATEGORY_LABELS[open.to]}?
          </p>
          <ActionRow
            main={
              <button
                type="button"
                className={buttonClass("primary")}
                onClick={() => {
                  void move(open.bookId, open.to, true);
                }}
              >
                Yes, move it
              </button>
            }
            secondary={
              <button
                type="button"
                className={buttonClass("secondary")}
                onClick={cancel}
              >
                Keep it in Finished
              </button>
            }
          />
        </Popup>
      );
    }
    const entry = found(open.bookId);
    if (!entry) return null;
    if (open.kind === "where") {
      const back = () => {
        setOpen({ kind: "details", bookId: entry.bookId });
      };
      return (
        <Popup key="where" label="Move where?" onClose={back}>
          <h2>Move where?</h2>
          <div className={popup.actions}>
            {view.categories
              .filter((group) => group.category !== entry.category)
              .map(({ category }) => (
                <button
                  key={category}
                  type="button"
                  className={popup.primary}
                  onClick={() => {
                    void move(entry.bookId, category);
                  }}
                >
                  {CATEGORY_LABELS[category]}
                </button>
              ))}
          </div>
          <button type="button" className={popup.secondary} onClick={back}>
            Cancel
          </button>
        </Popup>
      );
    }
    return (
      <Popup key="details" label="Selected book" wide onClose={close}>
        <h2>{entry.title}</h2>
        <p>{entry.author}</p>
        <BookDetails
          details={[
            ["Series", entry.seriesName],
            ["Year", String(entry.year)],
            ["Genres", capitalizeList(entry.genres)],
            ["Moods", capitalizeList(entry.moods)],
            ["Format", capitalize(entry.format)],
            ["Length", capitalize(entry.length)],
          ]}
        />
        {entry.rating && (
          <p>
            My rating: <strong>{RATING_LABELS[entry.rating]}</strong>
          </p>
        )}
        <div className={popup.buttons}>
          {/* Only what the server listed for this entry (5a). */}
          {entry.actions
            .filter((action) => action !== "remove")
            .map((action) => (
              <button
                key={action}
                type="button"
                className={popup.primary}
                onClick={() => {
                  setOpen(
                    action === "move"
                      ? { kind: "where", bookId: entry.bookId }
                      : { kind: action, entry },
                  );
                }}
              >
                {{ move: "Move", rate: "Rate" }[action]}
              </button>
            ))}
          <button type="button" className={popup.secondary} onClick={close}>
            Close
          </button>
          {/* Last and in its own color, so it is not tapped in place of Move. */}
          {entry.actions.includes("remove") && (
            <button
              type="button"
              className={popup.danger}
              onClick={() => {
                setOpen({ kind: "remove", entry });
              }}
            >
              Remove
            </button>
          )}
        </div>
      </Popup>
    );
  }

  return (
    <main className={board.screen}>
      <BackLink href={CHILD_HOME_PATH} page="home" />
      <div className={board.top}>
        <h1>My Shelf</h1>
        <SortMenu sort={sort} explain onChange={setSort} />
      </div>
      {view.showFindBookMessage && (
        <p className={board.message}>
          Find a book you like and get ideas for what to read next!
        </p>
      )}
      {/* A new order starts each shelf from its left end. */}
      <ShelfBoard
        key={sort}
        shelves={sortShelves(shown, sort)}
        confirmedLabel="Finished"
        onSelect={(bookId) => {
          setOpen({ kind: "details", bookId });
        }}
        onDrop={(bookId, to) => {
          void move(bookId, to);
        }}
      />
      {openPopup()}
    </main>
  );
}
