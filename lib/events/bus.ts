// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

/**
 * In-page bus for the API's event stream (GET /v1/events). EventsProvider owns the connection and feeds
 * it; hooks and helpers subscribe here to reload what changed, and check `isEventsConnected()` to poll
 * less while events arrive.
 */

export type NodeStatusEvent = {
  type: "node.status";
  node_id: string;
  data: { status: "online" | "offline" };
};

export type JobUpdatedEvent = {
  type: "job.updated";
  node_id: string;
  data: { job_id: string; status: string; command_type?: string };
};

/** A service monitor got a check result. Only for users with monitors:read on the node. */
export type MonitorUpdatedEvent = {
  type: "monitor.updated";
  node_id: string;
  data: {
    monitor_id: string;
    status: "healthy" | "degraded" | "down";
    consecutive_failures: number;
    latency_ms: number;
    message: string;
    checked_at: string;
  };
};

/** An alert event was recorded for the node. Only for users with alerts:read on the node. */
export type AlertCreatedEvent = {
  type: "alert.created";
  node_id: string;
  data: { alert_type: string };
};

/**
 * An app migration from or to the node changed step. Sent for both nodes, to users with containers:read.
 */
export type AppMigrationUpdatedEvent = {
  type: "app_migration.updated";
  node_id: string;
  data: { migration_id: string; app_name: string; status: string };
};

/**
 * A database replication group with its primary or replica on the node changed. Sent for both nodes, to
 * users with containers:read.
 */
export type DBReplicationUpdatedEvent = {
  type: "db_replication.updated";
  node_id: string;
  data: { group_id: string; status: string; step: string };
};

/** The node reported the status of its Cloudflare Tunnel. Only for users with network:read on the node. */
export type NodeTunnelUpdatedEvent = {
  type: "node_tunnel.updated";
  node_id: string;
};

/**
 * `resync` is sent by the page itself when the stream (re)connects: events may have been missed, so
 * listeners should reload their data once.
 */
export type ResyncEvent = { type: "resync" };

export type AppEvent =
  | NodeStatusEvent
  | JobUpdatedEvent
  | MonitorUpdatedEvent
  | AlertCreatedEvent
  | AppMigrationUpdatedEvent
  | DBReplicationUpdatedEvent
  | NodeTunnelUpdatedEvent
  | ResyncEvent;

type Listener = (event: AppEvent) => void;

const listeners = new Set<Listener>();
const connectionListeners = new Set<(connected: boolean) => void>();
let connected = false;

/** Calls `listener` for every event until the returned function is called. */
export function subscribeEvents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether the event stream is open: changes arrive as events, so polling can slow down. */
export function isEventsConnected(): boolean {
  return connected;
}

/** Calls `listener` whenever the stream opens or closes, until the returned function is called. */
export function subscribeEventsConnection(listener: (connected: boolean) => void): () => void {
  connectionListeners.add(listener);
  return () => {
    connectionListeners.delete(listener);
  };
}

/** For EventsProvider only. */
export function emitEvent(event: AppEvent) {
  for (const l of [...listeners]) {
    try {
      l(event);
    } catch (err) {
      console.error("[events] listener failed:", err);
    }
  }
}

/** For EventsProvider only. */
export function setEventsConnected(value: boolean) {
  if (connected === value) return;
  connected = value;
  for (const l of [...connectionListeners]) l(value);
}
