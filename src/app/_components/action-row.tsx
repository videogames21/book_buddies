import type { ReactNode } from "react";
import styles from "./action-row.module.css";

/**
 * The action row at the end of a page's or a pop-up's content (§8.2.12): the main action
 * on the right and Cancel or another secondary action on the left. Below about 360 px it
 * stacks with the main action last, so the Tab order matches what is on screen. On a
 * child's screen the caller puts the safe choice in `main`, so a child is not taught to
 * press the right-hand button to remove something.
 */
export function ActionRow({
  main,
  secondary,
  className,
}: {
  main: ReactNode;
  secondary?: ReactNode;
  /** For a page that has to space the row differently. */
  className?: string;
}) {
  return (
    <div className={className ? `${styles.row} ${className}` : styles.row}>
      {secondary && <div className={styles.secondary}>{secondary}</div>}
      <div className={styles.main}>{main}</div>
    </div>
  );
}
