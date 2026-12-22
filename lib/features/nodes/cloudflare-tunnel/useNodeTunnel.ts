// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useEffect, useState } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";
import { NodeTunnelService } from "./service";
import type { NodeTunnel, UpsertNodeTunnelRouteRequest } from "./interfaces";

/** While something is about to change (a login, a change the node has not answered): fast, then slow. */
const BUSY_POLL_MS = 3000;
const BUSY_POLL_WITH_EVENTS_MS = 10000;
const IDLE_POLL_MS = 30000;
/** How long after an action the tunnel counts as busy, waiting for the node's answer. */
const ACTION_SETTLE_MS = 60000;

/**
 * A node's Cloudflare Tunnel. Each status the node reports arrives as a `node_tunnel.updated` event; every
 * read also asks the node for a fresh status when the stored one is old, so polling keeps it current
 * without events and while a login or a change is in progress.
 */
export function useNodeTunnel(nodeId: string) {
  const [tunnel, setTunnel] = useState<NodeTunnel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  // Set after an action until the node had time to answer it.
  const [settling, setSettling] = useState(false);

  const refresh = useCallback(async () => {
    await NodeTunnelService.get(nodeId).then(
      (t) => {
        setTunnel(t);
        setError(null);
        setLoading(false);
      },
      (err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load the tunnel");
        setLoading(false);
      }
    );
  }, [nodeId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setSettling(false), ACTION_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settling]);

  const unsynced = tunnel?.routes.some((r) => !r.applied) ?? false;
  const busy = (tunnel?.login_in_progress ?? false) || settling || (unsynced && (tunnel?.authenticated ?? false));
  const eventsConnected = useEventsConnected();
  useVisibleInterval(refresh, busy ? (eventsConnected ? BUSY_POLL_WITH_EVENTS_MS : BUSY_POLL_MS) : IDLE_POLL_MS);
  useAppEvents((e) => {
    if (e.type === "node_tunnel.updated" && e.node_id === nodeId) void refresh();
    if (e.type === "node.status" && e.node_id === nodeId) void refresh();
    if (e.type === "resync") void refresh();
  });

  const run = useCallback(
    async (name: string, action: () => Promise<NodeTunnel>) => {
      setBusyAction(name);
      setError(null);
      try {
        setTunnel(await action());
        setSettling(true);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unexpected error");
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    []
  );

  return {
    tunnel,
    loading,
    error,
    busyAction,
    refresh,
    login: () => run("login", () => NodeTunnelService.login(nodeId)),
    disconnect: () => run("disconnect", () => NodeTunnelService.disconnect(nodeId)),
    upsertRoute: (req: UpsertNodeTunnelRouteRequest) => run("upsert", () => NodeTunnelService.upsertRoute(nodeId, req)),
    deleteRoute: (hostname: string) => run("delete:" + hostname, () => NodeTunnelService.deleteRoute(nodeId, hostname)),
  };
}
