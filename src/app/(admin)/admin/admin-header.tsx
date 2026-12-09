import { AppHeader } from "@/app/_components/app-header";
import { BackLink } from "@/app/_components/back-link";
import { buttonClass } from "@/app/_components/buttons";
import { signOutAdmin } from "@/app/sign-in/actions";
import { SignOutButton } from "@/app/sign-in/sign-out-button";
import styles from "./admin-header.module.css";

/**
 * The header bar of every admin page (§8.2.12): the app name, and Sign out on the right.
 * A page renders it after its own admin check, so the layout never reads the session
 * (§8.1). `back` is the page's back link, drawn in a row of its own under the bar, in
 * line with the app name, so it is in the same place on every admin page whatever the
 * width of the page's content. Review of #218; #216.
 */
export function AdminHeader({
  back,
}: {
  back?: { href: string; page: string };
}) {
  return (
    <>
      <AppHeader
        signOut={
          <SignOutButton
            audience="admin"
            signOut={signOutAdmin}
            buttonClassName={buttonClass("secondary")}
          />
        }
      />
      {back && (
        <div className={styles.back}>
          <BackLink href={back.href} page={back.page} />
        </div>
      )}
    </>
  );
}
