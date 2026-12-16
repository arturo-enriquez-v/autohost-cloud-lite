// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { getMigrationBackend } from "@/lib/features/marketplace/fetch/migrations.server";

// GET /api/nodes/[id]/migrations/[migrationId] → GET /v1/nodes/{id}/migrations/{migrationId}
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; migrationId: string }> }
) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: nodeId, migrationId } = await params;
  try {
    const res = await getMigrationBackend(nodeId, encodeURIComponent(migrationId), accessToken);
    const data = await res.json().catch(() => ({ error: "Failed to load the migration" }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
