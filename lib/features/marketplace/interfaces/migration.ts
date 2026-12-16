// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

/** `clone` starts the app again on the source once its data is packed; `move` leaves it stopped there. */
export type MigrationMode = "clone" | "move";

export type MigrationStatus = "exporting" | "transferring" | "importing" | "completed" | "failed";

/** An app copied from one node to another (AppMigration in the API spec). */
export interface AppMigration {
  id: string;
  user_id: string;
  app_name: string;
  source_node_id: string;
  target_node_id: string;
  mode: MigrationMode;
  status: MigrationStatus;
  /** The app.export job on the source; its error explains a failed export. */
  export_job_id?: string;
  /** The app.import job on the target; its error explains a failed import. */
  import_job_id?: string;
  archive_size_bytes?: number;
  /** What the copy may not carry or keep the same, as the nodes reported it. */
  warnings: string[];
  /** Why the migration failed, by step. */
  error?: string;
  created_at: string;
  updated_at: string;
  finished_at?: string;
}

export interface StartMigrationRequest {
  app_name: string;
  target_node_id: string;
  mode: MigrationMode;
}

export function isMigrationActive(status: MigrationStatus): boolean {
  return status === "exporting" || status === "transferring" || status === "importing";
}
