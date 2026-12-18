// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useEffect, useState } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";
import { DBReplicationService } from "../services/db-replication.service";
import { isReplicationBusy, type ReplicationGroup } from "../interfaces/group";

const BUSY_POLL_MS = 4000;
const POLL_WITH_EVENTS_MS = 30000;
const IDLE_POLL_MS = 120000;

/**
 * One database replication group, kept up to date with `db_replication.updated` events and polling.
 * `gone` turns true once the API no longer has it (deleted, or never the user's).
 */
export function useReplicationGroup(id: string) {
  const [group, setGroup] = useState<ReplicationGroup | null>(null);
  const [loading, setLoading] = useState(true);
  const [gone, setGone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      DBReplicationService.get(id).then(
        (g) => {
          setGroup(g);
          setGone(false);
          setError(null);
          setLoading(false);
        },
        (err: unknown) => {
          const message = err instanceof Error ? err.message : "Could not load the database cluster";
          if (/not found/i.test(message)) setGone(true);
          else setError(message);
          setLoading(false);
        }
      ),
    [id]
  );
  const refresh = useCallback(async () => {
    await load();
  }, [load]);

  useEffect(() => {
    void load();
  }, [load]);

  const busy = group !== null && isReplicationBusy(group.status);
  const eventsConnected = useEventsConnected();
  useVisibleInterval(refresh, gone ? null : busy ? (eventsConnected ? POLL_WITH_EVENTS_MS : BUSY_POLL_MS) : IDLE_POLL_MS);
  useAppEvents((e) => {
    if (e.type === "db_replication.updated" && e.data.group_id === id) void refresh();
    if (e.type === "resync") void refresh();
  });

  return { group, loading, gone, error, refresh };
}
