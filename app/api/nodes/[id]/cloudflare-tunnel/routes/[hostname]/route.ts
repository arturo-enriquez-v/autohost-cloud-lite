// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { deleteNodeTunnelRouteBackend } from "@/lib/features/nodes/cloudflare-tunnel/fetch.server";

// DELETE /api/nodes/[id]/cloudflare-tunnel/routes/[hostname] → DELETE /v1/nodes/{id}/cloudflare-tunnel/routes/{hostname}
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; hostname: string }> }) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, hostname } = await params;
  try {
    const res = await deleteNodeTunnelRouteBackend(id, hostname, accessToken);
    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = res.ok ? {} : { error: text.trim() || "Failed to delete the route" };
    }
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
