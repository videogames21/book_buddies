"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import styles from "./popup.module.css";

/**
 * A modal pop-up on the native dialog element. Escape and a tap outside both call
 * `onClose`, which every caller treats as Cancel. While `busy`, neither does anything.
 */
export function Popup({
  label,
  onClose,
  busy = false,
  wide = false,
  children,
}: {
  label: string;
  onClose: () => void;
  busy?: boolean;
  /** For a book's details, which need columns. */
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // A drag that starts inside and ends outside is not a tap outside.
  const pressedOutside = useRef(false);

  // Before paint, and closed before removal, so focus goes back where it was.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={wide ? `${styles.popup} ${styles.wide}` : styles.popup}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClose={() => {
        const dialog = ref.current;
        // A browser may close the dialog despite the cancelled event above.
        if (!dialog || dialog.open) return;
        if (busy) dialog.showModal();
        else onClose();
      }}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // The body fills the dialog, so only the backdrop targets the dialog itself.
        if (
          !busy &&
          pressedOutside.current &&
          event.target === event.currentTarget
        ) {
          onClose();
        }
      }}
    >
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
