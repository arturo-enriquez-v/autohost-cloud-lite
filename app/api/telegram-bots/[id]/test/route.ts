// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { testSavedTelegramBotBackend } from "@/lib/features/telegram-bots/fetch/telegram-bots.server";
import { backendJSONResponse } from "@/lib/api/backend-response";

// POST /api/telegram-bots/[id]/test — test message with a saved bot, sent by the API with its token.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  try {
    return await backendJSONResponse(await testSavedTelegramBotBackend(id, accessToken));
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
