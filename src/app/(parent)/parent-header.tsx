import { AppHeader } from "@/app/_components/app-header";
import { BackLink } from "@/app/_components/back-link";
import { buttonClass } from "@/app/_components/buttons";
import { SignOutButton } from "@/app/sign-in/sign-out-button";
import styles from "./parent-header.module.css";

/**
 * The parent shell's header bar (§8.2.12): the app name, and Sign out on every parent
 * page (OI-44). A page renders it after its own session check, so the layout never reads
 * the session (§8.1). `back` is the page's back link, drawn in a row of its own under the
 * bar, in line with the app name, so it is in the same place on every parent page.
 */
export function ParentHeader({
  back,
}: {
  back?: { href: string; page: string };
}) {
  return (
    <>
      <AppHeader
        signOut={<SignOutButton buttonClassName={buttonClass("secondary")} />}
      />
      {back && (
        <div className={styles.back}>
          <BackLink href={back.href} page={back.page} />
        </div>
      )}
    </>
  );
}
