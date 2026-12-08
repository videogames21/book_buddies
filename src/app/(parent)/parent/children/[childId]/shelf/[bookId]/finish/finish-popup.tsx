"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { CATEGORY_LABELS } from "@/app/_shelf/categories";
import { Popup } from "@/app/_components/popup";
import popup from "@/app/_components/popup.module.css";
import { avatarSrc } from "@/server/accounts-family/avatars";
import { loadFinish, type FinishDetails } from "./actions";
import { FinishForm, type CloseLabel } from "./finish-form";
import { FinishNoteForm } from "./note-form";
import styles from "./finish.module.css";

const LOAD_FAILED = "We couldn't open that book. Try again.";

/** UC-SHLF-par-finish-book in a pop-up over the child's shelf. */
export function FinishPopup({
  childId,
  bookId,
  onClose,
}: {
  childId: string;
  bookId: string;
  onClose: () => void;
}) {
  const [details, setDetails] = useState<FinishDetails | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [closeLabel, setCloseLabel] = useState<CloseLabel>("Close");

  // A failed read keeps what is on screen, so a typed note is never thrown away.
  const load = useCallback(async () => {
    try {
      const result = await loadFinish(childId, bookId);
      if (result.ok) {
        setDetails(result.data);
        setFailure(null);
      } else if (result.error.code === "NOT_SIGNED_IN") {
        window.location.replace("/sign-in");
      } else {
        setFailure(result.error.message);
      }
    } catch {
      setFailure(LOAD_FAILED);
    }
  }, [childId, bookId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const state = details?.state;
  return (
    <Popup label="Confirm finished" busy={busy} onClose={onClose}>
      <h2>Confirm finished</h2>
      {!details && !failure && <p role="status">Opening…</p>}
      {failure && (
        <>
          <p className={popup.error} role="alert">
            {failure}
          </p>
          <button
            type="button"
            className={popup.primary}
            onClick={() => {
              void load();
            }}
          >
            Try again
          </button>
        </>
      )}
      {state?.kind === "not-waiting" && (
        <>
          <p>This book isn't waiting for a decision any more.</p>
          <p>
            {state.category
              ? `It's in ${CATEGORY_LABELS[state.category]}.`
              : "It's no longer on the shelf."}
          </p>
        </>
      )}
      {state?.kind === "unavailable" && (
        <p>This book isn't available right now.</p>
      )}
      {(state?.kind === "awaiting" || state?.kind === "confirmed") && (
        <>
          <p>
            <strong>{state.title}</strong>
          </p>
          <p className={styles.child}>
            <Image
              src={avatarSrc(state.avatar)}
              alt=""
              width={40}
              height={40}
            />
            {state.nickname}
          </p>
          {details && state.kind === "confirmed" && (
            <>
              <p>This book's finish is confirmed.</p>
              <FinishNoteForm
                childId={childId}
                bookId={bookId}
                note={state.note}
                readId={details.attemptId}
                onRefresh={load}
                onBusyChange={setBusy}
              />
            </>
          )}
        </>
      )}
      {details && (
        <FinishForm
          fields={
            details.state.kind === "awaiting"
              ? {
                  childId,
                  bookId,
                  expectedEntryId: details.state.expectedEntryId,
                  expectedWriteVersion: details.state.expectedWriteVersion,
                  attemptId: details.attemptId,
                }
              : null
          }
          onRefresh={load}
          onBusyChange={setBusy}
          onCloseLabelChange={setCloseLabel}
        />
      )}
      <button
        type="button"
        className={popup.secondary}
        disabled={busy}
        onClick={onClose}
      >
        {closeLabel}
      </button>
    </Popup>
  );
}
