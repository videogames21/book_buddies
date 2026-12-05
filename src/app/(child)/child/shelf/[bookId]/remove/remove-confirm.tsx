"use client";

import { useEffect, useReducer, useRef } from "react";
import { Popup } from "@/app/_shelf/popup";
import popup from "@/app/_shelf/popup.module.css";
import { CHILD_SIGN_IN_PATH } from "../../../paths";
import { removeBookFromMyShelf } from "./actions";
import {
  INITIAL_CHILD_REMOVE_STATE,
  nextChildRemoveState,
  SAVE_FAILED_MESSAGE,
  STOP_MESSAGES,
} from "./remove-state";

/**
 * UC-SHLF-kid-remove-book steps 3 to 6. Renders the steps of `remove-state.ts` and holds
 * no rule of its own. `onClose` is Cancel, with no request (3a); `onDone` goes back to a
 * shelf that has changed (step 6, 1a). An ended session goes to the child sign-in.
 */
export function RemoveConfirm({
  bookId,
  title,
  onClose,
  onDone,
}: {
  bookId: string;
  title: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [state, dispatch] = useReducer(
    nextChildRemoveState,
    INITIAL_CHILD_REMOVE_STATE,
  );
  const inFlight = useRef(false);
  const stoppedHeading = useRef<HTMLHeadingElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (state.step === "backToShelf") done.current();
    if (state.step === "signIn") window.location.replace(CHILD_SIGN_IN_PATH);
    if (state.step === "stopped") stoppedHeading.current?.focus();
  }, [state.step]);

  async function remove() {
    if (state.step !== "confirm" || inFlight.current) return;
    inFlight.current = true;
    dispatch({ type: "remove" });
    try {
      const result = await removeBookFromMyShelf({ bookId, confirmed: true });
      dispatch({
        type: "answer",
        answer: result.ok
          ? { ok: true }
          : { ok: false, code: result.error.code },
      });
    } catch {
      dispatch({ type: "rejected" });
    } finally {
      inFlight.current = false;
    }
  }

  if (state.step === "stopped") {
    return (
      <Popup label="Remove from shelf" onClose={onDone}>
        <h2 ref={stoppedHeading} tabIndex={-1}>
          {title}
        </h2>
        <p role="alert">{STOP_MESSAGES[state.reason]}</p>
        <button type="button" className={popup.primary} onClick={onDone}>
          Back to my shelf
        </button>
      </Popup>
    );
  }

  const busy = state.step !== "confirm";
  return (
    <Popup label="Remove from shelf" busy={busy} onClose={onClose}>
      <h2>
        Remove <em>{title}</em> from your shelf?
      </h2>
      <p>
        Any rating you gave and any finish your grown-up confirmed will stay
        saved. A finished mark comes back if you put the book back.
      </p>
      {state.step === "confirm" && state.saveFailed ? (
        <p role="alert">{SAVE_FAILED_MESSAGE}</p>
      ) : null}
      <div className={popup.actions}>
        <button
          type="button"
          className={popup.primary}
          disabled={busy}
          onClick={() => {
            void remove();
          }}
        >
          Remove from my shelf
        </button>
        <button
          type="button"
          className={popup.secondary}
          disabled={busy}
          onClick={onClose}
        >
          Keep it on my shelf
        </button>
      </div>
      <p role="status">{state.step === "pending" ? "Removing…" : ""}</p>
    </Popup>
  );
}
