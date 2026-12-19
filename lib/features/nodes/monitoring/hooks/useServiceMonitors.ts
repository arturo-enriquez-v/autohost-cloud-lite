"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";
import type { MetricRange } from "@/lib/features/nodes/types";
import type {
  AutoHealEvent,
  MonitorIncident,
  MonitorStats,
  ServiceHealthEvent,
  ServiceMonitor,
  UpsertServiceMonitorPayload,
  UptimePoint,
} from "../interfaces/service-monitor";
import { ServiceMonitorService } from "../services/service-monitor.service";

// The agent checks a monitor as soon as it gets its configuration; refresh once its result is likely in.
const RESULT_DELAY_MS = 3000;
// Check results arrive as monitor.updated events; polling only backs them up (or replaces them while the
// event stream is down).
const POLL_MS = 10_000;
const POLL_WITH_EVENTS_MS = 60_000;

export function useServiceMonitors(nodeId: string) {
  const [monitors, setMonitors] = useState<ServiceMonitor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const initialLoadDone = useRef(false);
  const monitorsRef = useRef(monitors);
  useEffect(() => {
    monitorsRef.current = monitors;
  }, [monitors]);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const data = await ServiceMonitorService.getMonitors(nodeId);
      setMonitors(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [nodeId]);

  const refreshSoon = useCallback(() => {
    setTimeout(() => refresh(true), RESULT_DELAY_MS);
  }, [refresh]);

  // Coalesces reloads asked for by events into one.
  const pendingReload = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshSoonOnce = useCallback(() => {
    if (pendingReload.current) return;
    pendingReload.current = setTimeout(() => {
      pendingReload.current = null;
      refresh(true);
    }, 1000);
  }, [refresh]);
  useEffect(() => () => {
    if (pendingReload.current) clearTimeout(pendingReload.current);
  }, []);

  useEffect(() => {
    initialLoadDone.current = false;
    refresh(false).then(() => {
      initialLoadDone.current = true;
    });
  }, [refresh]);
  const eventsConnected = useEventsConnected();
  useVisibleInterval(() => refresh(true), eventsConnected ? POLL_WITH_EVENTS_MS : POLL_MS);

  // A check result updates its monitor in place; a reconnect (events may have been missed) reloads.
  useAppEvents((e) => {
    if (e.type === "resync") {
      refresh(true);
      return;
    }
    if (e.type !== "monitor.updated" || e.node_id !== nodeId) return;
    const d = e.data;
    const current = monitorsRef.current.find((m) => m.id === d.monitor_id);
    if (!current) {
      // A monitor created elsewhere (another tab, the API): reload the list.
      refreshSoonOnce();
      return;
    }
    // A status change usually comes with auto-heal activity, which the event does not carry.
    if (current.status !== d.status && current.autoHealConfig?.enabled) refreshSoonOnce();
    setMonitors((prev) =>
      prev.map((m) => {
        if (m.id !== d.monitor_id) return m;
        return {
          ...m,
          status: d.status,
          consecutiveFailures: d.consecutive_failures,
          lastLatencyMs: d.latency_ms,
          lastMessage: d.message,
          lastCheckedAt: d.checked_at,
          stale: false,
        };
      })
    );
  });

  const create = useCallback(
    async (payload: UpsertServiceMonitorPayload): Promise<ServiceMonitor> => {
      const created = await ServiceMonitorService.createMonitor(nodeId, payload);
      setMonitors((prev) => [...prev, created]);
      refreshSoon();
      return created;
    },
    [nodeId, refreshSoon]
  );

  const update = useCallback(
    async (monitorId: string, payload: UpsertServiceMonitorPayload): Promise<ServiceMonitor> => {
      const updated = await ServiceMonitorService.updateMonitor(nodeId, monitorId, payload);
      // The update response has no latest-result fields; keep the ones from the list until the refresh.
      setMonitors((prev) =>
        prev.map((m) =>
          m.id === monitorId ? { ...updated, lastMessage: m.lastMessage, lastLatencyMs: m.lastLatencyMs } : m
        )
      );
      refreshSoon();
      return updated;
    },
    [nodeId, refreshSoon]
  );

  const checkNow = useCallback(
    async (monitorId: string): Promise<void> => {
      await ServiceMonitorService.checkNow(nodeId, monitorId);
      refreshSoon();
    },
    [nodeId, refreshSoon]
  );

  const remove = useCallback(
    async (monitorId: string): Promise<void> => {
      await ServiceMonitorService.deleteMonitor(nodeId, monitorId);
      setMonitors((prev) => prev.filter((m) => m.id !== monitorId));
    },
    [nodeId]
  );

  return { monitors, isLoading, error, refresh, create, update, remove, checkNow };
}

