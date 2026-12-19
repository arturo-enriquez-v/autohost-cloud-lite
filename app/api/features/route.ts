// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { getServerFeaturesBackend } from "@/lib/features/server-features/fetch/features.server";
import { forwardResponse } from "@/lib/features/db-replication/fetch/forward";

// GET /api/features → GET /v1/features
export async function GET() {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return forwardResponse(await getServerFeaturesBackend(accessToken), "Failed to load the server's features");
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
