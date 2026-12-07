"use client";

import Link from "next/link";
import { useActionState } from "react";
import { buttonClass } from "@/app/_components/buttons";
import type { AccountMatch } from "@/server/administration/account-suspensions";
import { searchAccounts, type AccountLookupState } from "./actions";
import { accountPath } from "./paths";
import styles from "./accounts.module.css";

const STATUS = { active: "Active", suspended: "Suspended" } as const;

const INITIAL: AccountLookupState = { query: "", matches: null };

/**
 * UC-ADM-reinstate-account step 1: one search box and no list of all accounts. The form
 * posts to a server action through `useActionState`, so the query goes in a POST body,
 * never in the URL, even before hydration (review of #218). A parent result shows that
 * parent's details and the family's child-account count; a child result shows its status
 * only, never its parents (`BR-admin-limited-view`, `OI-89`).
 */
export function AccountLookup() {
  const [state, formAction, pending] = useActionState(searchAccounts, INITIAL);
  return (
    <>
      <form className={styles.search} action={formAction}>
        <label className={styles.field}>
          Account reference, or a parent&apos;s email, username or full name
          <input
            name="q"
            type="search"
            defaultValue={state.query}
            maxLength={254}
            required
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <button
          className={buttonClass("primary")}
          type="submit"
          disabled={pending}
        >
          Find
        </button>
      </form>
      {state.message && <p role="alert">{state.message}</p>}
      {state.matches && <Matches matches={state.matches} />}
    </>
  );
}

function Matches({ matches }: { matches: AccountMatch[] }) {
  if (!matches.length) return <p role="status">No account matches.</p>;
  return (
    <ul className={styles.results}>
      {matches.map((match) => (
        <li className={styles.result} key={match.accountId}>
          <Link href={accountPath(match.kind, match.accountId)}>
            {match.kind === "child"
              ? "Child account"
              : `${match.parentRole === "main" ? "Main Parent" : "Sub Parent"}${
                  match.name ? `: ${match.name}` : ""
                }`}
          </Link>
          <dl className={styles.facts}>
            <dt>Account reference</dt>
            <dd translate="no">{match.accountId}</dd>
            {match.kind === "parent" && match.email && (
              <>
                <dt>Email</dt>
                <dd translate="no">{match.email}</dd>
              </>
            )}
            {match.kind === "parent" && match.username && (
              <>
                <dt>Username</dt>
                <dd translate="no">{match.username}</dd>
              </>
            )}
            <dt>Status</dt>
            <dd>{STATUS[match.status]}</dd>
            {match.kind === "parent" && (
              <>
                <dt>Child accounts in the family</dt>
                <dd>{match.childAccounts}</dd>
              </>
            )}
          </dl>
        </li>
      ))}
    </ul>
  );
}
