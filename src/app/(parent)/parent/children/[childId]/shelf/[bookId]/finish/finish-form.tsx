"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import {
  confirmFinish,
  declineFinish,
  type DeclineActionResult,
  type FinishActionResult,
} from "./actions";
import { finishNoteLength, MAX_FINISH_NOTE_LENGTH } from "./schema";
import type { FinishInput } from "@/server/shelf/finish";
import styles from "./finish.module.css";

type FinishSubmission = {
  attemptId: FormDataEntryValue | null;
  decision: "confirm" | "decline";
  result: FinishActionResult | DeclineActionResult;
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
    // The submitting button names the decision: "Save" confirms (step 8) and
    // "Not finished yet" declines (4b). Both send the same page fields.
    if (form.get("decision") === "decline") {
      return {
        attemptId,
        decision: "decline",
        result: await declineFinish(null, form),
      };
    }
    return {
      attemptId,
      decision: "confirm",
      result: await confirmFinish(null, form),
    };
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

  const refreshButton = (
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
  );

  if (submission?.result.ok)
    return submission.decision === "decline" ? (
      <p role="status">
        Saved. The book went back on your child's shelf, and they'll see a note
        about it.
      </p>
    ) : (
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
        <>
          <div className={styles.decisions}>
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                setShowNote(true);
              }}
            >
              Confirm finished
            </button>
            <button
              type="submit"
              name="decision"
              value="decline"
              disabled={locked}
            >
              {isSaving ? "Saving…" : "Not finished yet"}
            </button>
          </div>
          {error && <p role="alert">{error.message}</p>}
          {needsRefresh && refreshButton}
        </>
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
            refreshButton
          ) : (
            <button
              type="submit"
              name="decision"
              value="confirm"
              disabled={locked || tooLong}
            >
              {isSaving ? "Saving…" : "Save"}
            </button>
          )}
        </>
      )}
    </form>
  );
}
