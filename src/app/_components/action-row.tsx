import type { ReactNode } from "react";
import styles from "./action-row.module.css";

/**
 * The action row at the end of a page's or a pop-up's content (§8.2.12): the main action
 * on the right and Cancel or another secondary action on the left. Below about 360 px it
 * stacks, main action first. On a child's screen the caller puts the safe choice in
 * `main`, so a child is not taught to press the right-hand button to remove something.
 */
export function ActionRow({
  main,
  secondary,
}: {
  main: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className={styles.row}>
      {secondary && <div className={styles.secondary}>{secondary}</div>}
      <div className={styles.main}>{main}</div>
    </div>
  );
}
