// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  emitEvent,
  isEventsConnected,
  setEventsConnected,
  subscribeEvents,
  subscribeEventsConnection,
  type AppEvent,
} from "@/lib/events/bus";

const EVENT_TYPES = [
  "node.status",
  "job.updated",
  "monitor.updated",
  "alert.created",
  "app_migration.updated",
  "db_replication.updated",
  "node_tunnel.updated",
] as const;
const RETRY_MIN_MS = 5_000;
const RETRY_MAX_MS = 60_000;

/**
 * Keeps one connection to the API's event stream for the whole dashboard while the tab is visible, and
 * feeds lib/events/bus. When it reconnects (after a drop or a hidden tab) it sends `resync`, since events
 * may have been missed. If the API has no event stream, it retries now and then and polling carries on.
 */
export function EventsProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryMs = RETRY_MIN_MS;
    let connectedBefore = false;
    let disposed = false;

    const close = () => {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      es?.close();
      es = null;
      setEventsConnected(false);
    };

    const open = () => {
      if (disposed || es || document.hidden) return;
      const source = new EventSource("/api/events", { withCredentials: true });
      es = source;
      source.addEventListener("ready", () => {
        retryMs = RETRY_MIN_MS;
        setEventsConnected(true);
        if (connectedBefore) emitEvent({ type: "resync" });
        connectedBefore = true;
      });
      for (const type of EVENT_TYPES) {
        source.addEventListener(type, (msg) => {
          try {
            emitEvent(JSON.parse((msg as MessageEvent).data) as AppEvent);
          } catch {
            // ignore malformed events
          }
        });
      }
      source.onerror = () => {
        setEventsConnected(false);
        // EventSource retries dropped connections by itself, but gives up on an error response
        // (e.g. 503 when the API has no stream): retry later, backing off.
        if (source.readyState === EventSource.CLOSED) {
          es = null;
          retryTimer = setTimeout(open, retryMs);
          retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
        }
      };
    };

    const onVisibility = () => (document.hidden ? close() : open());
    open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      close();
    };
  }, []);

  return <>{children}</>;
}

/** Calls `listener` for every event from the stream (and `resync`); the latest listener is always used. */
export function useAppEvents(listener: (event: AppEvent) => void) {
  const saved = useRef(listener);
  useEffect(() => {
    saved.current = listener;
  }, [listener]);
  useEffect(() => subscribeEvents((e) => saved.current(e)), []);
}

/** Whether the event stream is connected, re-rendering when that changes. */
export function useEventsConnected(): boolean {
  return useSyncExternalStore(subscribeEventsConnection, isEventsConnected, () => false);
}
