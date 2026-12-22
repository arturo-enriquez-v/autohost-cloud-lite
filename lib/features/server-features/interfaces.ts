// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

/** Experimental features the API knows (ServerFeatures in the API spec). */
export type ExperimentalFeature = "clusters";

/** What this server offers (GET /v1/features). */
export interface ServerFeatures {
  /** Every experimental feature and whether the operator enabled it with EXPERIMENTAL_FEATURES. */
  experimental: Partial<Record<ExperimentalFeature, boolean>>;
  /** Whether the API runs its own Cloudflare Tunnel (CLOUDFLARE_SERVER_TUNNEL_ENABLED). */
  server_cloudflare_tunnel?: boolean;
}
