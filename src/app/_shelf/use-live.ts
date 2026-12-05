"use client";

import { useEffect, useRef, useState } from "react";

/** How often an open page looks for a change made on another screen. */
const EVERY_MS = 5000;

/**
 * `initial` kept up to date while the page is on screen, by calling `load` on a timer and
 * when the tab comes back. `load` answers null when it could not read, which keeps what
 * is shown. A newer `initial` from the server always wins over an earlier read.
 */
export function useLive<T>(
  initial: T,
  load: () => Promise<T | null>,
  isPaused?: () => boolean,
): T {
  const [latest, setLatest] = useState<{ base: T; value: T } | null>(null);
  const value = latest?.base === initial ? latest.value : initial;
  const current = useRef({ initial, value, load, isPaused });
  useEffect(() => {
    current.current = { initial, value, load, isPaused };
  });

  useEffect(() => {
    let reading = false;
    let stopped = false;
    async function read() {
      const asked = current.current;
      if (reading || document.hidden || asked.isPaused?.()) return;
      reading = true;
      try {
        const next = await asked.load();
        const shown = current.current;
        // An answer overtaken by a newer page, or by a save now in flight, is dropped.
        if (stopped || next === null || shown.initial !== asked.initial) return;
        if (shown.isPaused?.()) return;
        // The same content keeps the same object, so nothing on screen is redrawn.
        if (JSON.stringify(next) !== JSON.stringify(shown.value)) {
          setLatest({ base: asked.initial, value: next });
        }
      } catch {
        // Offline for a moment; the next one tries again.
      } finally {
        reading = false;
      }
    }
    const check = () => {
      void read();
    };
    const timer = window.setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return value;
}
