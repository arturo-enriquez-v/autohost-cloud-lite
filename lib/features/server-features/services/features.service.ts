// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchServerFeatures } from "../fetch/features.client";
import type { ServerFeatures } from "../interfaces";

export const ServerFeaturesService = {
  /** The server's features; an API without GET /v1/features offers no experimental ones. */
  async get(): Promise<ServerFeatures> {
    const res = await fetchServerFeatures();
    if (res.status === 404) return { experimental: {} };
    if (!res.ok) throw new Error("Could not load the server's features");
    const data = (await res.json()) as Partial<ServerFeatures>;
    return { experimental: data.experimental ?? {}, server_cloudflare_tunnel: data.server_cloudflare_tunnel === true };
  },
};
