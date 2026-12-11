// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

// Shapes from autohost-cloud-api/api/openapi.yaml (describeOAuthAuthorization, decideOAuthAuthorization).

import type { ApiTokenScope } from "@/lib/features/api-tokens/interfaces/api-token";

/** The parameters of an OAuth authorization request, as /oauth/authorize forwards them to the consent page. */
export interface OAuthAuthorizeParams {
  client_id: string;
  redirect_uri: string;
  response_type: string;
  code_challenge: string;
  code_challenge_method: string;
  state?: string;
  scope?: string;
  resource?: string;
}

export const OAUTH_PARAM_NAMES = [
  "client_id",
  "redirect_uri",
  "response_type",
  "code_challenge",
  "code_challenge_method",
  "state",
  "scope",
  "resource",
] as const;

export interface OAuthAuthorizationRequest {
  client_id: string;
  client_name: string;
  redirect_uri: string;
  /** Host the browser returns to; shown so the user can tell who is asking. */
  redirect_host: string;
  /** Scope the client asked for; empty if none. A hint only: the user chooses. */
  requested_scope: string;
}

/** The user's answer: when approving, the access granted, as for a personal API token. */
export interface OAuthAnswer {
  approve: boolean;
  scope?: ApiTokenScope;
  permissions?: string[];
}

/** The request (without the scope the client asked for, which was only a hint) plus the answer. */
export type OAuthDecision = Omit<OAuthAuthorizeParams, "scope"> & OAuthAnswer;

export interface OAuthDecisionResult {
  /** The client's redirect_uri with a code (or error=access_denied) and state. */
  redirect_to: string;
}
