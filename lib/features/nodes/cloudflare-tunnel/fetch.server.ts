// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { backendFetch } from "@/lib/api";
import type { UpsertNodeTunnelRouteRequest } from "./interfaces";

const base = (nodeId: string) => `/v1/nodes/${encodeURIComponent(nodeId)}/cloudflare-tunnel`;

export function getNodeTunnelBackend(nodeId: string, accessToken: string) {
  return backendFetch(base(nodeId), { method: "GET" }, accessToken);
}

export function nodeTunnelActionBackend(nodeId: string, action: "login" | "disconnect", accessToken: string) {
  return backendFetch(`${base(nodeId)}/${action}`, { method: "POST" }, accessToken);
}

export function upsertNodeTunnelRouteBackend(nodeId: string, req: UpsertNodeTunnelRouteRequest, accessToken: string) {
  return backendFetch(`${base(nodeId)}/routes`, { method: "PUT", body: JSON.stringify(req) }, accessToken);
}

export function deleteNodeTunnelRouteBackend(nodeId: string, hostname: string, accessToken: string) {
  return backendFetch(`${base(nodeId)}/routes/${encodeURIComponent(hostname)}`, { method: "DELETE" }, accessToken);
}
