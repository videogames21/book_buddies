"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import popup from "@/app/_components/popup.module.css";
import { saveFinishNote, type FinishNoteActionResult } from "./actions";
import { finishNoteLength, MAX_FINISH_NOTE_LENGTH } from "./schema";
import styles from "./finish.module.css";

/**
 * UC-SHLF-par-finish-book 4c: the confirmed book's note, which the parent can change,
 * add or clear. The text stays in the box after any failed save (8a). When the system
 * cannot tell whether a save went through, the note read again is shown beside it.
 */
export function FinishNoteForm({
  childId,
  bookId,
  note: savedNote,
  readId,
  onRefresh,
  onBusyChange,
}: {
  childId: string;
  bookId: string;
  note: string | null;
  /** Changes every time the finish state is read. */
  readId: string;
  /** Reads the book's finish state again. Must keep the same identity between renders. */
  onRefresh: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}) {
  const [submission, save, isSaving] = useActionState<
    {
      readId: FormDataEntryValue | null;
      result: FinishNoteActionResult;
    } | null,
    FormData
  >(async (_previous, form) => {
    const submittedReadId = form.get("readId");
    const result = await saveFinishNote(null, form);
    return { readId: submittedReadId, result };
  }, null);
  const [isRefreshing, startRefresh] = useTransition();
  const [note, setNote] = useState(savedNote ?? "");
  const [edited, setEdited] = useState(false);
  const length = finishNoteLength(note);
  const tooLong = length > MAX_FINISH_NOTE_LENGTH;
  const result = submission?.result;
  const error = result && !result.ok ? result.error : null;
  const unknown = error?.code === "OUTCOME_UNKNOWN";
  const busy = isSaving || isRefreshing;
  // Only a read made since this save shows the book as it now is.
  const readAgain = unknown && !busy && submission?.readId !== readId;
  // The pop-up can no longer save this note: the book was blocked or set back to
  // draft (OI-77), or it has no confirmation. The text stays, read-only.
  const closed =
    error?.code === "BOOK_NOT_AVAILABLE" ||
    error?.code === "FINISH_NOT_CONFIRMED";

  useEffect(() => {
    // Show the book as it now is without saying whether the note was saved (8a).
    // Keyed on the submission, so each unknown result reads once.
    if (submission && !submission.result.ok) {
      if (submission.result.error.code === "OUTCOME_UNKNOWN")
        startRefresh(onRefresh);
    }
  }, [submission, onRefresh]);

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
      <input type="hidden" name="readId" value={readId} />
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
        readOnly={busy || closed}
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
      {readAgain && (
        <div role="status">
          {savedNote ? (
            <>
              <p>The note saved now:</p>
              <p>{savedNote}</p>
            </>
          ) : (
            <p>There's no saved note now.</p>
          )}
        </div>
      )}
      {result?.ok && !edited && <p role="status">Saved</p>}
      <button
        type="submit"
        className={popup.primary}
        disabled={busy || closed || tooLong}
      >
        {isSaving ? "Saving…" : "Save note"}
      </button>
    </form>
  );
}
