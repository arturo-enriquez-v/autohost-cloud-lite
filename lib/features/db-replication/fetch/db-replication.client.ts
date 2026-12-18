// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchWithAuth } from "@/lib/api/fetch-client";
import { CLIENT_DB_REPLICATION_ENDPOINTS as E } from "./constants";
import type { CreateReplicationRequest } from "../interfaces/group";

export async function fetchReplicationGroups(): Promise<Response> {
  return fetchWithAuth(E.GROUPS, { method: "GET" });
}

export async function fetchCreateReplicationGroup(req: CreateReplicationRequest): Promise<Response> {
  return fetchWithAuth(E.GROUPS, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
}

export async function fetchReplicationGroup(id: string): Promise<Response> {
  return fetchWithAuth(E.GROUP(id), { method: "GET" });
}

export async function fetchDeleteReplicationGroup(id: string, deleteVolume: boolean): Promise<Response> {
  return fetchWithAuth(E.GROUP(id) + (deleteVolume ? "?delete_volume=true" : ""), { method: "DELETE" });
}

export async function fetchPromoteReplica(id: string): Promise<Response> {
  return fetchWithAuth(E.PROMOTE(id), { method: "POST" });
}

export async function fetchSwitchReplicationRoles(id: string): Promise<Response> {
  return fetchWithAuth(E.SWITCH(id), { method: "POST" });
}

export async function fetchMakeReplicationAsync(id: string): Promise<Response> {
  return fetchWithAuth(E.ASYNC(id), { method: "POST" });
}
