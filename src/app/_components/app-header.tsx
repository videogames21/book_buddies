import type { ReactNode } from "react";
import styles from "./app-header.module.css";

/**
 * The header bar of a signed-in page (§8.2.12): the app name on the left, and on the
 * right the child's nickname and avatar (a child's shell only, as §8.2.11 allows) and
 * Sign out. The caller passes Sign out only where §8.2.12 shows it: every parent and
 * admin page, and the child home only.
 */
export function AppHeader({
  identity,
  signOut,
}: {
  identity?: ReactNode;
  signOut?: ReactNode;
}) {
  return (
    <header className={styles.header}>
      <span className={styles.appName} translate="no">
        BookBuddies
      </span>
      {(identity || signOut) && (
        <div className={styles.end}>
          {identity}
          {signOut}
        </div>
      )}
    </header>
  );
}
