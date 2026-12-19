// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { backendFetch } from "@/lib/api";
import { API_MARKETPLACE_ENDPOINTS } from "./constants";
import type { StartMigrationRequest } from "../interfaces/migration";

export async function startMigrationBackend(sourceNodeId: string, req: StartMigrationRequest, accessToken: string) {
  return backendFetch(
    API_MARKETPLACE_ENDPOINTS.MIGRATIONS.BY_NODE(sourceNodeId),
    { method: "POST", body: JSON.stringify(req) },
    accessToken
  );
}

export async function getMigrationBackend(nodeId: string, migrationId: string, accessToken: string) {
  return backendFetch(API_MARKETPLACE_ENDPOINTS.MIGRATIONS.DETAIL(nodeId, migrationId), { method: "GET" }, accessToken);
}

export async function listMigrationsBackend(nodeId: string, accessToken: string) {
  return backendFetch(API_MARKETPLACE_ENDPOINTS.MIGRATIONS.BY_NODE(nodeId), { method: "GET" }, accessToken);
}
