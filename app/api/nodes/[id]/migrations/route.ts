// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import {
  listMigrationsBackend,
  startMigrationBackend,
} from "@/lib/features/marketplace/fetch/migrations.server";
import type { MigrationMode } from "@/lib/features/marketplace/interfaces/migration";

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

// GET /api/nodes/[id]/migrations → GET /v1/nodes/{id}/migrations
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: nodeId } = await params;
  try {
    return forward(await listMigrationsBackend(nodeId, accessToken), "Failed to list migrations");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST /api/nodes/[id]/migrations → POST /v1/nodes/{id}/migrations: move or clone an app of this node
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: nodeId } = await params;

  let body: { app_name?: unknown; target_node_id?: unknown; mode?: unknown; replace_target_data?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (typeof body.app_name !== "string" || typeof body.target_node_id !== "string") {
    return NextResponse.json({ error: "app_name and target_node_id are required" }, { status: 400 });
  }
  if (body.mode !== "clone" && body.mode !== "move") {
    return NextResponse.json({ error: "mode must be clone or move" }, { status: 400 });
  }
  if (body.replace_target_data !== undefined && typeof body.replace_target_data !== "boolean") {
    return NextResponse.json({ error: "replace_target_data must be a boolean" }, { status: 400 });
  }

  try {
    const res = await startMigrationBackend(
      nodeId,
      {
        app_name: body.app_name,
        target_node_id: body.target_node_id,
        mode: body.mode as MigrationMode,
        replace_target_data: body.replace_target_data === true,
      },
      accessToken
    );
    return forward(res, "Failed to start the migration");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
