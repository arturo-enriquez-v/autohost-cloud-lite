// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

/** A hostname the node's Cloudflare Tunnel publishes (GET /v1/nodes/{nodeId}/cloudflare-tunnel). */
export interface NodeTunnelRoute {
  hostname: string;
  /** Port on the node (127.0.0.1) the hostname goes to. */
  port: number;
  container_name: string;
  created_at: string;
  updated_at: string;
  /** The node serves the hostname on this port. */
  applied: boolean;
  /** The hostname's DNS record points at the node's tunnel. */
  dns_configured: boolean;
  dns_message: string;
}

/** A node's Cloudflare Tunnel, run by its agent with the user's own Cloudflare account. */
export interface NodeTunnel {
  node_id: string;
  node_connected: boolean;
  /** When the node last reported its tunnel; null if it never did. */
  reported_at: string | null;
  installed: boolean;
  authenticated: boolean;
  zone: string;
  tunnel_id: string;
  tunnel_name: string;
  running: boolean;
  connections: number;
  login_in_progress: boolean;
  login_url: string;
  error: string;
  routes: NodeTunnelRoute[];
  logs: string[];
}

export interface UpsertNodeTunnelRouteRequest {
  hostname: string;
  port: number;
  container_name?: string;
}
