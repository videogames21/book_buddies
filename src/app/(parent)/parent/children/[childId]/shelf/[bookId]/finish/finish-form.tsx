"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { confirmFinish, type FinishActionResult } from "./actions";
import { finishNoteLength, MAX_FINISH_NOTE_LENGTH } from "./schema";
import type { FinishInput } from "@/server/shelf/finish";
import styles from "./finish.module.css";

type FinishSubmission = {
  attemptId: FormDataEntryValue | null;
  result: FinishActionResult;
};

export function FinishForm({
  fields,
}: {
  fields: Omit<FinishInput, "note"> | null;
}) {
  const router = useRouter();
  const [submission, save, isSaving] = useActionState<
    FinishSubmission | null,
    FormData
  >(async (_previous, form) => {
    const attemptId = form.get("attemptId");
    const result = await confirmFinish(null, form);
    return { attemptId, result };
  }, null);
  const [isRefreshing, startRefresh] = useTransition();
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState("");
  const length = finishNoteLength(note);
  const tooLong = length > MAX_FINISH_NOTE_LENGTH;

  // Refresh can supply a fresh form while preserving the draft and action state.
  const error =
    submission &&
    !submission.result.ok &&
    (!fields || submission.attemptId === fields.attemptId)
      ? submission.result.error
      : null;
  const needsRefresh =
    error?.code === "OUTCOME_UNKNOWN" ||
    error?.code === "FINISH_ALREADY_DECIDED" ||
    error?.code === "FINISH_NOT_WAITING" ||
    error?.code === "BOOK_NOT_AVAILABLE";
  const locked = isSaving || isRefreshing || needsRefresh;

  useEffect(() => {
    if (needsRefresh) router.refresh();
  }, [needsRefresh, router]);

  if (submission?.result.ok)
    return (
      <p role="status">
        Finished confirmed. Your child can now rate this book.
      </p>
    );
  if (!fields) {
    return error ? (
      <>
        <p role="alert">{error.message}</p>
        {error.code === "FINISH_ALREADY_DECIDED" && note !== "" && (
          <label className={styles.note}>
            Your note wasn't saved
            <textarea value={note} readOnly />
          </label>
        )}
      </>
    ) : null;
  }

  return (
    <form action={save} className={styles.form}>
      <input type="hidden" name="childId" value={fields.childId} />
      <input type="hidden" name="bookId" value={fields.bookId} />
      <input
        type="hidden"
        name="expectedEntryId"
        value={fields.expectedEntryId}
      />
      <input
        type="hidden"
        name="expectedWriteVersion"
        value={fields.expectedWriteVersion}
      />
      <input type="hidden" name="attemptId" value={fields.attemptId} />
      {!showNote ? (
        <button
          type="button"
          onClick={() => {
            setShowNote(true);
          }}
        >
          Confirm finished
        </button>
      ) : (
        <>
          <p id="finish-note-purpose">
            Share anything that may help BookBuddies better understand your
            child's reading interests and provide more relevant recommendations.
            Please do not include personal, identifying, sensitive, or
            confidential information, such as full names, school names,
            addresses, or contact information.
          </p>
          <label htmlFor="finish-note">
            {error?.code === "FINISH_ALREADY_DECIDED"
              ? "Your note wasn't saved"
              : "Note (optional)"}
          </label>
          <textarea
            id="finish-note"
            name="note"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
            readOnly={locked}
            aria-invalid={tooLong}
            aria-describedby="finish-note-purpose finish-note-length"
          />
          <p id="finish-note-length">
            {length} of {MAX_FINISH_NOTE_LENGTH} characters
          </p>
          {tooLong && (
            <p role="alert">Keep the note to 250 characters or fewer.</p>
          )}
          {error && <p role="alert">{error.message}</p>}
          {needsRefresh ? (
            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => {
                startRefresh(() => {
                  router.refresh();
                });
              }}
            >
              Refresh book status
            </button>
          ) : (
            <button type="submit" disabled={locked || tooLong}>
              {isSaving ? "Saving…" : "Save"}
            </button>
          )}
        </>
      )}
    </form>
  );
}
