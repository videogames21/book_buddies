"use client";

import { useActionState, useEffect, useState } from "react";
import popup from "@/app/_shelf/popup.module.css";
import { saveFinishNote } from "./actions";
import { finishNoteLength, MAX_FINISH_NOTE_LENGTH } from "./schema";
import styles from "./finish.module.css";

/**
 * UC-SHLF-par-finish-book 4c: the confirmed book's note, which the parent can change,
 * add or clear. The text stays in the box after any failed save (8a).
 */
export function FinishNoteForm({
  childId,
  bookId,
  note: savedNote,
  onRefresh,
  onBusyChange,
}: {
  childId: string;
  bookId: string;
  note: string | null;
  /** Reads the book's finish state again. Must keep the same identity between renders. */
  onRefresh: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}) {
  const [result, save, isSaving] = useActionState(saveFinishNote, null);
  const [note, setNote] = useState(savedNote ?? "");
  const [edited, setEdited] = useState(false);
  const length = finishNoteLength(note);
  const tooLong = length > MAX_FINISH_NOTE_LENGTH;
  const error = result && !result.ok ? result.error : null;
  // The pop-up can no longer save this note: the book was blocked or set back to
  // draft (OI-77), or it has no confirmation. The text stays, read-only.
  const closed =
    error?.code === "BOOK_NOT_AVAILABLE" ||
    error?.code === "FINISH_NOT_CONFIRMED";

  useEffect(() => {
    // Show the book as it now is without saying whether the note was saved (8a).
    if (error?.code === "OUTCOME_UNKNOWN") void onRefresh();
  }, [error?.code, onRefresh]);

  useEffect(() => {
    onBusyChange(isSaving);
  }, [isSaving, onBusyChange]);

  return (
    <form
      action={(form) => {
        setEdited(false);
        save(form);
      }}
      className={styles.form}
    >
      <input type="hidden" name="childId" value={childId} />
      <input type="hidden" name="bookId" value={bookId} />
      <p id="finish-note-purpose">
        Share anything that may help BookBuddies better understand your child's
        reading interests and provide more relevant recommendations. Please do
        not include personal, identifying, sensitive, or confidential
        information, such as full names, school names, addresses, or contact
        information.
      </p>
      <label htmlFor="finish-note-edit">Your note about this book</label>
      <textarea
        id="finish-note-edit"
        name="note"
        value={note}
        onChange={(event) => {
          setNote(event.target.value);
          setEdited(true);
        }}
        readOnly={isSaving || closed}
        aria-invalid={tooLong}
        aria-describedby="finish-note-purpose finish-note-edit-length"
      />
      <p id="finish-note-edit-length">
        {length} of {MAX_FINISH_NOTE_LENGTH} characters
      </p>
      {tooLong && (
        <p className={popup.error} role="alert">
          Keep the note to 250 characters or fewer.
        </p>
      )}
      {error && (
        <p className={popup.error} role="alert">
          {error.message}
        </p>
      )}
      {result?.ok && !edited && <p role="status">Saved</p>}
      <button
        type="submit"
        className={popup.primary}
        disabled={isSaving || closed || tooLong}
      >
        {isSaving ? "Saving…" : "Save note"}
      </button>
    </form>
  );
}
