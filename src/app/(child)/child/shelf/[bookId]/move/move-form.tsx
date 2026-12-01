"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { ShelfCategory } from "@/server/shelf/shelf-collections";
import { CHILD_SHELF_PATH } from "../../../paths";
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
}: {
  bookId: string;
  title: string;
  category: ShelfCategory;
}) {
  const [state, formAction, isPending] = useActionState(
    moveBook.bind(null, bookId),
    null,
  );
  const retraction =
    state?.ok && state.data.outcome === "retraction-required"
      ? state.data
      : null;

  return (
    <form className={styles.form} action={formAction}>
      <div className={shelfStyles.book}>
        <h2>{title}</h2>
        <p>
          Current category: <strong>{CATEGORY_LABELS[category]}</strong>
        </p>
      </div>

      {retraction ? (
        <div className={shelfStyles.notice}>
          <p className={styles.message} role="alert">
            Your parent hasn't confirmed this yet. Do you want to retract your
            completion?
          </p>
          <p>Move to {CATEGORY_LABELS[retraction.category]}.</p>
          <button
            className={shelfStyles.choice}
            type="submit"
            name="retractCategory"
            value={retraction.category}
            disabled={isPending}
          >
            Retract completion
          </button>
        </div>
      ) : (
        state &&
        !state.ok && (
          <p className={styles.message} role="alert">
            {state.error.message}
          </p>
        )
      )}

      <fieldset className={styles.choices} disabled={isPending}>
        <legend>Choose a category</legend>
        {CATEGORIES.map((option) => (
          <button
            className={`${shelfStyles.book} ${shelfStyles.choice} ${styles.choice}`}
            key={option}
            type="submit"
            name="category"
            value={option}
            aria-current={option === category ? "true" : undefined}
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
      <Link className={styles.cancel} href={CHILD_SHELF_PATH}>
        Cancel
      </Link>
    </form>
  );
}
