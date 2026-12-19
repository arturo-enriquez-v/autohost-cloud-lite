// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { backendFetch } from "@/lib/api";
import { API_DB_REPLICATION_ENDPOINTS as E } from "./constants";
import type { CreateEndpointRequest, CreateReplicationRequest, UpdateEndpointRequest } from "../interfaces/group";

export async function listGroupsBackend(accessToken: string) {
  return backendFetch(E.GROUPS, { method: "GET" }, accessToken);
}

export async function createGroupBackend(req: CreateReplicationRequest, accessToken: string) {
  return backendFetch(E.GROUPS, { method: "POST", body: JSON.stringify(req) }, accessToken);
}

export async function getGroupBackend(id: string, accessToken: string) {
  return backendFetch(E.GROUP(encodeURIComponent(id)), { method: "GET" }, accessToken);
}

export async function deleteGroupBackend(id: string, deleteVolume: boolean, accessToken: string) {
  const query = deleteVolume ? "?delete_volume=true" : "";
  return backendFetch(E.GROUP(encodeURIComponent(id)) + query, { method: "DELETE" }, accessToken);
}

export async function promoteGroupBackend(id: string, accessToken: string) {
  return backendFetch(E.PROMOTE(encodeURIComponent(id)), { method: "POST" }, accessToken);
}

export async function switchGroupRolesBackend(id: string, accessToken: string) {
  return backendFetch(E.SWITCH(encodeURIComponent(id)), { method: "POST" }, accessToken);
}

export async function makeGroupAsyncBackend(id: string, accessToken: string) {
  return backendFetch(E.ASYNC(encodeURIComponent(id)), { method: "POST" }, accessToken);
}

export async function createEndpointBackend(id: string, req: CreateEndpointRequest, accessToken: string) {
  return backendFetch(E.ENDPOINTS(encodeURIComponent(id)), { method: "POST", body: JSON.stringify(req) }, accessToken);
}

export async function updateEndpointBackend(
  id: string,
  endpointId: string,
  req: UpdateEndpointRequest,
  accessToken: string
) {
  return backendFetch(
    E.ENDPOINT(encodeURIComponent(id), encodeURIComponent(endpointId)),
    { method: "PATCH", body: JSON.stringify(req) },
    accessToken
  );
}

export async function deleteEndpointBackend(id: string, endpointId: string, accessToken: string) {
  return backendFetch(
    E.ENDPOINT(encodeURIComponent(id), encodeURIComponent(endpointId)),
    { method: "DELETE" },
    accessToken
  );
}
