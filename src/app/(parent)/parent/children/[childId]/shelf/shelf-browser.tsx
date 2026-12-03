"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookDetails } from "@/app/_shelf/book-details";
import { capitalize, capitalizeList } from "@/app/_shelf/capitalize";
import { RATING_LABELS } from "@/app/_shelf/categories";
import { Popup } from "@/app/_shelf/popup";
import popup from "@/app/_shelf/popup.module.css";
import { ShelfBoard } from "@/app/_shelf/shelf-board";
import board from "@/app/_shelf/shelf-board.module.css";
import { PARENT_SORT_KEY, useSavedSort } from "@/app/_shelf/saved-sort";
import { sortShelves } from "@/app/_shelf/sort";
import type {
  ParentShelfView,
  ShelfBookView,
} from "@/server/shelf/parent-shelf";
import type { ShelfCategory } from "@/server/shelf/shelf-collections";
import { ReportForm } from "../report-book/report-form";
import reportStyles from "./report-popup.module.css";
import { RemoveConfirm } from "./[bookId]/remove/remove-confirm";

type Entry = ShelfBookView & { category: ShelfCategory };
// A copy of the entry: it stays on the pop-up after the shelf has lost it.
type Open = { kind: "details" | "remove" | "report"; entry: Entry };

function ReportPopup({
  childId,
  entry,
  nickname,
  onClose,
}: {
  childId: string;
  entry: Entry;
  nickname: string;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Popup label="Report a book" busy={busy} onClose={onClose}>
      <div className={reportStyles.report}>
        <ReportForm
          childId={childId}
          bookId={entry.bookId}
          title={entry.title}
          nickname={nickname}
          entry="shelf"
          onClose={onClose}
          onBusyChange={setBusy}
        />
      </div>
    </Popup>
  );
}

/**
 * Steps 3 to 6 of UC-SHLF-parent-view-shelf. The whole shelf arrives at once, so opening
 * a book makes no request and cannot hit a failed read halfway through a visit. This view
 * never writes (POST-2): Remove and Report open the pop-ups of their own use cases.
 */
export function ShelfBrowser({
  view,
  childId,
}: {
  view: ParentShelfView;
  childId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  // Chosen from the sort menu in the bar above (parent-bar.tsx).
  const [sort] = useSavedSort(PARENT_SORT_KEY);
  const { nickname } = view.child;
  const all = view.categories.flatMap((group) =>
    group.entries.map((entry) => ({ ...entry, category: group.category })),
  );
  const close = () => {
    setOpen(null);
  };
  /** After a pop-up that may have changed the shelf. */
  const closeAndReload = () => {
    setOpen(null);
    router.refresh();
  };

  function openPopup() {
    if (!open) return null;
    const { entry } = open;
    if (open.kind === "remove") {
      return (
        <RemoveConfirm
          key="remove"
          childId={childId}
          bookId={entry.bookId}
          title={entry.title}
          nickname={nickname}
          onClose={close}
          onDone={closeAndReload}
        />
      );
    }
    if (open.kind === "report") {
      return (
        <ReportPopup
          key="report"
          childId={childId}
          entry={entry}
          nickname={nickname}
          onClose={closeAndReload}
        />
      );
    }
    const finish = `/parent/children/${childId}/shelf/${encodeURIComponent(entry.bookId)}/finish`;
    return (
      <Popup key="details" label="Selected book" wide onClose={close}>
        <h2>{entry.title}</h2>
        <p>{entry.author}</p>
        <BookDetails
          details={[
            ["Series", entry.seriesName],
            ["Year published", String(entry.year)],
            ["Genres", capitalizeList(entry.genres)],
            ["Subjects", entry.subjects && capitalizeList(entry.subjects)],
            ["Moods", capitalizeList(entry.moods)],
            ["Format", capitalize(entry.format)],
            ["Length", capitalize(entry.length)],
            [
              "Suggested age",
              `${String(entry.ageMin)} to ${String(entry.ageMax)}`,
            ],
            ["Reading challenge", capitalize(entry.readingChallenge)],
            [
              "Book’s reading level",
              entry.readingLevel && capitalize(entry.readingLevel),
            ],
            [
              "Custom tags",
              entry.customTags && capitalizeList(entry.customTags),
            ],
            ["ISBN", entry.isbn],
          ]}
        />
        <div className={popup.status}>
          {entry.rating && (
            <p>
              Rating: <strong>{RATING_LABELS[entry.rating]}</strong>
            </p>
          )}
          {entry.confirmed && <p>Finish confirmed.</p>}
        </div>
        <div className={popup.buttons}>
          {(entry.confirmed || entry.category === "finished") && (
            <Link className={popup.primary} prefetch={false} href={finish}>
              {entry.confirmed ? "Edit note" : "Confirm finished"}
            </Link>
          )}
          <button
            type="button"
            className={popup.primary}
            onClick={() => {
              setOpen({ kind: "remove", entry });
            }}
          >
            Remove from shelf
          </button>
          <button
            type="button"
            className={popup.primary}
            onClick={() => {
              setOpen({ kind: "report", entry });
            }}
          >
            Report
          </button>
          <button type="button" className={popup.secondary} onClick={close}>
            Close
          </button>
        </div>
      </Popup>
    );
  }

  return (
    <main className={board.screen}>
      <div className={`${board.top} ${board.besideBar}`}>
        <h1>{nickname}’s shelf</h1>
      </div>
      {all.length === 0 && (
        <p className={board.message}>
          {nickname} has no books on the shelf yet.
        </p>
      )}
      {/* A new order starts each shelf from its left end. */}
      <ShelfBoard
        key={sort}
        shelves={sortShelves(view.categories, sort)}
        confirmedLabel="Finish confirmed"
        emptyText="Nothing here yet."
        onSelect={(bookId) => {
          const entry = all.find((found) => found.bookId === bookId);
          if (entry) setOpen({ kind: "details", entry });
        }}
      />
      {openPopup()}
    </main>
  );
}
