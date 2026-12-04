// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useEffect, useRef } from "react";

/**
 * Calls `callback` every `ms` milliseconds while the tab is visible; `null` stops it. Hidden tabs make no
 * requests, and when the tab is shown again the callback runs at once if a tick was missed, so the data is
 * fresh without waiting for the next interval. Changing `callback` does not restart the timer.
 */
export function useVisibleInterval(callback: () => void, ms: number | null) {
  const saved = useRef(callback);
  useEffect(() => {
    saved.current = callback;
  }, [callback]);

  useEffect(() => {
    if (ms === null || typeof document === "undefined") return;
    let timer: ReturnType<typeof setInterval> | null = null;
    let lastRun = Date.now();
    const tick = () => {
      lastRun = Date.now();
      saved.current();
    };
    const start = () => {
      if (!timer) timer = setInterval(tick, ms);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
        return;
      }
      if (Date.now() - lastRun >= ms) tick();
      start();
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ms]);
}
