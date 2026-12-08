"use client";

import Link from "next/link";
import { useState, type SubmitEvent } from "react";
import { ActionRow } from "@/app/_components/action-row";
import { buttonClass } from "@/app/_components/buttons";
import { deleteChildAccount } from "./actions";
import styles from "./delete-child.module.css";

// UC-PAR-delete-kid-account: the statement of step 2, the two fields of step 3, and the
// confirmation of step 7. The server checks everything; this form only sends it.
export function DeleteChildForm({
  childId,
  nickname,
}: {
  childId: string;
  nickname: string;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);

  if (deleted) {
    return (
      <section className={styles.done} aria-live="polite">
        <h2>The account was deleted</h2>
        <p>The account and all of the child’s information have been deleted.</p>
      </section>
    );
  }

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const result = await deleteChildAccount({
        childId,
        password: form.get("password"),
        nickname: form.get("nickname"),
      });
      if (result.ok) {
        setDeleted(true);
      } else {
        setError(
          result.error.errorId
            ? `${result.error.message} (Error ID: ${result.error.errorId})`
            : result.error.message,
        );
      }
    } catch {
      // The call itself failed (network, restart), so the server may or may not have
      // finished. Say that, and let the parent check and try again.
      setError(
        "We couldn't reach BookBuddies, so we don't know whether the account was deleted. Reload the page to check before trying again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        void onSubmit(event);
      }}
    >
      <div className={styles.warning}>
        <p>
          This deletes {nickname}’s account and all of {nickname}’s information.
          It cannot be undone, and {nickname} will no longer be able to sign in.
        </p>
      </div>
      <label>
        Your password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      <label>
        Type {nickname} to confirm
        <input name="nickname" type="text" autoComplete="off" required />
      </label>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {/* Deleting is the main action, styled as destructive (§8.2.12). */}
      <ActionRow
        main={
          <button
            type="submit"
            className={buttonClass("danger")}
            disabled={pending}
          >
            {pending ? "Deleting…" : "Delete this child’s account"}
          </button>
        }
        secondary={
          <Link className={buttonClass("secondary")} href="/parent">
            Cancel
          </Link>
        }
      />
    </form>
  );
}
