// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchWithAuth } from "@/lib/api/fetch-client";
import { CLIENT_API_MARKETPLACE_ENDPOINTS } from "./constants";
import type { StartMigrationRequest } from "../interfaces/migration";

export async function fetchStartMigration(sourceNodeId: string, req: StartMigrationRequest): Promise<Response> {
  return fetchWithAuth(CLIENT_API_MARKETPLACE_ENDPOINTS.MIGRATIONS.BY_NODE(sourceNodeId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
}

export async function fetchMigration(nodeId: string, migrationId: string): Promise<Response> {
  return fetchWithAuth(CLIENT_API_MARKETPLACE_ENDPOINTS.MIGRATIONS.DETAIL(nodeId, migrationId), { method: "GET" });
}
