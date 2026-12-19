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
  /** Whether data a previous install left on the target is replaced. */
  replace_target_data?: boolean;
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
  /** Delete the volumes a previous install of the app left on the target, so the imported data takes their place. */
  replace_target_data?: boolean;
}

export function isMigrationActive(status: MigrationStatus): boolean {
  return status === "exporting" || status === "transferring" || status === "importing";
}

/** Start of the target node's error when a previous install of the app left its volumes there. */
const LEFTOVER_DATA_ERROR = "data from a previous install of the app is still on this node";

export function isLeftoverDataError(jobError: string | null | undefined): boolean {
  return !!jobError && jobError.includes(LEFTOVER_DATA_ERROR);
}
