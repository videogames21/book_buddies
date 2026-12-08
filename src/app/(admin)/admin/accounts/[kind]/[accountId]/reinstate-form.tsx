"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import { Popup } from "@/app/_components/popup";
import {
  canConfirmReinstatement,
  needsReloadAfter,
  REINSTATEMENT_REASON_LABELS,
  REINSTATEMENT_REASONS,
  type ReinstatementReason,
} from "@/shared/administration/reinstatement";
import { reinstateAccount } from "../../actions";
import styles from "../../accounts.module.css";

export type ReinstateFormProps = {
  accountKind: "child" | "parent";
  accountId: string;
  /** The own suspension the page showed; a newer one makes the action refuse. */
  suspensionId: string;
  escalationOpen: boolean;
  isMainParent: boolean;
};

/**
 * Steps 3 to 5 and 8: **Reinstate account** opens a pop-up (§8.2.12) with the three
 * reasons, none chosen, and Confirm disabled until one is (5b) and, with an open
 * escalation, until its box is ticked (2b). Cancel, Escape and a tap outside close it and
 * send nothing (5a). On `ok` it closes and the page reloads with the new status (step 8);
 * any refusal shows its message in the pop-up. When the page's status may be out of date
 * (the outcome is unknown, the suspension changed, or the account is no longer suspended)
 * Confirm becomes **Reload page**, because confirming again cannot help. A call that
 * fails in the browser may have reached the server and committed, so it says the outcome
 * is unknown rather than that nothing changed (review of #206).
 */
export function ReinstateForm(props: ReinstateFormProps) {
  const router = useRouter();
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReinstatementReason | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [needsReload, setNeedsReload] = useState(false);

  function close() {
    setOpen(false);
    setReason(null);
    setAcknowledged(false);
    setMessage(null);
    setNeedsReload(false);
  }

  function reload() {
    close();
    router.refresh();
  }

  async function submit() {
    if (!reason) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await reinstateAccount({
        accountKind: props.accountKind,
        accountId: props.accountId,
        suspensionId: props.suspensionId,
        reason,
        confirmed: true,
        escalationAcknowledged: acknowledged,
      });
      if (result.ok) {
        close();
        router.refresh();
      } else {
        setMessage(result.error.message);
        setNeedsReload(needsReloadAfter(result.error.code));
      }
    } catch {
      setMessage(
        "We couldn't confirm whether the account was reinstated. Reload the page to see its current status before trying again.",
      );
      setNeedsReload(true);
    } finally {
      setBusy(false);
    }
  }

  const ready = canConfirmReinstatement({
    reason,
    escalationOpen: props.escalationOpen,
    escalationAcknowledged: acknowledged,
  });

  return (
    <>
      <button
        className={buttonClass("primary")}
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Reinstate account
      </button>
      {open && (
        <Popup label="Reinstate account" onClose={close} busy={busy}>
          <form
            className={styles.popupBody}
            aria-labelledby={headingId}
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <h2 id={headingId}>Reinstate account</h2>
            <fieldset className={styles.choices}>
              <legend>Reason</legend>
              {REINSTATEMENT_REASONS.map((value) => (
                <label className={styles.choice} key={value}>
                  <input
                    type="radio"
                    name="reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => {
                      setReason(value);
                    }}
                  />
                  {REINSTATEMENT_REASON_LABELS[value]}
                </label>
              ))}
            </fieldset>
            {props.isMainParent && (
              <p>
                The family accounts suspended with this account are reinstated
                too. Any of them with a suspension of its own stays suspended.
              </p>
            )}
            {props.escalationOpen && (
              <>
                <p>
                  This suspension was escalated, and the escalation is still
                  open.
                </p>
                <label className={styles.choice}>
                  <input
                    type="checkbox"
                    checked={acknowledged}
                    onChange={(event) => {
                      setAcknowledged(event.target.checked);
                    }}
                  />
                  I have seen that the escalation is open
                </label>
              </>
            )}
            {message && <p role="alert">{message}</p>}
            <ActionRow
              secondary={
                <button
                  className={buttonClass("secondary")}
                  type="button"
                  disabled={busy}
                  onClick={close}
                >
                  Cancel
                </button>
              }
              main={
                needsReload ? (
                  <button
                    className={buttonClass("primary")}
                    type="button"
                    onClick={reload}
                  >
                    Reload page
                  </button>
                ) : (
                  <button
                    className={buttonClass("primary")}
                    type="submit"
                    disabled={!ready || busy}
                  >
                    {busy ? "Reinstating…" : "Confirm"}
                  </button>
                )
              }
            />
          </form>
        </Popup>
      )}
    </>
  );
}
