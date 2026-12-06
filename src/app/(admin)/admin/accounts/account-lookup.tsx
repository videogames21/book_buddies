import Link from "next/link";
import { AppHeader } from "@/app/_components/app-header";
import { buttonClass } from "@/app/_components/buttons";
import { Shell } from "@/app/_components/shell";
import type { AccountMatch } from "@/server/administration/account-suspensions";
import { ACCOUNTS_PATH, accountPath } from "../access";
import styles from "./accounts.module.css";

export type AccountLookupProps = {
  /** The trimmed query, as typed. */
  query: string;
  /** Null before any search, or when the search failed. */
  matches: AccountMatch[] | null;
  /** Set when the search failed (§8.2.1). */
  errorId?: string;
};

const STATUS = { active: "Active", suspended: "Suspended" } as const;

/**
 * UC-ADM-reinstate-account step 1: one search box and no list of all accounts. A parent
 * result shows that parent's details and the family's child-account count; a child result
 * shows its status only, never its parents (`BR-admin-limited-view`, `OI-89`). The lookup
 * is the admin's starting page here, so it has no back link (§8.2.12).
 */
export function AccountLookup({ query, matches, errorId }: AccountLookupProps) {
  return (
    <Shell audience="admin" header={<AppHeader />}>
      <main>
        <h1>Account lookup</h1>
        <form className={styles.search} action={ACCOUNTS_PATH} method="get">
          <label className={styles.field}>
            Account reference, or a parent&apos;s email, username or full name
            <input
              name="q"
              type="search"
              defaultValue={query}
              maxLength={254}
              required
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <button className={buttonClass("primary")} type="submit">
            Find
          </button>
        </form>
        {errorId && (
          <p role="alert">
            We couldn&apos;t search the accounts. Please try again. Error ID{" "}
            {errorId}.
          </p>
        )}
        {matches &&
          (matches.length ? (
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
          ) : (
            <p role="status">No account matches.</p>
          ))}
      </main>
    </Shell>
  );
}
