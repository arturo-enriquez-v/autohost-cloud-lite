// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchDecideOAuthAuthorization, fetchOAuthAuthorization } from "../fetch/oauth.client";
import type {
  OAuthAuthorizationRequest,
  OAuthAuthorizeParams,
  OAuthDecision,
  OAuthDecisionResult,
} from "../interfaces/oauth";

async function errorMessage(res: Response, fallback: string) {
  const err = await res.json().catch(() => ({}));
  return (err as { error?: string }).error || fallback;
}

export const OAuthService = {
  async describe(params: OAuthAuthorizeParams): Promise<OAuthAuthorizationRequest> {
    const res = await fetchOAuthAuthorization(params);
    if (!res.ok) throw new Error(await errorMessage(res, "Invalid authorization request"));
    return res.json();
  },

  async decide(decision: OAuthDecision): Promise<OAuthDecisionResult> {
    const res = await fetchDecideOAuthAuthorization(decision);
    if (!res.ok) throw new Error(await errorMessage(res, "Could not complete the authorization"));
    return res.json();
  },
};
