"use client";

import Link from "next/link";
import { useReducer, useRef, useState } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass, type ButtonKind } from "@/app/_components/buttons";
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
} from "@/shared/accounts-family/book-report";
import { reportBook } from "./actions";
import {
  confirmedInput,
  INITIAL_REPORT_FORM,
  reportFormReducer,
  type ShownError,
} from "./report-form-state";
import styles from "./report.module.css";

function ErrorLine({ error }: { error: ShownError | null }) {
  if (!error) return null;
  return (
    <p className={styles.error} role="alert">
      {error.message}
      {error.errorId ? ` (Error ID: ${error.errorId})` : ""}
    </p>
  );
}

/** Where the parent tapped "Report": the shelf, or a recommendation batch under review. */
export type ReportEntry = "shelf" | "batch";

/** The wording that names where the parent started, for each entry point. */
const ENTRY_WORDING = {
  shelf: {
    back: (nickname: string) => `Back to ${nickname}’s shelf`,
    removal: "and will be taken off their shelf",
    checkHeading: "Check the shelf",
    checkWhere: "your child’s shelf",
  },
  batch: {
    back: (nickname: string) => `Back to ${nickname}’s recommendations`,
    removal: "and will be taken out of this recommendation batch",
    checkHeading: "Check the recommendations",
    checkWhere: "your child’s recommendations to review",
  },
} as const;

/**
 * UC-PAR-report-book steps 3 to 8. The form and the confirmation are two screens in the
 * browser; nothing is sent until "Confirm" (step 6). Shared by the shelf and batch entry
 * pages; `entry` picks the wording that names where the parent started, and `backPath`
 * is where Cancel goes (3b). On a page, the result shows under the page's back link
 * (step 8, §8.2.12); in a pop-up, the result's one button closes it.
 */
export function ReportForm({
  childId,
  bookId,
  title,
  nickname,
  backPath,
  entry,
  onClose,
  onBusyChange,
}: {
  childId: string;
  bookId: string;
  title: string;
  nickname: string;
  backPath?: string;
  entry: ReportEntry;
  /** Given by a pop-up: Cancel and Back close it instead of going to `backPath`. */
  onClose?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const wording = ENTRY_WORDING[entry];
  const [state, dispatch] = useReducer(reportFormReducer, INITIAL_REPORT_FORM);
  const inFlight = useRef(false);
  const [sending, setSending] = useState(false);
  const leave = (label: string, kind: ButtonKind) =>
    onClose ? (
      <button
        type="button"
        className={buttonClass(kind)}
        disabled={sending}
        onClick={onClose}
      >
        {label}
      </button>
    ) : (
      <Link className={buttonClass(kind)} href={backPath ?? ""}>
        {label}
      </Link>
    );
  // A pop-up has no back link, so its result screens need their own way out.
  const back = onClose ? (
    <ActionRow main={leave(wording.back(nickname), "primary")} />
  ) : null;

  async function confirm() {
    const input = confirmedInput(state, childId, bookId);
    if (!input || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    onBusyChange?.(true);
    try {
      const result = await reportBook(input);
      dispatch({
        type: "result",
        answer: result.ok ? { ok: true } : { ok: false, error: result.error },
      });
    } catch {
      dispatch({
        type: "result",
        answer: {
          ok: false,
          error: {
            code: "OUTCOME_UNKNOWN",
            message: `We couldn’t reach BookBuddies, so we don’t know whether the report was sent. Check ${wording.checkWhere} before trying again.`,
          },
        },
      });
    } finally {
      inFlight.current = false;
      setSending(false);
      onBusyChange?.(false);
    }
  }

  if (state.screen === "sent") {
    return (
      <section className={styles.panel} aria-live="polite">
        <h1>Report sent</h1>
        <p>
          Thank you. {title} will no longer appear for {nickname}.
        </p>
        {back}
      </section>
    );
  }

  if (state.screen === "stopped") {
    return (
      <section className={styles.panel}>
        <h1>
          {state.reason === "alreadyReported"
            ? "Already reported"
            : state.reason === "outcomeUnknown"
              ? wording.checkHeading
              : "The report was not sent"}
        </h1>
        <ErrorLine error={state.error} />
        {back}
      </section>
    );
  }

  if (state.screen === "confirm") {
    return (
      <section className={styles.panel}>
        <h1>Send this report?</h1>
        <ul className={styles.warning}>
          <li>This report is final. It cannot be undone.</li>
          <li>
            {title} will no longer appear for {nickname}, {wording.removal}.
          </li>
          <li>Sending a false report may be punished.</li>
        </ul>
        <ErrorLine error={state.error} />
        <ActionRow
          main={
            <button
              type="button"
              className={buttonClass("primary")}
              disabled={sending}
              onClick={() => {
                void confirm();
              }}
            >
              {sending ? "Sending…" : "Confirm"}
            </button>
          }
          secondary={
            <button
              type="button"
              className={buttonClass("secondary")}
              disabled={sending}
              onClick={() => {
                dispatch({ type: "back" });
              }}
            >
              Go back
            </button>
          }
        />
      </section>
    );
  }

  const { draft } = state;
  return (
    <form
      className={styles.panel}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        dispatch({ type: "continue" });
      }}
    >
      <h1>Report a book</h1>
      <p>
        Reporting <strong>{title}</strong> for <strong>{nickname}</strong>.
      </p>
      <fieldset>
        <legend>Reason</legend>
        {REPORT_REASONS.map((value) => (
          <label key={value} className={styles.choice}>
            <input
              type="radio"
              name="reason"
              value={value}
              checked={draft.reason === value}
              onChange={() => {
                dispatch({ type: "edit", draft: { ...draft, reason: value } });
              }}
            />
            {REPORT_REASON_LABELS[value]}
          </label>
        ))}
      </fieldset>
      <label className={styles.comment}>
        Comment (optional)
        <span className={styles.hint}>
          Please don’t include your child’s name or other details about them.
          Our team reads this comment.
        </span>
        <textarea
          rows={4}
          value={draft.comment}
          onChange={(event) => {
            dispatch({
              type: "edit",
              draft: { ...draft, comment: event.target.value },
            });
          }}
        />
      </label>
      <ErrorLine error={state.error} />
      <ActionRow
        main={
          <button type="submit" className={buttonClass("primary")}>
            Continue
          </button>
        }
        secondary={leave("Cancel", "secondary")}
      />
    </form>
  );
}
