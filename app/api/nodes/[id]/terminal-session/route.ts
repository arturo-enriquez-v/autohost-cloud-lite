// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { backendFetch } from "@/lib/api";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { forwardBackendError } from "@/lib/features/api-tokens/fetch/api-tokens.server";

// GET /api/nodes/[id]/terminal-session
// Returns a single-use ticket (30 s) that opens the node's terminal WebSocket. The session token stays in
// its httpOnly cookie: a WebSocket cannot send headers, and a token in the URL ends up in proxy logs.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: nodeId } = await params;
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await backendFetch(
      `/v1/nodes/${encodeURIComponent(nodeId)}/terminal/ticket`,
      { method: "POST" },
      accessToken
    );
    if (!res.ok) return forwardBackendError(res, "Could not authorize the terminal session");
    const { ticket, expires_in } = (await res.json()) as { ticket: string; expires_in: number };
    return NextResponse.json(
      {
        node_id: nodeId,
        ticket,
        expires_in,
        // PUBLIC_API_URL first: it is read when the server starts, while NEXT_PUBLIC_* is fixed at build time.
        api_url: process.env.PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_URL || "",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
