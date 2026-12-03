"use client";

import { useSyncExternalStore } from "react";
import { SHELF_SORTS, type ShelfSort } from "./sort";

/** The parent's choice, one for every child's shelf. */
export const PARENT_SORT_KEY = "shelf-sort:parent";

// Choices made on this page, which still apply when the browser refuses storage.
const chosen = new Map<string, ShelfSort>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): ShelfSort {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(key);
  } catch {
    // Storage is blocked.
  }
  const found = SHELF_SORTS.find((choice) => choice.value === stored);
  return found?.value ?? chosen.get(key) ?? "recent";
}

function save(key: string, sort: ShelfSort) {
  chosen.set(key, sort);
  try {
    window.localStorage.setItem(key, sort);
  } catch {
    // Storage is blocked or full: the choice lasts until the page is reloaded.
  }
  for (const listener of listeners) listener();
}

/**
 * The shelf order, kept in this browser. Every caller with the same key sees a change at
 * once. The server does not know it, so it renders the default.
 */
export function useSavedSort(key: string) {
  const sort = useSyncExternalStore<ShelfSort>(
    subscribe,
    () => read(key),
    () => "recent",
  );
  return [
    sort,
    (next: ShelfSort) => {
      save(key, next);
    },
  ] as const;
}
