// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";
import { MigrationService } from "../services/migration.service";
import { isMigrationActive, type AppMigration, type StartMigrationRequest } from "../interfaces/migration";

/** How often a running migration is reloaded without the event stream, and with it (as a safety net). */
const POLL_MS = 3000;
const POLL_WITH_EVENTS_MS = 30000;

/**
 * Starts an app migration and follows it until it completes or fails: each step arrives as an
 * `app_migration.updated` event, with polling when the event stream is not connected. `onFinished` is
 * called once when the migration ends.
 */
export function useAppMigration(onFinished?: (migration: AppMigration) => void) {
  const [migration, setMigration] = useState<AppMigration | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finishedId = useRef<string | null>(null);
  const savedOnFinished = useRef(onFinished);
  useEffect(() => {
    savedOnFinished.current = onFinished;
  }, [onFinished]);

  const start = useCallback(async (sourceNodeId: string, req: StartMigrationRequest) => {
    setStarting(true);
    setError(null);
    try {
      setMigration(await MigrationService.start(sourceNodeId, req));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setStarting(false);
    }
  }, []);

  const migrationId = migration?.id;
  const sourceNodeId = migration?.source_node_id;
  const refresh = useCallback(async () => {
    if (!migrationId || !sourceNodeId) return;
    try {
      setMigration(await MigrationService.get(sourceNodeId, migrationId));
    } catch {
      // keep the last known state; the next event or tick retries
    }
  }, [migrationId, sourceNodeId]);

  const active = migration !== null && isMigrationActive(migration.status);
  const eventsConnected = useEventsConnected();
  useVisibleInterval(refresh, active ? (eventsConnected ? POLL_WITH_EVENTS_MS : POLL_MS) : null);
  useAppEvents((e) => {
    if (!migrationId) return;
    if (e.type === "app_migration.updated" && e.data.migration_id === migrationId) void refresh();
    if (e.type === "resync" && active) void refresh();
  });

  useEffect(() => {
    if (migration && !isMigrationActive(migration.status) && finishedId.current !== migration.id) {
      finishedId.current = migration.id;
      savedOnFinished.current?.(migration);
    }
  }, [migration]);

  return { migration, starting, error, start };
}
