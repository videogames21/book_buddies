"use client";

import { useEffect, useReducer, useRef } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import { Popup } from "@/app/_components/popup";
import popup from "@/app/_components/popup.module.css";
import { removeBookFromShelf } from "./actions";
import {
  INITIAL_REMOVE_STATE,
  nextRemoveState,
  type ShownError,
  type StopReason,
} from "./remove-state";

const STOP_HEADINGS: Record<StopReason, string> = {
  alreadyOffShelf: "Already off the shelf",
  outcomeUnknown: "Check the shelf",
  consentNotConfirmed: "The book was not removed",
  refused: "The book was not removed",
};

function ErrorLine({ error }: { error: ShownError | null }) {
  if (!error) return null;
  return (
    <p className={popup.error} role="alert">
      {error.message}
      {error.errorId ? ` (Error ID: ${error.errorId})` : ""}
    </p>
  );
}

/**
 * UC-SHLF-parent-remove-book steps 3 to 6. Renders the steps of `remove-state.ts` and
 * holds no rule of its own. `onClose` is Cancel, with no request (3a); `onDone` goes
 * back to a shelf that may have changed. When the question gives way to "Book removed" or
 * a stopped screen, the pressed button is gone, so focus moves to the new heading.
 */
export function RemoveConfirm({
  childId,
  bookId,
  title,
  nickname,
  onClose,
  onDone,
}: {
  childId: string;
  bookId: string;
  title: string;
  nickname: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [state, dispatch] = useReducer(nextRemoveState, INITIAL_REMOVE_STATE);
  const inFlight = useRef(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (state.step === "removed" || state.step === "stopped") {
      resultHeading.current?.focus();
    }
  }, [state.step]);
  const back = (
    <ActionRow
      main={
        <button
          type="button"
          className={buttonClass("primary")}
          onClick={onDone}
        >
          Back to {nickname}’s shelf
        </button>
      }
    />
  );

  async function remove() {
    if (state.step !== "confirm" || inFlight.current) return;
    inFlight.current = true;
    dispatch({ type: "remove" });
    try {
      const result = await removeBookFromShelf({
        childId,
        bookId,
        confirmed: true,
      });
      dispatch({
        type: "result",
        answer: result.ok ? { ok: true } : { ok: false, error: result.error },
      });
    } catch {
      // The request may have reached the server, so this is not "nothing was saved".
      dispatch({
        type: "result",
        answer: {
          ok: false,
          error: {
            code: "OUTCOME_UNKNOWN",
            message:
              "We could not confirm the removal. It may have been saved, so check the shelf before trying again.",
          },
        },
      });
    } finally {
      inFlight.current = false;
    }
  }

  if (state.step === "removed") {
    return (
      <Popup label="Remove from shelf" onClose={onDone}>
        <h2 ref={resultHeading} tabIndex={-1}>
          Book removed
        </h2>
        <p role="status">
          {title} was removed from {nickname}’s shelf. {nickname} will be told.
        </p>
        {back}
      </Popup>
    );
  }

  if (state.step === "stopped") {
    return (
      <Popup label="Remove from shelf" onClose={onDone}>
        <h2 ref={resultHeading} tabIndex={-1}>
          {STOP_HEADINGS[state.reason]}
        </h2>
        <ErrorLine error={state.error} />
        {back}
      </Popup>
    );
  }

  const pending = state.step === "pending";
  return (
    <Popup label="Remove from shelf" busy={pending} onClose={onClose}>
      <h2>Remove from shelf?</h2>
      <p>
        Remove <strong>{title}</strong> from <strong>{nickname}</strong>’s
        shelf? {nickname} will be told the book was removed.
      </p>
      <ErrorLine error={pending ? null : state.error} />
      {/* Removing is the main action, styled as destructive (§8.2.12). */}
      <ActionRow
        main={
          <button
            type="button"
            className={buttonClass("danger")}
            disabled={pending}
            onClick={() => {
              void remove();
            }}
          >
            {pending ? "Removing…" : "Remove"}
          </button>
        }
        secondary={
          <button
            type="button"
            className={buttonClass("secondary")}
            disabled={pending}
            onClick={onClose}
          >
            Cancel
          </button>
        }
      />
    </Popup>
  );
}
