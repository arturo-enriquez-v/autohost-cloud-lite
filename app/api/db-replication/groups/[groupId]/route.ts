// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { deleteGroupBackend, getGroupBackend } from "@/lib/features/db-replication/fetch/db-replication.server";
import { forwardResponse, UUID_RE } from "@/lib/features/db-replication/fetch/forward";

type Params = { params: Promise<{ groupId: string }> };

// GET /api/db-replication/groups/[groupId] → GET /v1/db-replication/groups/{groupId}
export async function GET(_req: Request, { params }: Params) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { groupId } = await params;
  if (!UUID_RE.test(groupId)) {
    return NextResponse.json({ error: "replication group not found" }, { status: 404 });
  }
  try {
    return forwardResponse(await getGroupBackend(groupId, accessToken), "Failed to load the replica");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/db-replication/groups/[groupId]?delete_volume=true → DELETE /v1/db-replication/groups/{groupId}
export async function DELETE(req: Request, { params }: Params) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { groupId } = await params;
  if (!UUID_RE.test(groupId)) {
    return NextResponse.json({ error: "replication group not found" }, { status: 404 });
  }
  const deleteVolume = new URL(req.url).searchParams.get("delete_volume") === "true";
  try {
    return forwardResponse(await deleteGroupBackend(groupId, deleteVolume, accessToken), "Failed to remove the replica");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
