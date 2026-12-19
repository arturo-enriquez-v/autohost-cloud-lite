// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { getAccessTokenFromCookie } from "@/lib/cookies";
import { backendFetch } from "@/lib/api";
import { createSSEProxyStream } from "@/lib/api/sse";

export const dynamic = "force-dynamic";

/**
 * GET /api/events
 *
 * Proxies the API's event stream (GET /v1/events): node connections and job results on the user's
 * nodes, so the dashboard reloads what changed instead of polling.
 */
export async function GET(req: Request) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) {
    return new Response("Unauthorized", { status: 401 });
  }

  let upstream: Response;
  try {
    upstream = await backendFetch(
      "/v1/events",
      {
        cache: "no-store",
        signal: req.signal,
        // @ts-expect-error — Node.js fetch supports duplex half for streaming
        duplex: "half",
      },
      accessToken
    );
  } catch {
    return new Response("Backend unreachable", { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    return new Response("Backend error", { status: upstream.status });
  }

  return new Response(createSSEProxyStream(upstream.body, req.signal), {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