export function useUptimeHistory(nodeId: string, monitorId: string | null) {
  const [points, setPoints] = useState<UptimePoint[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchPoints = useCallback(
    (showLoading: boolean) => {
      if (!monitorId) return;
      if (showLoading) setIsLoading(true);
      ServiceMonitorService.getUptimeHistory(nodeId, monitorId)
        .then((data) => setPoints(data))
        .catch(() => {})
        .finally(() => { if (showLoading) setIsLoading(false); });
    },
    [nodeId, monitorId]
  );

  useEffect(() => {
    fetchPoints(true);
  }, [fetchPoints]);
  useVisibleInterval(() => fetchPoints(false), monitorId ? 60_000 : null);

  return { points, isLoading };
}

/** The latest check results of a monitor, loaded while `enabled` (e.g. the history is expanded). */
export function useEventHistory(nodeId: string, monitorId: string, enabled: boolean, limit = 20) {
  const [events, setEvents] = useState<ServiceHealthEvent[]>([]);
  const reload = useRef<(() => void) | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = (showLoading: boolean) => {
      if (showLoading) setIsLoading(true);
      ServiceMonitorService.getEventHistory(nodeId, monitorId, limit)
        .then((data) => {
          if (!cancelled) {
            setEvents(data);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Unknown error");
        })
        .finally(() => {
          if (!cancelled && showLoading) setIsLoading(false);
        });
    };
    load(true);
    reload.current = () => load(false);
    return () => {
      cancelled = true;
      reload.current = null;
    };
  }, [nodeId, monitorId, enabled, limit]);

  // New checks arrive as monitor.updated events; polling backs them up.
  const eventsConnected = useEventsConnected();
  useVisibleInterval(() => reload.current?.(), enabled ? (eventsConnected ? 60_000 : 15_000) : null);
  useAppEvents((e) => {
    if (e.type === "resync" || (e.type === "monitor.updated" && e.data.monitor_id === monitorId)) {
      reload.current?.();
    }
  });

  return { events, isLoading, error };
}

const STATS_REFRESH_MS = 60_000;

/** Polls a loader while the tab is visible; keeps the last data while reloading. */
function usePolledResource<T>(load: () => Promise<T>, initial: T, enabled: boolean) {
  const [data, setData] = useState<T>(initial);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const run = () =>
      load()
        .then((d) => {
          if (!cancelled) {
            setData(d);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Unknown error");
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    setIsLoading(true);
    run();
    const interval = setInterval(() => {
      if (!document.hidden) run();
    }, STATS_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [load, enabled]);

  return { data, isLoading, error };
}

/** A monitor's checks aggregated over a range (summary and buckets), refreshed every minute. */
export function useMonitorStats(nodeId: string, monitorId: string, range: MetricRange, enabled = true) {
  const load = useCallback(
    () => ServiceMonitorService.getStats(nodeId, monitorId, range),
    [nodeId, monitorId, range]
  );
  const { data, isLoading, error } = usePolledResource<MonitorStats | null>(load, null, enabled);
  return { stats: data, isLoading, error };
}

/** A monitor's incidents over a range, newest first, refreshed every minute. */
export function useMonitorIncidents(nodeId: string, monitorId: string, range: MetricRange, enabled = true) {
  const load = useCallback(
    () => ServiceMonitorService.getIncidents(nodeId, monitorId, range),
    [nodeId, monitorId, range]
  );
  const { data, isLoading, error } = usePolledResource<MonitorIncident[]>(load, [], enabled);
  return { incidents: data, isLoading, error };
}

/** What auto-heal did for a monitor over a range, newest first, refreshed every minute. */
export function useAutoHealEvents(nodeId: string, monitorId: string, range: MetricRange, enabled = true) {
  const load = useCallback(
    () => ServiceMonitorService.getAutoHealEvents(nodeId, monitorId, range),
    [nodeId, monitorId, range]
  );
  const { data, isLoading, error } = usePolledResource<AutoHealEvent[]>(load, [], enabled);
  return { events: data, isLoading, error };
}
