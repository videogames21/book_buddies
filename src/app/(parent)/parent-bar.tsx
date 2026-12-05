"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PARENT_SORT_KEY, useSavedSort } from "@/app/_shelf/saved-sort";
import { SortMenu } from "@/app/_shelf/sort-menu";
import { SignOutButton } from "@/app/sign-in/sign-out-button";
import styles from "./parent-layout.module.css";

const SHELF_PATH = /^\/parent\/children\/[^/]+\/shelf$/;
/** The parent's home. It has no way back to a shelf yet (issue #174). */
const PARENT_HOME_PATH = "/parent";

/** The top of every parent page. A child's shelf also gets its sort menu and way back. */
export function ParentBar() {
  const onShelf = SHELF_PATH.test(usePathname());
  const [sort, setSort] = useSavedSort(PARENT_SORT_KEY);
  return (
    <header
      className={onShelf ? `${styles.bar} ${styles.overShelf}` : styles.bar}
    >
      {onShelf && (
        <SortMenu
          sort={sort}
          onChange={setSort}
          buttonClassName={styles.barButton}
          menuClassName={styles.barMenu}
        />
      )}
      {onShelf && (
        <Link className={styles.back} href={PARENT_HOME_PATH} prefetch={false}>
          Back to dashboard
        </Link>
      )}
      <SignOutButton className={styles.signOut} />
    </header>
  );
}
