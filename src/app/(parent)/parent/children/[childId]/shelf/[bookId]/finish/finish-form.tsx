"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import popup from "@/app/_components/popup.module.css";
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

export type CloseLabel = "Close" | "Cancel" | "Done";

export function FinishForm({
  fields,
  onRefresh,
  onBusyChange,
  onCloseLabelChange,
}: {
  fields: Omit<FinishInput, "note"> | null;
  /** Reads the book's finish state again. Must keep the same identity between renders. */
  onRefresh: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
  /** Names the pop-up's closing button for the step on screen. */
  onCloseLabelChange: (label: CloseLabel) => void;
}) {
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
    if (needsRefresh) void onRefresh();
  }, [needsRefresh, onRefresh]);

  useEffect(() => {
    onBusyChange(isSaving);
  }, [isSaving, onBusyChange]);

  const saved = submission?.result.ok === true;
  // On the note step nothing is saved yet, so leaving it cancels the confirmation.
  const closeLabel: CloseLabel = saved
    ? "Done"
    : showNote && fields && !needsRefresh
      ? "Cancel"
      : "Close";
  useEffect(() => {
    onCloseLabelChange(closeLabel);
  }, [closeLabel, onCloseLabelChange]);

  const refreshButton = (
    <button
      type="button"
      className={popup.primary}
      disabled={isRefreshing}
      onClick={() => {
        startRefresh(onRefresh);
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
        <p className={popup.error} role="alert">
          {error.message}
        </p>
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
          <ActionRow
            main={
              <button
                type="button"
                className={buttonClass("primary")}
                disabled={locked}
                onClick={() => {
                  setShowNote(true);
                }}
              >
                Confirm finished
              </button>
            }
            secondary={
              <button
                type="submit"
                name="decision"
                value="decline"
                className={buttonClass("secondary")}
                disabled={locked}
              >
                {isSaving ? "Saving…" : "Not finished yet"}
              </button>
            }
          />
          {error && (
            <p className={popup.error} role="alert">
              {error.message}
            </p>
          )}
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
            <p className={popup.error} role="alert">
              Keep the note to 250 characters or fewer.
            </p>
          )}
          {error && (
            <p className={popup.error} role="alert">
              {error.message}
            </p>
          )}
          {needsRefresh ? (
            refreshButton
          ) : (
            <button
              type="submit"
              name="decision"
              value="confirm"
              className={popup.primary}
              disabled={locked || tooLong}
            >
              {isSaving ? "Saving…" : note.trim() ? "Save" : "Skip note"}
            </button>
          )}
        </>
      )}
    </form>
  );
}
