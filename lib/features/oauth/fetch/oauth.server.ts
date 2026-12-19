// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { backendFetch } from "@/lib/api";
import { OAUTH_ENDPOINTS } from "./constants";

// The API takes the session only in the Authorization header here (no cookie), which backendFetch sets.

export async function describeOAuthAuthorizationBackend(query: string, accessToken: string) {
  return backendFetch(`${OAUTH_ENDPOINTS.AUTHORIZE}?${query}`, { method: "GET" }, accessToken);
}

export async function decideOAuthAuthorizationBackend(body: unknown, accessToken: string) {
  return backendFetch(
    OAUTH_ENDPOINTS.AUTHORIZE,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    accessToken
  );
}
