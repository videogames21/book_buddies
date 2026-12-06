import type { ReactNode } from "react";
import styles from "./shell.module.css";

/** The four audiences of architecture §8.2.12; each has one shell. */
export type Audience = "child" | "parent" | "admin" | "public";

/**
 * The frame every page renders in (§8.2.12): the header bar, the page, then the footer.
 * It only displays. Each page and action still checks the session itself (§8.1).
 */
export function Shell({
  audience,
  header,
  footer,
  children,
}: {
  audience: Audience;
  /** An `AppHeader` on a signed-in page; none on a public page. */
  header?: ReactNode;
  /** The privacy notice link, where `BR-coppa-notice` requires it. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell} data-audience={audience}>
      {header}
      {children}
      {footer}
    </div>
  );
}
