// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { createGroupBackend, listGroupsBackend } from "@/lib/features/db-replication/fetch/db-replication.server";
import { forwardResponse, UUID_RE } from "@/lib/features/db-replication/fetch/forward";

// GET /api/db-replication/groups → GET /v1/db-replication/groups
export async function GET() {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return forwardResponse(await listGroupsBackend(accessToken), "Failed to list replicas");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/db-replication/groups → POST /v1/db-replication/groups: replicate a PostgreSQL container
export async function POST(req: Request) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { node_id, container, replica_node_id, mode, publish_replica, wal_keep_limit_mb } = body ?? {};
  if (typeof node_id !== "string" || !UUID_RE.test(node_id) || typeof replica_node_id !== "string" || !UUID_RE.test(replica_node_id)) {
    return NextResponse.json({ error: "node_id and replica_node_id must be node IDs" }, { status: 400 });
  }
  if (typeof container !== "string" || !container) {
    return NextResponse.json({ error: "container is required" }, { status: 400 });
  }
  if (mode !== "async" && mode !== "sync") {
    return NextResponse.json({ error: "mode must be async or sync" }, { status: 400 });
  }
  if (publish_replica !== undefined && typeof publish_replica !== "boolean") {
    return NextResponse.json({ error: "publish_replica must be a boolean" }, { status: 400 });
  }
  if (wal_keep_limit_mb !== undefined && (typeof wal_keep_limit_mb !== "number" || !Number.isInteger(wal_keep_limit_mb))) {
    return NextResponse.json({ error: "wal_keep_limit_mb must be an integer" }, { status: 400 });
  }
  try {
    const res = await createGroupBackend(
      {
        node_id,
        container,
        replica_node_id,
        mode,
        publish_replica: publish_replica === true,
        ...(wal_keep_limit_mb !== undefined ? { wal_keep_limit_mb: wal_keep_limit_mb as number } : {}),
      },
      accessToken
    );
    return forwardResponse(res, "Failed to create the replica");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
