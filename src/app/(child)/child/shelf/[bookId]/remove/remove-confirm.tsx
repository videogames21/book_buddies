"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useRef } from "react";
import styles from "../../../child.module.css";
import { CHILD_SHELF_PATH, CHILD_SIGN_IN_PATH } from "../../../paths";
import { removeBookFromMyShelf } from "./actions";
import {
  INITIAL_CHILD_REMOVE_STATE,
  nextChildRemoveState,
  SAVE_FAILED_MESSAGE,
  STOP_MESSAGES,
} from "./remove-state";

/** The large button every stopped screen and the 1a page end with. */
export function BackToMyShelf() {
  return (
    <Link className={styles.primary} href={CHILD_SHELF_PATH} prefetch={false}>
      Back to my shelf
    </Link>
  );
}

/**
 * UC-SHLF-kid-remove-book steps 3 to 6. Renders the steps of `remove-state.ts` and holds
 * no rule of its own. On `ok` the page replaces itself with the shelf, so Back does not
 * return to the confirmation (step 6); an ended session goes to the child sign-in the
 * same way, as the rating form does.
 */
export function RemoveConfirm({
  bookId,
  title,
}: {
  bookId: string;
  title: string;
}) {
  const router = useRouter();
  const [state, dispatch] = useReducer(
    nextChildRemoveState,
    INITIAL_CHILD_REMOVE_STATE,
  );
  const inFlight = useRef(false);
  const stoppedHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (state.step === "backToShelf") router.replace(CHILD_SHELF_PATH);
    if (state.step === "signIn") window.location.replace(CHILD_SIGN_IN_PATH);
    if (state.step === "stopped") stoppedHeading.current?.focus();
  }, [state.step, router]);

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
      <main className={styles.page}>
        <h1 ref={stoppedHeading} tabIndex={-1}>
          {title}
        </h1>
        <p role="alert">{STOP_MESSAGES[state.reason]}</p>
        <BackToMyShelf />
      </main>
    );
  }

  const busy = state.step !== "confirm";
  return (
    <main className={styles.page}>
      <h1>
        Remove <em>{title}</em> from your shelf?
      </h1>
      <p>
        Any rating you gave and any finish your grown-up confirmed will stay
        saved. A finished mark comes back if you put the book back.
      </p>
      {state.step === "confirm" && state.saveFailed ? (
        <p role="alert">{SAVE_FAILED_MESSAGE}</p>
      ) : null}
      <button
        type="button"
        className={styles.primary}
        disabled={busy}
        onClick={() => {
          void remove();
        }}
      >
        Remove from my shelf
      </button>
      <Link
        className={styles.secondary}
        href={CHILD_SHELF_PATH}
        prefetch={false}
      >
        Keep it on my shelf
      </Link>
      <p role="status">{state.step === "pending" ? "Removing…" : ""}</p>
    </main>
  );
}
