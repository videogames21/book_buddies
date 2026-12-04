"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./shelf-board.module.css";
import { SHELF_SORTS, type ShelfSort } from "./sort";

/**
 * The drop-down that orders the books on every shelf. The menu hangs under the line the
 * button is on, so it stays on screen wherever the button wraps to.
 */
export function SortMenu({
  sort,
  explain = false,
  buttonClassName = `${styles.link} ${styles.sortButton}`,
  menuClassName,
  onChange,
}: {
  sort: ShelfSort;
  /** Adds a line under each choice saying what it does, for the child. */
  explain?: boolean;
  /** For a button that sits among others with their own style. */
  buttonClassName?: string;
  menuClassName?: string;
  onChange: (sort: ShelfSort) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className={styles.sort}>
      <button
        ref={button}
        type="button"
        className={buttonClassName}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        Sort ▾
      </button>
      {open && (
        <ul className={[styles.menu, menuClassName].filter(Boolean).join(" ")}>
          {SHELF_SORTS.map((choice) => (
            <li key={choice.value}>
              <button
                type="button"
                className={styles.choice}
                aria-pressed={choice.value === sort}
                onClick={() => {
                  onChange(choice.value);
                  setOpen(false);
                  button.current?.focus();
                }}
              >
                <span>{choice.label}</span>
                {explain && <small>{choice.hint}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
