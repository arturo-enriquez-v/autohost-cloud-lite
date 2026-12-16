// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchMigration, fetchStartMigration } from "../fetch/migrations.client";
import type { AppMigration, StartMigrationRequest } from "../interfaces/migration";

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const data = await res.json().catch(() => ({}));
  return (data as { error?: string }).error || fallback;
}

export const MigrationService = {
  /** Starts moving or cloning an app of `sourceNodeId` to another node. */
  async start(sourceNodeId: string, req: StartMigrationRequest): Promise<AppMigration> {
    const res = await fetchStartMigration(sourceNodeId, req);
    if (!res.ok) {
      if (res.status === 403) {
        throw new Error("You need permission to deploy containers on both nodes.");
      }
      throw new Error(await errorMessage(res, "Could not start the migration"));
    }
    return res.json();
  },

  /** Reads a migration through one of its nodes. */
  async get(nodeId: string, migrationId: string): Promise<AppMigration> {
    const res = await fetchMigration(nodeId, migrationId);
    if (!res.ok) throw new Error(await errorMessage(res, "Could not load the migration"));
    return res.json();
  },
};
