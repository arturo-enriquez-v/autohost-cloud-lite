// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

// Shapes from autohost-cloud-api/api/openapi.yaml (APIToken, CreateAPITokenRequest, CreatedAPIToken).

export type ApiTokenScope = "read" | "custom" | "write";

export interface ApiToken {
  id: string;
  name: string;
  token_prefix: string;
  scope: ApiTokenScope;
  /** Node permissions of a `custom` token; empty for the other scopes. */
  permissions: string[];
  expires_at: string;
  created_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
  /**
   * Set on access granted to an app through OAuth (e.g. claude.ai), named after the app. Its `expires_at`
   * is the current 1-hour access token, renewed by the app until `refresh_expires_at`.
   */
  oauth_client_id?: string | null;
  refresh_expires_at?: string | null;
}

export interface CreateApiTokenInput {
  name: string;
  scope: ApiTokenScope;
  permissions?: string[];
  expires_in_days?: number;
}

export interface CreatedApiToken {
  token: string;
  api_token: ApiToken;
}
