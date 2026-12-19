// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import {
  deleteEndpointBackend,
  updateEndpointBackend,
} from "@/lib/features/db-replication/fetch/db-replication.server";
import { forwardResponse, UUID_RE } from "@/lib/features/db-replication/fetch/forward";
import { parseEndpointBody } from "@/lib/features/db-replication/fetch/endpoint-body";

type Params = { params: Promise<{ groupId: string; endpointId: string }> };

async function ids(params: Params["params"]) {
  const { groupId, endpointId } = await params;
  return UUID_RE.test(groupId) && UUID_RE.test(endpointId) ? { groupId, endpointId } : null;
}

// PATCH /api/db-replication/groups/[groupId]/endpoints/[endpointId] → PATCH /v1/db-replication/groups/{groupId}/endpoints/{endpointId}
export async function PATCH(req: Request, { params }: Params) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const target = await ids(params);
  if (!target) {
    return NextResponse.json({ error: "access point not found" }, { status: 404 });
  }
  const body = parseEndpointBody(await req.json().catch(() => null), false);
  if (typeof body === "string") {
    return NextResponse.json({ error: body }, { status: 400 });
  }
  try {
    return forwardResponse(
      await updateEndpointBackend(
        target.groupId,
        target.endpointId,
        { networks: body.networks, publish_port: body.publish_port },
        accessToken
      ),
      "Failed to change the access point"
    );
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/db-replication/groups/[groupId]/endpoints/[endpointId] → DELETE /v1/db-replication/groups/{groupId}/endpoints/{endpointId}
export async function DELETE(_req: Request, { params }: Params) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const target = await ids(params);
  if (!target) {
    return NextResponse.json({ error: "access point not found" }, { status: 404 });
  }
  try {
    const res = await deleteEndpointBackend(target.groupId, target.endpointId, accessToken);
    // A 204 cannot carry the JSON body forwardResponse writes.
    if (res.status === 204) return new NextResponse(null, { status: 204 });
    return forwardResponse(res, "Failed to remove the access point");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
