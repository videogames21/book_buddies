import Link from "next/link";
import { ActionRow } from "@/app/_components/action-row";
import { AppHeader } from "@/app/_components/app-header";
import { BackLink } from "@/app/_components/back-link";
import { Shell } from "@/app/_components/shell";
import type { AccountStatus } from "@/server/administration/account-suspensions";
import { suspensionReasonLabel } from "@/shared/administration/reinstatement";
import { ACCOUNTS_PATH, accountPath } from "../../../access";
import styles from "../../accounts.module.css";
import { ReinstateForm } from "./reinstate-form";

export type AccountDetailProps = { status: AccountStatus };

const HEADINGS = {
  child: "Child account",
  main: "Main Parent account",
  sub: "Sub Parent account",
} as const;

/** A stored UTC time as its date, as the parent's notifications page shows dates. */
function day(at: Date) {
  return (
    <time dateTime={at.toISOString()}>{at.toISOString().slice(0, 10)}</time>
  );
}

/**
 * UC-ADM-reinstate-account step 2 (design/adm.md). The admin shell, one back link to the
 * account lookup, the status and each open suspension on its own line, and **Reinstate
 * account** in the action row's main slot only when `canReinstate`. Otherwise it says why:
 * active (2a), the Main Parent suspended (2c), or consent revoked (PRE-2, `OI-91`). A
 * child's page names no parent and links to none (`OI-89`).
 */
export function AccountDetail({ status }: AccountDetailProps) {
  const heading =
    status.kind === "child"
      ? HEADINGS.child
      : HEADINGS[status.parentRole ?? "main"];
  return (
    <Shell audience="admin" header={<AppHeader />}>
      <main>
        <BackLink href={ACCOUNTS_PATH} page="account lookup" />
        <h1>{heading}</h1>
        <dl className={styles.facts}>
          <dt>Account reference</dt>
          <dd translate="no">{status.accountId}</dd>
          <dt>Status</dt>
          <dd>{status.status === "active" ? "Active" : "Suspended"}</dd>
        </dl>

        {status.own && (
          <section className={styles.suspension} aria-labelledby="own">
            <h2 id="own">Suspended on its own</h2>
            <dl className={styles.facts}>
              <dt>Reason</dt>
              <dd>{suspensionReasonLabel(status.own.reason)}</dd>
              <dt>Suspended on</dt>
              <dd>{day(status.own.suspendedAt)}</dd>
              {status.own.escalationOpen && (
                <>
                  <dt>Escalation</dt>
                  <dd>Open</dd>
                </>
              )}
            </dl>
          </section>
        )}

        {status.withMainParent && (
          <section className={styles.suspension} aria-labelledby="with-main">
            <h2 id="with-main">Suspended with the Main Parent</h2>
            <dl className={styles.facts}>
              <dt>Reason</dt>
              <dd>{suspensionReasonLabel(status.withMainParent.reason)}</dd>
              <dt>Suspended on</dt>
              <dd>{day(status.withMainParent.suspendedAt)}</dd>
            </dl>
            {status.mainParentId && (
              <p>
                <Link href={accountPath("parent", status.mainParentId)}>
                  Open the Main Parent&apos;s account
                </Link>
              </p>
            )}
          </section>
        )}

        {status.suspendedWithIt && (
          <p>
            Family accounts suspended with it: {status.suspendedWithIt.accounts}
            . Of those, with a suspension of their own:{" "}
            {status.suspendedWithIt.alsoOnTheirOwn}.
          </p>
        )}

        {status.status === "active" && (
          <p role="status">This account is active.</p>
        )}
        {status.mainParentSuspended && (
          <p role="status">
            This account can be reinstated only after its Main Parent is.
          </p>
        )}
        {status.own &&
          !status.mainParentSuspended &&
          status.consentActive === false && (
            <p role="status">
              This account can&apos;t be reinstated while the family&apos;s
              consent is revoked.
            </p>
          )}

        {status.canReinstate && status.own && (
          <ActionRow
            main={
              <ReinstateForm
                accountKind={status.kind}
                accountId={status.accountId}
                suspensionId={status.own.suspensionId}
                escalationOpen={status.own.escalationOpen}
                isMainParent={status.parentRole === "main"}
              />
            }
          />
        )}
      </main>
    </Shell>
  );
}
