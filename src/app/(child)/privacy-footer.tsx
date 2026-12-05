"use client";

import { usePathname } from "next/navigation";
import styles from "./child/child.module.css";
import { CHILD_SHELF_PATH } from "./child/paths";

/**
 * The privacy notice link on every child page (BR-coppa-notice, FR-DATA-notice). It is
 * smaller on the shelf, which has to fit on one screen.
 */
export function PrivacyFooter({ href }: { href: string }) {
  const onShelf = usePathname() === CHILD_SHELF_PATH;
  return (
    <footer className={onShelf ? styles.smallFooter : styles.footer}>
      <a href={href} target="_blank" rel="noopener noreferrer">
        Privacy notice
      </a>
    </footer>
  );
}
