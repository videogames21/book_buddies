"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type SubmitEvent,
} from "react";
import { Popup } from "@/app/_components/popup";
import popupStyles from "@/app/_components/popup.module.css";
import type { ChildDataSnapshot } from "@/shared/accounts-family/child-data";
import {
  endChildDataReview,
  exportChildData,
  reviewChildData,
} from "./actions";
import { buildReportFile, REPORT_FILENAME } from "./report-file";
import { buildChildDataReport, type ChildDataReport } from "./report-model";
import styles from "./report.module.css";

type ActiveConfirmation = {
  childId: string;
  token: string;
  expiresAt: string;
};

function ReportRecord({
  record,
}: {
  record: ChildDataReport[number]["records"][number];
}) {
  const table = (
    <table className={styles.table}>
      <caption>{record.heading}</caption>
      <thead>
        <tr>
          <th scope="col">Field</th>
          <th scope="col">Value</th>
        </tr>
      </thead>
      <tbody>
        {record.rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">{row.label}</th>
            <td>
              {row.avatar ? (
                <Image
                  src={row.avatar}
                  alt="Child's selected character"
                  width={72}
                  height={72}
                />
              ) : (
                row.value
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return record.summary ? (
    <details className={styles.record}>
      <summary>{record.summary}</summary>
      {table}
    </details>
  ) : (
    table
  );
}

function ReportTables({ report }: { report: ChildDataReport }) {
  return report.map(({ key, label, purpose, empty, fields, records }) => (
    <section className={styles.category} key={key} aria-label={label}>
      <h3>{label}</h3>
      <p>{purpose}</p>
      {fields.length > 0 && (
        <details className={styles.record}>
          <summary>What these fields mean</summary>
          <dl>
            {fields.map(({ label, explanation }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{explanation}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {records.length === 0 && <p>{empty}</p>}
      {records.map((record, index) => (
        <ReportRecord key={index} record={record} />
      ))}
    </section>
  ));
}

function offerDownload(file: Blob) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = REPORT_FILENAME;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }
}

export function ReviewChildData({
  children,
}: {
  children: { id: string; nickname: string }[];
}) {
  const selectorId = useId();
  const [childId, setChildId] = useState(
    children.length === 1 ? children[0].id : "",
  );
  const [report, setReport] = useState<ChildDataReport | null>(null);
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState("");
  const [canDownload, setCanDownload] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const inFlight = useRef(false);
  const pageActive = useRef(false);
  const reportBody = useRef<HTMLDivElement>(null);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);
  const confirmation = useRef<ActiveConfirmation | null>(null);
  const retryTimers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const revoke = useCallback(function revoke(
    value: ActiveConfirmation,
    retry: boolean,
  ) {
    const { childId, token, expiresAt } = value;
    function retryLater() {
      if (!retry || !pageActive.current || Date.now() >= Date.parse(expiresAt))
        return;
      const timer = setTimeout(() => {
        retryTimers.current.delete(timer);
        if (pageActive.current) revoke(value, true);
      }, 2000);
      retryTimers.current.add(timer);
    }

    void endChildDataReview({ childId, token }).then((result) => {
      if (!result.ok && result.error.code === "REVIEW_CLOSE_FAILED")
        retryLater();
    }, retryLater);
  }, []);

  const discard = useCallback(
    (retry: boolean) => {
      generation.current++;
      const current = confirmation.current;
      confirmation.current = null;
      if (current) revoke(current, retry);
    },
    [revoke],
  );

  const close = useCallback(() => {
    discard(true);
    setReport(null);
    setCanDownload(false);
    setFeedback("");
  }, [discard]);

  function closeDialog() {
    restoreFocus.current = true;
    close();
  }

  useLayoutEffect(() => {
    if (report || !restoreFocus.current) return;
    restoreFocus.current = false;
    const target = reviewButton.current?.disabled
      ? passwordField.current
      : reviewButton.current;
    target?.focus();
  }, [report]);

  useEffect(() => {
    pageActive.current = true;
    const clear = () => {
      // Clear the rendered records synchronously, including on a history-cache exit.
      if (reportBody.current) reportBody.current.hidden = true;
      discard(false);
      setReport(null);
      setCanDownload(false);
      setFeedback("");
      setMessage("");
    };
    window.addEventListener("pagehide", clear);
    return () => {
      pageActive.current = false;
      window.removeEventListener("pagehide", clear);
      discard(false);
      for (const timer of retryTimers.current) clearTimeout(timer);
      retryTimers.current.clear();
    };
  }, [discard]);

  async function submitReview(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    close();

    const request = generation.current;
    const form = event.currentTarget;
    const entry = new FormData(form).get("password");
    const password = typeof entry === "string" ? entry : "";
    form.reset();
    try {
      const result = await reviewChildData({ childId, password });
      if (!result.ok) {
        if (request === generation.current) setMessage(result.error.message);
        return;
      }
      const issued = { childId, ...result.data.confirmation };
      if (request !== generation.current) {
        revoke(issued, pageActive.current);
        return;
      }
      confirmation.current = issued;
      const snapshot = JSON.parse(result.data.json) as ChildDataSnapshot;
      setReport(buildChildDataReport(snapshot));
      setCanDownload(true);
    } catch {
      if (request === generation.current) {
        close();
        setMessage("We couldn't load the child's data. Try again.");
      }
    } finally {
      inFlight.current = false;
      if (pageActive.current) setBusy(false);
    }
  }

  async function download() {
    const current = confirmation.current;
    if (!current || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    setFeedback("");
    const request = generation.current;
    let consumed = false;
    try {
      const result = await exportChildData({
        childId: current.childId,
        token: current.token,
      });
      if (request !== generation.current) return;
      if (!result.ok) {
        if (
          result.error.code === "EXPORT_FAILED" ||
          result.error.code === "EXPORT_UNAVAILABLE"
        ) {
          setFeedback(result.error.message);
        } else {
          closeDialog();
          setMessage(result.error.message);
        }
        return;
      }
      consumed = true;
      confirmation.current = null;
      setCanDownload(false);
      const nextReport = buildChildDataReport(
        JSON.parse(result.data) as ChildDataSnapshot,
      );
      const file = await buildReportFile(nextReport);
      if (request !== generation.current) return;
      offerDownload(file);
      setReport(nextReport);
      setFeedback("Download offered.");
    } catch {
      if (request === generation.current) {
        closeDialog();
        setMessage(
          consumed
            ? "We couldn't create the file. Review the data again to download a copy."
            : "We couldn't complete the download. Review the data again to try.",
        );
      }
    } finally {
      inFlight.current = false;
      if (pageActive.current) setBusy(false);
    }
  }

  return (
    <>
      <p>
        Confirm your password to see what BookBuddies stores for a child and
        why. Each review allows one copy of the report.
      </p>
      <label htmlFor={selectorId}>Child</label>{" "}
      <select
        id={selectorId}
        value={childId}
        onChange={(event) => {
          close();
          setChildId(event.target.value);
          setMessage("");
        }}
      >
        <option value="">Choose a child</option>
        {children.map(({ id, nickname }) => (
          <option key={id} value={id}>
            {nickname}
          </option>
        ))}
      </select>
      <form key={childId} onSubmit={(event) => void submitReview(event)}>
        <p>
          <label>
            Your password{" "}
            <input
              ref={passwordField}
              type="password"
              name="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </label>
        </p>
        <button ref={reviewButton} disabled={busy || !childId}>
          Review data
        </button>
      </form>
      {message && <p role="alert">{message}</p>}
      {busy && !report && <p role="status">Checking your request…</p>}
      {report && (
        <Popup label="Stored information" onClose={closeDialog} wide>
          <div className={styles.report} ref={reportBody}>
            <h2>Stored information</h2>
            <ReportTables report={report} />
            <footer>
              <div className={popupStyles.buttons}>
                <button
                  className={popupStyles.secondary}
                  type="button"
                  onClick={closeDialog}
                >
                  Close report
                </button>
                <button
                  type="button"
                  className={popupStyles.primary}
                  disabled={busy || !canDownload}
                  onClick={() => void download()}
                >
                  Download child data
                </button>
              </div>
              {busy && <p role="status">Preparing your download…</p>}
              {feedback && <p role="status">{feedback}</p>}
            </footer>
          </div>
        </Popup>
      )}
    </>
  );
}
