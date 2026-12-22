// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchWithAuth } from "@/lib/api/fetch-client";
import type { NodeTunnel, UpsertNodeTunnelRouteRequest } from "./interfaces";

const base = (nodeId: string) => `/api/nodes/${encodeURIComponent(nodeId)}/cloudflare-tunnel`;

async function read(res: Response, fallback: string): Promise<NodeTunnel> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 403) throw new Error("You need network:manage on this node.");
    throw new Error((data as { error?: string }).error || fallback);
  }
  return data as NodeTunnel;
}

export const NodeTunnelService = {
  async get(nodeId: string): Promise<NodeTunnel> {
    return read(await fetchWithAuth(base(nodeId), { method: "GET" }), "Could not load the tunnel");
  },

  /** Asks the node to start a Cloudflare login; the link arrives with the node's next status. */
  async login(nodeId: string): Promise<NodeTunnel> {
    return read(
      await fetchWithAuth(base(nodeId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login" }),
      }),
      "Could not start the Cloudflare login"
    );
  },

  async disconnect(nodeId: string): Promise<NodeTunnel> {
    return read(
      await fetchWithAuth(base(nodeId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disconnect" }),
      }),
      "Could not disconnect Cloudflare"
    );
  },

  async upsertRoute(nodeId: string, req: UpsertNodeTunnelRouteRequest): Promise<NodeTunnel> {
    return read(
      await fetchWithAuth(`${base(nodeId)}/routes`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      }),
      "Could not save the route"
    );
  },

  async deleteRoute(nodeId: string, hostname: string): Promise<NodeTunnel> {
    return read(
      await fetchWithAuth(`${base(nodeId)}/routes/${encodeURIComponent(hostname)}`, { method: "DELETE" }),
      "Could not delete the route"
    );
  },
};
