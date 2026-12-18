// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import {
  fetchCreateEndpoint,
  fetchCreateReplicationGroup,
  fetchDeleteEndpoint,
  fetchDeleteReplicationGroup,
  fetchMakeReplicationAsync,
  fetchPromoteReplica,
  fetchReplicationGroup,
  fetchReplicationGroups,
  fetchSwitchReplicationRoles,
  fetchUpdateEndpoint,
} from "../fetch/db-replication.client";
import type {
  CreateEndpointRequest,
  CreateReplicationRequest,
  ReplicationEndpoint,
  ReplicationGroup,
  UpdateEndpointRequest,
} from "../interfaces/group";

const ENDPOINT_FORBIDDEN = "You need permission to deploy containers on the access point's node.";

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return (data as { error?: string }).error || fallback;
}

export const DBReplicationService = {
  async list(): Promise<ReplicationGroup[]> {
    const res = await fetchReplicationGroups();
    if (!res.ok) throw new Error(await errorMessage(res, "Could not load the database replicas"));
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  },

  async get(id: string): Promise<ReplicationGroup> {
    const res = await fetchReplicationGroup(id);
    if (!res.ok) throw new Error(await errorMessage(res, "Could not load the replica"));
    return res.json();
  },

  /** Starts creating a replica of a PostgreSQL container on another node. */
  async create(req: CreateReplicationRequest): Promise<ReplicationGroup> {
    const res = await fetchCreateReplicationGroup(req);
    if (!res.ok) {
      if (res.status === 403) {
        throw new Error("You need terminal access on both nodes: the whole database is copied.");
      }
      throw new Error(await errorMessage(res, "Could not create the replica"));
    }
    return res.json();
  },

  async promote(id: string): Promise<ReplicationGroup> {
    const res = await fetchPromoteReplica(id);
    if (!res.ok) throw new Error(await errorMessage(res, "Could not promote the replica"));
    return res.json();
  },

  /** Starts swapping the primary and the replica. */
  async switchRoles(id: string): Promise<ReplicationGroup> {
    const res = await fetchSwitchReplicationRoles(id);
    if (!res.ok) throw new Error(await errorMessage(res, "Could not switch the roles"));
    return res.json();
  },

  async makeAsync(id: string): Promise<ReplicationGroup> {
    const res = await fetchMakeReplicationAsync(id);
    if (!res.ok) throw new Error(await errorMessage(res, "Could not switch to asynchronous"));
    return res.json();
  },

  async remove(id: string, deleteVolume: boolean): Promise<ReplicationGroup> {
    const res = await fetchDeleteReplicationGroup(id, deleteVolume);
    if (!res.ok) throw new Error(await errorMessage(res, "Could not remove the replica"));
    return res.json();
  },

  /** Adds an access point: a proxy on a node that forwards to whichever copy is the primary. */
  async createEndpoint(id: string, req: CreateEndpointRequest): Promise<ReplicationEndpoint> {
    const res = await fetchCreateEndpoint(id, req);
    if (!res.ok) {
      if (res.status === 403) throw new Error(ENDPOINT_FORBIDDEN);
      throw new Error(await errorMessage(res, "Could not add the access point"));
    }
    return res.json();
  },

  async updateEndpoint(id: string, endpointId: string, req: UpdateEndpointRequest): Promise<ReplicationEndpoint> {
    const res = await fetchUpdateEndpoint(id, endpointId, req);
    if (!res.ok) {
      if (res.status === 403) throw new Error(ENDPOINT_FORBIDDEN);
      throw new Error(await errorMessage(res, "Could not change the access point"));
    }
    return res.json();
  },

  async deleteEndpoint(id: string, endpointId: string): Promise<void> {
    const res = await fetchDeleteEndpoint(id, endpointId);
    if (!res.ok) {
      if (res.status === 403) throw new Error(ENDPOINT_FORBIDDEN);
      throw new Error(await errorMessage(res, "Could not remove the access point"));
    }
  },
};
