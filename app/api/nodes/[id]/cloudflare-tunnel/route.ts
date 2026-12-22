// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import {
  getNodeTunnelBackend,
  nodeTunnelActionBackend,
  upsertNodeTunnelRouteBackend,
} from "@/lib/features/nodes/cloudflare-tunnel/fetch.server";

type Params = { params: Promise<{ id: string }> };

/** Forwards the API's answer; an error body that is not JSON keeps its text as the message. */
async function forward(res: Response, fallback: string) {
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = res.ok ? {} : { error: text.trim() || fallback };
  }
  return NextResponse.json(data, { status: res.status });
}

// GET /api/nodes/[id]/cloudflare-tunnel → GET /v1/nodes/{id}/cloudflare-tunnel
export async function GET(_req: Request, { params }: Params) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  try {
    return forward(await getNodeTunnelBackend(id, accessToken), "Failed to load the tunnel");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/nodes/[id]/cloudflare-tunnel {action: "login" | "disconnect"} → POST /v1/nodes/{id}/cloudflare-tunnel/{action}
export async function POST(req: Request, { params }: Params) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  let body: { action?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (body.action !== "login" && body.action !== "disconnect") {
    return NextResponse.json({ error: "action must be login or disconnect" }, { status: 400 });
  }
  try {
    return forward(await nodeTunnelActionBackend(id, body.action, accessToken), "Failed to update the tunnel");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PUT /api/nodes/[id]/cloudflare-tunnel → PUT /v1/nodes/{id}/cloudflare-tunnel/routes
export async function PUT(req: Request, { params }: Params) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  let body: { hostname?: unknown; port?: unknown; container_name?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (typeof body.hostname !== "string" || typeof body.port !== "number") {
    return NextResponse.json({ error: "hostname and port are required" }, { status: 400 });
  }
  if (body.container_name !== undefined && typeof body.container_name !== "string") {
    return NextResponse.json({ error: "container_name must be a string" }, { status: 400 });
  }
  try {
    const res = await upsertNodeTunnelRouteBackend(
      id,
      { hostname: body.hostname, port: body.port, container_name: body.container_name },
      accessToken
    );
    return forward(res, "Failed to save the route");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
