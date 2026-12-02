"use client";

import {
  useId,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type SubmitEvent,
} from "react";
import { flushSync } from "react-dom";
import type { ChildDataSnapshot } from "@/shared/accounts-family/child-data";
import { exportChildData, reviewChildData } from "./actions";
import { createStandaloneReport, saveReport } from "./report-download";
import { ChildDataReport } from "./review-report";
import styles from "./review-child-data.module.css";

// Keep the existing pure presentation helpers available to callers and tests.
export { formatFieldLabel, formatRecordValue } from "./review-report";

export function ReviewChildData({
  children,
}: {
  children: { id: string; nickname: string }[];
}) {
  const selectorId = useId();
  const [childId, setChildId] = useState(
    children.length === 1 ? children[0].id : "",
  );
  const [snapshot, setSnapshot] = useState<ChildDataSnapshot | null>(null);
  const [message, setMessage] = useState("");
  const [busyAction, setBusyAction] = useState<"review" | "export" | null>(
    null,
  );
  const selection = useRef(0);
  const inFlight = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const reviewButtonRef = useRef<HTMLButtonElement>(null);
  const reviewFormRef = useRef<HTMLFormElement>(null);
  const exportFormRef = useRef<HTMLFormElement>(null);
  const busy = busyAction !== null;
  const childNickname =
    children.find((child) => child.id === childId)?.nickname ?? "your child";

  useEffect(() => {
    if (!snapshot) return;
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("#stored-information-title")?.focus();
  }, [snapshot]);

  useEffect(() => {
    const clearPrivateState = () => {
      selection.current += 1;
      inFlight.current = false;
      reviewFormRef.current?.reset();
      exportFormRef.current?.reset();
      if (dialogRef.current?.open) dialogRef.current.close();
      // Do not let the reviewed snapshot return through a restored bfcache page.
      flushSync(() => {
        setSnapshot(null);
        setMessage("");
        setBusyAction(null);
      });
    };
    const resetOnRestore = (event: PageTransitionEvent) => {
      if (event.persisted) clearPrivateState();
    };
    window.addEventListener("pagehide", clearPrivateState);
    window.addEventListener("pageshow", resetOnRestore);
    return () => {
      window.removeEventListener("pagehide", clearPrivateState);
      window.removeEventListener("pageshow", resetOnRestore);
      selection.current += 1;
    };
  }, []);

  function changeChild(nextChildId: string) {
    selection.current += 1;
    inFlight.current = false;
    setChildId(nextChildId);
    setSnapshot(null);
    setMessage("");
    setBusyAction(null);
    reviewFormRef.current?.reset();
    exportFormRef.current?.reset();
    if (dialogRef.current?.open) dialogRef.current.close();
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function trapDialogFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const dialog = event.currentTarget;
    const controls = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]',
      ),
    ).filter((element) => element.getClientRects().length > 0);
    if (controls.length === 0) return;
    const first = controls[0];
    const last = controls.at(-1) ?? first;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function dialogClosed() {
    selection.current += 1;
    inFlight.current = false;
    setSnapshot(null);
    setBusyAction(null);
    reviewFormRef.current?.reset();
    exportFormRef.current?.reset();
    reviewButtonRef.current?.focus();
  }

  async function submit(
    event: SubmitEvent<HTMLFormElement>,
    intent: "review" | "export",
  ) {
    event.preventDefault();
    if (inFlight.current || !childId) return;
    if (intent === "export" && !reportRef.current) return;
    inFlight.current = true;
    const request = ++selection.current;
    const form = event.currentTarget;
    const entry = new FormData(form).get("password");
    const password = typeof entry === "string" ? entry : "";
    form.reset();
    setBusyAction(intent);
    setMessage("");
    if (intent === "review") setSnapshot(null);

    try {
      const result = await (
        intent === "review" ? reviewChildData : exportChildData
      )({ childId, password });
      if (request !== selection.current) return;
      if (!result.ok) {
        if (
          result.error.code !== "EXPORT_FAILED" &&
          result.error.code !== "EXPORT_UNAVAILABLE"
        ) {
          setSnapshot(null);
          if (dialogRef.current?.open) dialogRef.current.close();
        }
        setMessage(result.error.message);
        return;
      }

      const freshSnapshot = JSON.parse(result.data) as ChildDataSnapshot;
      if (intent === "review") {
        setSnapshot(freshSnapshot);
        return;
      }

      // Render the newly authorized export snapshot before cloning it, so the
      // downloaded file and the visible report contain exactly the same values.
      flushSync(() => {
        setSnapshot(freshSnapshot);
      });
      if (!reportRef.current) throw new Error("Report is not available");
      const html = await createStandaloneReport(reportRef.current);
      if (request !== selection.current) return;
      saveReport(html);
    } catch {
      if (request === selection.current) {
        setMessage(
          intent === "review"
            ? "We couldn't load the child's data. Try again."
            : "We couldn't prepare the download. Try again.",
        );
      }
    } finally {
      if (request === selection.current) {
        inFlight.current = false;
        setBusyAction(null);
      }
    }
  }

  return (
    <>
      <section className={styles.selectorPanel} aria-label="Review child data">
        <p>
          Confirm your password to see what information we store for a child and
          why. The download contains the same information in a readable,
          printable document.
        </p>
        <label htmlFor={selectorId}>Child</label>
        <select
          id={selectorId}
          value={childId}
          onChange={(event) => {
            changeChild(event.target.value);
          }}
        >
          <option value="">Choose a child</option>
          {children.map(({ id, nickname }) => (
            <option key={id} value={id}>
              {nickname}
            </option>
          ))}
        </select>
        <form
          ref={reviewFormRef}
          key={childId}
          onSubmit={(event) => void submit(event, "review")}
          className={styles.reviewForm}
          aria-busy={busyAction === "review"}
        >
          <div>
            <label htmlFor="review-password">Your password</label>
            <input
              id="review-password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </div>
          <button
            ref={reviewButtonRef}
            className={styles.primaryButton}
            disabled={busy || !childId}
          >
            {busyAction === "review" ? "Checking password…" : "Review data"}
          </button>
        </form>
        <p className={styles.hint}>
          The report opens over this page. Closing it clears the data from this
          screen; reviewing or downloading never changes your child&apos;s
          records.
        </p>
        {!snapshot && message && (
          <p role="alert" className={styles.error}>
            {message}
          </p>
        )}
        {busy && !snapshot && (
          <p role="status" className={styles.hint}>
            Checking your request…
          </p>
        )}
      </section>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="stored-information-title"
        onKeyDown={trapDialogFocus}
        onClose={dialogClosed}
      >
        {snapshot && (
          <>
            <div className={styles.dialogActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={closeDialog}
              >
                Close report
              </button>
            </div>
            <section
              className={styles.downloadPanel}
              aria-labelledby="download-report-title"
            >
              <h3 id="download-report-title">Keep a readable copy</h3>
              <p id="download-report-description">
                Confirm your password again to download a self-contained HTML
                report. It has selectable text and can be printed or saved as a
                PDF by your browser.
              </p>
              <form
                ref={exportFormRef}
                onSubmit={(event) => void submit(event, "export")}
                className={styles.downloadForm}
                aria-busy={busyAction === "export"}
              >
                <div>
                  <label htmlFor="export-password">Confirm your password</label>
                  <input
                    id="export-password"
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                    aria-describedby="download-report-description"
                  />
                </div>
                <button className={styles.primaryButton} disabled={busy}>
                  {busyAction === "export"
                    ? "Preparing report…"
                    : "Download report"}
                </button>
              </form>
            </section>
            {message && (
              <p role="alert" className={styles.error}>
                {message}
              </p>
            )}
            <div ref={reportRef}>
              <ChildDataReport
                snapshot={snapshot}
                childNickname={childNickname}
              />
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
