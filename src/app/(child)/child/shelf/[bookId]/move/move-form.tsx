"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ShelfCategory } from "@/server/shelf/shelf-collections";
import shelfStyles from "../../shelf.module.css";
import { moveBook } from "./actions";
import styles from "./move.module.css";

const CATEGORIES = [
  "readingNow",
  "wantToRead",
  "maybeLater",
  "finished",
] as const satisfies readonly ShelfCategory[];

const CATEGORY_LABELS: Record<ShelfCategory, string> = {
  readingNow: "Reading Now",
  wantToRead: "Want to Read",
  maybeLater: "Maybe Later",
  finished: "Finished",
};

export function MoveForm({
  bookId,
  title,
  category,
  awaitingConfirmation,
}: {
  bookId: string;
  title: string;
  category: ShelfCategory;
  awaitingConfirmation: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    moveBook.bind(null, bookId),
    null,
  );
  const needsRetraction =
    state?.ok && state.data.outcome === "retraction-required";

  return (
    <form className={styles.form} action={formAction}>
      <div className={shelfStyles.book}>
        <h2>{title}</h2>
        <p>
          Current category: <strong>{CATEGORY_LABELS[category]}</strong>
        </p>
        {awaitingConfirmation && (
          <p>A grown-up still needs to confirm this Finished book.</p>
        )}
      </div>

      {needsRetraction ? (
        <div className={shelfStyles.notice} role="alert">
          <p className={styles.message}>
            Moving this book out of Finished will cancel the grown-up’s
            confirmation request. Tap the new category again to confirm.
          </p>
        </div>
      ) : (
        state &&
        !state.ok && (
          <p className={styles.message} role="alert">
            {state.error.message}
          </p>
        )
      )}

      <input
        type="hidden"
        name="retractConfirmed"
        value={needsRetraction ? "true" : "false"}
      />
      <fieldset className={styles.choices} disabled={isPending}>
        <legend>Choose a category</legend>
        {CATEGORIES.map((option) => (
          <button
            className={`${shelfStyles.book} ${shelfStyles.choice} ${styles.choice}`}
            key={option}
            type="submit"
            name="category"
            value={option}
            aria-pressed={option === category}
            disabled={isPending}
          >
            <span>{CATEGORY_LABELS[option]}</span>
            {option === category && (
              <span className={styles.current} aria-hidden="true">
                Current
              </span>
            )}
          </button>
        ))}
      </fieldset>
      <p role="status">{isPending ? "Moving…" : ""}</p>
      <Link className={styles.cancel} href="/child/shelf">
        Cancel
      </Link>
    </form>
  );
}
