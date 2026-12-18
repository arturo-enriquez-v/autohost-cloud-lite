// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { switchGroupRolesBackend } from "@/lib/features/db-replication/fetch/db-replication.server";
import { forwardResponse, UUID_RE } from "@/lib/features/db-replication/fetch/forward";

// POST /api/db-replication/groups/[groupId]/switch → POST /v1/db-replication/groups/{groupId}/switch
export async function POST(_req: Request, { params }: { params: Promise<{ groupId: string }> }) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { groupId } = await params;
  if (!UUID_RE.test(groupId)) {
    return NextResponse.json({ error: "replication group not found" }, { status: 404 });
  }
  try {
    return forwardResponse(await switchGroupRolesBackend(groupId, accessToken), "Failed to switch the roles");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
