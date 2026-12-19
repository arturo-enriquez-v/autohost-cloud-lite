"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type { Node } from "@/lib/features/nodes/types";
import { NodesService } from "@/lib/features/nodes/nodes/services/nodes.service";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";

/** How often the node list is refreshed on pages that show every node's metrics (dashboard, node list). */
const METRICS_REFRESH_MS = 10_000;
/**
 * Elsewhere the list only feeds names, statuses and permissions (the node page gets its live metrics over
 * SSE), so it is refreshed slowly; while the event stream is connected, agents connecting and
 * disconnecting arrive as events and the timer is only a safety net.
 */
const BACKGROUND_REFRESH_MS = 60_000;
const BACKGROUND_REFRESH_WITH_EVENTS_MS = 5 * 60_000;
/** Events often come in bursts (several nodes reconnecting after an API restart): reload once. */
const EVENT_RELOAD_DELAY_MS = 1_000;

function useRefreshInterval(eventsConnected: boolean): number {
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/nodes") return METRICS_REFRESH_MS;
  return eventsConnected ? BACKGROUND_REFRESH_WITH_EVENTS_MS : BACKGROUND_REFRESH_MS;
}

interface NodesContextValue {
  allNodes: Node[];
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;
  refresh: () => void;
  updateNode: (nodeId: string, hostname: string) => Promise<void>;
  deleteNode: (nodeId: string) => Promise<void>;
}

const NodesContext = createContext<NodesContextValue | null>(null);

/**
 * Holds the node list for the whole dashboard: every component that calls useNodes() shares one request
 * and one timer. It refreshes every 10 s where metrics are shown and every 60 s elsewhere, never while the
 * tab is hidden, and never runs two requests at once.
 */
export function NodesProvider({ children }: { children: ReactNode }) {
  const [allNodes, setAllNodes] = useState<Node[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const eventsConnected = useEventsConnected();
  const refreshMs = useRefreshInterval(eventsConnected);
  const inFlight = useRef<Promise<void> | null>(null);
  const loadedAt = useRef(0);

  const load = useCallback((showUpdating = false): Promise<void> => {
    // A refresh asked for while a request is running shares it instead of sending another.
    if (inFlight.current) return inFlight.current;
    if (showUpdating) setIsUpdating(true);
    inFlight.current = (async () => {
      try {
        const data = await NodesService.getNodesWithMetrics();
        setAllNodes(data);
        setError(null);
        loadedAt.current = Date.now();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load nodes");
      } finally {
        setIsLoading(false);
        setIsUpdating(false);
        inFlight.current = null;
      }
    })();
    return inFlight.current;
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Moving to a page that refreshes faster reloads at once only when the data is older than its interval.
  useEffect(() => {
    if (loadedAt.current && Date.now() - loadedAt.current >= refreshMs) load(true);
  }, [refreshMs, load]);

  useVisibleInterval(() => load(true), refreshMs);

  // A node connected or disconnected, or the stream reconnected after missing events: reload the list.
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useAppEvents((e) => {
    if (e.type !== "node.status" && e.type !== "resync") return;
    if (reloadTimer.current) return;
    reloadTimer.current = setTimeout(() => {
      reloadTimer.current = null;
      load(true);
    }, EVENT_RELOAD_DELAY_MS);
  });
  useEffect(() => () => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
  }, []);

  const refresh = useCallback(() => {
    load(true);
  }, [load]);

  const updateNode = useCallback(
    async (nodeId: string, hostname: string): Promise<void> => {
      setIsUpdating(true);
      try {
        const updated = await NodesService.updateNode(nodeId, hostname);
        setAllNodes((prev) =>
          prev.map((n) => (n.id === nodeId ? { ...n, ...updated } : n))
        );
      } finally {
        setIsUpdating(false);
      }
    },
    []
  );

  const deleteNode = useCallback(async (nodeId: string): Promise<void> => {
    setIsUpdating(true);
    try {
      await NodesService.deleteNode(nodeId);
      setAllNodes((prev) => prev.filter((n) => n.id !== nodeId));
    } finally {
      setIsUpdating(false);
    }
  }, []);

  return (
    <NodesContext.Provider
      value={{ allNodes, isLoading, isUpdating, error, refresh, updateNode, deleteNode }}
    >
      {children}
    </NodesContext.Provider>
  );
}

export function useNodesContext(): NodesContextValue {
  const ctx = useContext(NodesContext);
  if (!ctx) throw new Error("useNodesContext must be used within a NodesProvider");
  return ctx;
}
