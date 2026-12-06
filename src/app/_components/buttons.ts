import styles from "./buttons.module.css";

/**
 * The three button styles of §8.2.12, for a `button` or a `Link`. `danger` is a removal
 * or deletion: the main action on a parent or admin screen, the left one on a child's.
 */
export type ButtonKind = "primary" | "secondary" | "danger";

export function buttonClass(kind: ButtonKind): string {
  return `${styles.button} ${styles[kind]}`;
}
