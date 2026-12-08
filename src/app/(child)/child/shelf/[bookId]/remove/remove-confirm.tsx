"use client";

import { useEffect, useReducer, useRef } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import { Popup } from "@/app/_components/popup";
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
  const keepButton = useRef<HTMLButtonElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  // The pop-up opens on the safe choice. A modal dialog would otherwise focus its first
  // button, the removal on the left, so Enter would remove the book (§8.2.12). This runs
  // after the pop-up's own showModal, which is a layout effect.
  useEffect(() => {
    keepButton.current?.focus();
  }, []);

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
        <ActionRow
          main={
            <button
              type="button"
              className={buttonClass("primary")}
              onClick={onDone}
            >
              Back to my shelf
            </button>
          }
        />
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
      {/* The safe choice takes the main slot on a child's screen (§8.2.12). */}
      <ActionRow
        main={
          <button
            ref={keepButton}
            type="button"
            className={buttonClass("primary")}
            disabled={busy}
            onClick={onClose}
          >
            Keep it on my shelf
          </button>
        }
        secondary={
          <button
            type="button"
            className={buttonClass("danger")}
            disabled={busy}
            onClick={() => {
              void remove();
            }}
          >
            Remove from my shelf
          </button>
        }
      />
      <p role="status">{state.step === "pending" ? "Removing…" : ""}</p>
    </Popup>
  );
}
