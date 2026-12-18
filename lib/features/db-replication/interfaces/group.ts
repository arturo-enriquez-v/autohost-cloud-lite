// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

/** `sync` makes the primary wait for the replica on every commit; `async` does not. */
export type ReplicationMode = "async" | "sync";

export type ReplicationStatus =
  | "provisioning"
  | "streaming"
  | "lagging"
  | "broken"
  | "promoted"
  | "failed"
  | "removing"
  | "switching";

/** Step while `provisioning` (checking, preparing, copying) or `switching` (checking, stopping, promoting,
 * preparing, following). */
export type ReplicationStep =
  | ""
  | "checking"
  | "preparing"
  | "copying"
  | "stopping"
  | "promoting"
  | "following";

/** A PostgreSQL container and its streaming replica on another node (DBReplicationGroup in the API spec). */
export interface ReplicationGroup {
  id: string;
  user_id: string;
  engine: "postgres";
  mode: ReplicationMode;
  status: ReplicationStatus;
  step: ReplicationStep;
  primary_node_id: string;
  primary_container: string;
  replica_node_id: string;
  replica_container: string;
  publish_replica: boolean;
  wal_keep_limit_mb: number;
  /** The roles are swapped: the primary is the copy the group created, the replica the original. */
  switched: boolean;
  /** The primary's image, by digest, that the replica runs. */
  image?: string;
  pg_version?: string;
  /** Where the replica connects to the primary (the primary node's VPN address). */
  primary_host?: string;
  primary_port?: string;
  /** Container forwarding replication connections when the primary does not publish its port. */
  relay?: string;
  /** Port of the replica on the replica node's VPN address, when published. */
  replica_port?: string;
  lag_seconds?: number;
  retained_bytes?: number;
  last_checked_at?: string;
  warnings: string[];
  /** What failed, by step. */
  error?: string;
  /** The job whose error has the node's reason. */
  failed_job_id?: string;
  /** Access points: proxies that forward to whichever copy is the primary. */
  endpoints?: ReplicationEndpoint[];
  created_at: string;
  updated_at: string;
}

/** An access point of a group (DBReplicationEndpoint in the API spec). */
export interface ReplicationEndpoint {
  id: string;
  group_id: string;
  node_id: string;
  /** Name apps use on the networks the proxy joins. */
  alias: string;
  networks: string[];
  /** Port of the proxy on the node's VPN address, when published. */
  publish_port?: string;
  /** `ready` when the node applied the latest change. */
  status: "applying" | "ready" | "failed";
  /** Address the proxy forwards to, as the node last applied it. */
  target?: string;
  /** The proxy refuses connections: the cluster has no primary to send them to. */
  paused: boolean;
  error?: string;
  failed_job_id?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateEndpointRequest {
  node_id: string;
  alias?: string;
  networks: string[];
  publish_port?: string;
}

/** Replaces the networks and the published port of an access point; an empty port stops publishing. */
export interface UpdateEndpointRequest {
  networks: string[];
  publish_port: string;
}

export interface CreateReplicationRequest {
  node_id: string;
  container: string;
  replica_node_id: string;
  mode: ReplicationMode;
  publish_replica?: boolean;
  wal_keep_limit_mb?: number;
}

/** Groups whose replica follows the primary. */
export function isReplicationRunning(status: ReplicationStatus): boolean {
  return status === "streaming" || status === "lagging" || status === "broken";
}

/** Groups waiting for a node to report. */
export function isReplicationBusy(status: ReplicationStatus): boolean {
  return status === "provisioning" || status === "removing" || status === "switching";
}

/** Whether a container's image looks like PostgreSQL (or a distribution of it). */
export function isPostgresImage(image: string): boolean {
  const repo = image.toLowerCase().split("@")[0];
  const last = (repo.split("/").pop() ?? "").split(":")[0];
  return /^(postgres|postgresql|postgis|timescaledb(-ha)?|pgvector|supabase-postgres)$/.test(last);
}

/** Whether the API is waiting for a node about the group or one of its access points. */
export function isGroupBusy(group: ReplicationGroup): boolean {
  return isReplicationBusy(group.status) || (group.endpoints ?? []).some((e) => e.status === "applying");
}

/** What a container is to a replication group on its node. */
export type ContainerReplicationRole = "primary" | "replica" | "relay" | "proxy";

/** Name of the container that forwards replication connections to a primary (the agent's relayContainerName). */
export function relayContainerName(groupId: string): string {
  return `autohost-dbrelay-${groupId}`;
}

/** Name of the proxy of a group's access point on a node (the agent's proxyContainerName). */
export function proxyContainerName(groupId: string): string {
  return `autohost-dbproxy-${groupId}`;
}

/** Groups with a container on `nodeId`: its primary, its replica or an access point. */
export function groupTouchesNode(group: ReplicationGroup, nodeId: string): boolean {
  return (
    group.primary_node_id === nodeId ||
    group.replica_node_id === nodeId ||
    (group.endpoints ?? []).some((e) => e.node_id === nodeId)
  );
}

/**
 * The containers of `nodeId` that take part in a replication group that is being set up or followed, by
 * name. Failed and promoted groups no longer depend on them, except for access points, which keep
 * forwarding to a promoted replica.
 */
export function replicationContainers(
  groups: ReplicationGroup[],
  nodeId: string
): Map<string, { role: ContainerReplicationRole; group: ReplicationGroup }> {
  const out = new Map<string, { role: ContainerReplicationRole; group: ReplicationGroup }>();
  for (const group of groups) {
    if (group.status !== "failed" && (group.endpoints ?? []).some((e) => e.node_id === nodeId)) {
      out.set(proxyContainerName(group.id), { role: "proxy", group });
    }
    if (group.status === "failed" || group.status === "promoted") continue;
    if (group.primary_node_id === nodeId) {
      out.set(group.primary_container, { role: "primary", group });
      if (group.relay) out.set(group.relay, { role: "relay", group });
    }
    if (group.replica_node_id === nodeId) out.set(group.replica_container, { role: "replica", group });
  }
  return out;
}

/** "PostgreSQL 16.16 (Debian …)", or just "PostgreSQL" when the version is not known. */
export function engineLabel(group: Pick<ReplicationGroup, "pg_version">): string {
  return group.pg_version ? `PostgreSQL ${group.pg_version}` : "PostgreSQL";
}
