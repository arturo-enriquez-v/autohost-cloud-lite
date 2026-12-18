// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

export const API_DB_REPLICATION_ENDPOINTS = {
  GROUPS: "/v1/db-replication/groups",
  GROUP: (id: string) => `/v1/db-replication/groups/${id}`,
  PROMOTE: (id: string) => `/v1/db-replication/groups/${id}/promote`,
  ASYNC: (id: string) => `/v1/db-replication/groups/${id}/async`,
  SWITCH: (id: string) => `/v1/db-replication/groups/${id}/switch`,
  ENDPOINTS: (id: string) => `/v1/db-replication/groups/${id}/endpoints`,
  ENDPOINT: (id: string, endpointId: string) => `/v1/db-replication/groups/${id}/endpoints/${endpointId}`,
};

export const CLIENT_DB_REPLICATION_ENDPOINTS = {
  GROUPS: "/api/db-replication/groups",
  GROUP: (id: string) => `/api/db-replication/groups/${encodeURIComponent(id)}`,
  PROMOTE: (id: string) => `/api/db-replication/groups/${encodeURIComponent(id)}/promote`,
  ASYNC: (id: string) => `/api/db-replication/groups/${encodeURIComponent(id)}/async`,
  SWITCH: (id: string) => `/api/db-replication/groups/${encodeURIComponent(id)}/switch`,
  ENDPOINTS: (id: string) => `/api/db-replication/groups/${encodeURIComponent(id)}/endpoints`,
  ENDPOINT: (id: string, endpointId: string) =>
    `/api/db-replication/groups/${encodeURIComponent(id)}/endpoints/${encodeURIComponent(endpointId)}`,
};
