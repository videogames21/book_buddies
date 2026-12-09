import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/app/_components/shell";
import childStyles from "@/app/(child)/child/child.module.css";
import { CHILD_HOME_PATH } from "@/app/(child)/child/paths";
import { ChildSignInForm } from "@/app/(child)/child/sign-in/sign-in-form";
import {
  PARENT_HOME_PATH,
  PASSWORD_CHANGED_FLAG,
} from "@/app/(parent)/parent/onboarding/paths";
import { mustLeaveSignUp } from "@/app/sign-up/access";
import { SignUpForm } from "@/app/sign-up/sign-up-form";
import {
  consentNotice,
  consentNoticeVersion,
} from "@/server/accounts-family/consent-notice";
import { requireChild } from "@/server/identity-access/sessions";
import { getConfig, getPrivacyNoticeUrl } from "@/server/lib/config";
import { sideOf } from "./side";
import { ModeToggle, WhoToggle } from "./side-toggles";
import { SignInForm } from "./sign-in-form";
import styles from "./sign-in.module.css";

// Dynamic, so a build needs no configuration.
export const dynamic = "force-dynamic";

type Params = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Params;
}): Promise<Metadata> {
  const side = sideOf(await searchParams);
  return {
    title:
      side === "sign-up"
        ? "Create an account · BookBuddies"
        : "Sign in · BookBuddies",
  };
}

/**
 * The shared sign-in page (§8.2.12), the home screen, in the public shell. Each side keeps
 * its own form, server action, session and throttle, and its own rule for who sees it
 * (§8.1). The privacy notice link is on every side (BR-coppa-notice).
 */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Params;
}) {
  const params = await searchParams;
  const side = sideOf(params);
  const footer = (
    <footer className={styles.homeFooter}>
      <a href={getPrivacyNoticeUrl()} target="_blank" rel="noopener noreferrer">
        Privacy notice
      </a>
    </footer>
  );

  // Kid side: the Kid / Parent toggle and the username and password form, never Create
  // account (§8.1, Child sign-in). A child who is signed in goes home.
  if (side === "child") {
    if ((await requireChild()).ok) redirect(CHILD_HOME_PATH);
    return (
      <Shell audience="public" footer={footer}>
        <main className={styles.home}>
          <p className={styles.title}>BookBuddies</p>
          <WhoToggle side={side} />
          <div className={`${childStyles.page} ${styles.kidCard}`}>
            <h1>Sign in</h1>
            <ChildSignInForm />
          </div>
        </main>
      </Shell>
    );
  }

  // Create account: UC-PAR-onboarding steps 1–2, the direct notice with its version and
  // the privacy notice link beside it (BR-coppa-notice, FR-ACCT-consent, FR-DATA-notice).
  if (side === "sign-up" && (await mustLeaveSignUp())) {
    redirect(PARENT_HOME_PATH);
  }
  const days = getConfig().CONSENT_CONFIRMATION_DAYS;
  return (
    <Shell audience="public" footer={footer}>
      <main
        className={`${styles.home} ${side === "sign-up" ? styles.wide : ""}`}
      >
        <p className={styles.title}>BookBuddies</p>
        <WhoToggle side={side} />
        <div className={styles.card}>
          <ModeToggle side={side} />
          {side === "sign-up" ? (
            <SignUpForm
              notice={consentNotice(days)}
              noticeVersion={consentNoticeVersion(days)}
              privacyNoticeUrl={getPrivacyNoticeUrl()}
            />
          ) : (
            <SignInForm
              passwordChanged={params[PASSWORD_CHANGED_FLAG] === "1"}
            />
          )}
        </div>
      </main>
    </Shell>
  );
}
