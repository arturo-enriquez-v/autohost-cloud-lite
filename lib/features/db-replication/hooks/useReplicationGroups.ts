// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useEffect, useState } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";
import { DBReplicationService } from "../services/db-replication.service";
import { groupTouchesNode, isGroupBusy, type ReplicationGroup } from "../interfaces/group";

/** How often groups are reloaded while one is being set up or removed, without and with the event stream. */
const BUSY_POLL_MS = 4000;
const POLL_WITH_EVENTS_MS = 30000;
/** Status checks run every two minutes on the API: reload at that pace otherwise. */
const IDLE_POLL_MS = 120000;

/**
 * The user's database replication groups with their primary, replica or an access point on `nodeId` (all
 * of them without it), kept up to date with `db_replication.updated` events and polling. Nothing is
 * loaded while `enabled` is false (the server does not offer clusters).
 */
export function useReplicationGroups(nodeId?: string, enabled = true) {
  const [groups, setGroups] = useState<ReplicationGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async () => {
      if (!enabled) return;
      await DBReplicationService.list().then(
        (all) => {
          setGroups(nodeId ? all.filter((g) => groupTouchesNode(g, nodeId)) : all);
          setError(null);
          setLoading(false);
        },
        (err: unknown) => {
          setError(err instanceof Error ? err.message : "Could not load the database replicas");
          setLoading(false);
        }
      );
    },
    [nodeId, enabled]
  );
  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  useEffect(() => {
    void load();
  }, [load]);

  const busy = groups.some(isGroupBusy);
  const eventsConnected = useEventsConnected();
  useVisibleInterval(
    refresh,
    !enabled ? null : busy ? (eventsConnected ? POLL_WITH_EVENTS_MS : BUSY_POLL_MS) : IDLE_POLL_MS
  );
  useAppEvents((e) => {
    if (e.type === "db_replication.updated" && (!nodeId || e.node_id === nodeId)) void refresh();
    if (e.type === "resync") void refresh();
  });

  return enabled ? { groups, loading, error, refresh } : { groups: [], loading: false, error: null, refresh };
}
