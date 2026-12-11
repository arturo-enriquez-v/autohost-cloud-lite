// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchWithAuth } from "@/lib/api/fetch-client";
import { CLIENT_OAUTH_ENDPOINTS } from "./constants";
import type { OAuthAuthorizeParams, OAuthDecision } from "../interfaces/oauth";

export async function fetchOAuthAuthorization(params: OAuthAuthorizeParams): Promise<Response> {
  const query = new URLSearchParams(
    Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")
  );
  return fetchWithAuth(`${CLIENT_OAUTH_ENDPOINTS.AUTHORIZE}?${query}`, { method: "GET" });
}

export async function fetchDecideOAuthAuthorization(decision: OAuthDecision): Promise<Response> {
  return fetchWithAuth(CLIENT_OAUTH_ENDPOINTS.AUTHORIZE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(decision),
  });
}
