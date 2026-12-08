import Link from "next/link";
import styles from "./back-link.module.css";

/**
 * The one back control on a page (§8.2.12), top-left above the heading. It always opens
 * the fixed page its design names, never the browser's history or a `from` parameter.
 * `page` is that page's name in the glossary's terms, for example "my shelf".
 */
export function BackLink({ href, page }: { href: string; page: string }) {
  return (
    <Link className={styles.back} href={href} prefetch={false}>
      {/* One run of text, so the underline runs on under the space after the arrow and
          the arrow and the words read as one link. */}
      <span>
        <span aria-hidden="true">←</span> Back to {page}
      </span>
    </Link>
  );
}
