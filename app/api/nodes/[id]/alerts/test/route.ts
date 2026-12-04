// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { testNodeAlertConfigBackend } from "@/lib/features/nodes/config/fetch/node-alert.server";
import { backendJSONResponse } from "@/lib/api/backend-response";

// POST /api/nodes/[id]/alerts/test — test message with the node's saved Telegram settings.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id: nodeId } = await params;
  const body = (await req.json().catch(() => ({}))) as { telegram_chat_id?: unknown };
  const chatId = typeof body.telegram_chat_id === "string" ? body.telegram_chat_id : undefined;
  try {
    return await backendJSONResponse(await testNodeAlertConfigBackend(nodeId, chatId, accessToken));
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
