// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { createEndpointBackend } from "@/lib/features/db-replication/fetch/db-replication.server";
import { forwardResponse, UUID_RE } from "@/lib/features/db-replication/fetch/forward";
import { parseEndpointBody } from "@/lib/features/db-replication/fetch/endpoint-body";

// POST /api/db-replication/groups/[groupId]/endpoints → POST /v1/db-replication/groups/{groupId}/endpoints
export async function POST(req: Request, { params }: { params: Promise<{ groupId: string }> }) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { groupId } = await params;
  if (!UUID_RE.test(groupId)) {
    return NextResponse.json({ error: "replication group not found" }, { status: 404 });
  }
  const body = parseEndpointBody(await req.json().catch(() => null), true);
  if (typeof body === "string") {
    return NextResponse.json({ error: body }, { status: 400 });
  }
  if (!UUID_RE.test(body.node_id ?? "")) {
    return NextResponse.json({ error: "invalid node_id" }, { status: 400 });
  }
  try {
    return forwardResponse(
      await createEndpointBackend(
        groupId,
        { node_id: body.node_id!, alias: body.alias, networks: body.networks, publish_port: body.publish_port },
        accessToken
      ),
      "Failed to add the access point"
    );
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
