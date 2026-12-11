// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { getAccessTokenFromCookie } from "@/lib/cookies";
import { forwardBackendError } from "@/lib/features/api-tokens/fetch/api-tokens.server";
import {
  decideOAuthAuthorizationBackend,
  describeOAuthAuthorizationBackend,
} from "@/lib/features/oauth/fetch/oauth.server";
import { OAUTH_PARAM_NAMES } from "@/lib/features/oauth/interfaces/oauth";

/** GET /api/oauth/authorize?client_id=...: validates an authorization request for the consent page. */
export async function GET(req: Request) {
  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Forward only the OAuth parameters.
  const incoming = new URL(req.url).searchParams;
  const query = new URLSearchParams();
  for (const name of OAUTH_PARAM_NAMES) {
    const value = incoming.get(name);
    if (value) query.set(name, value);
  }

  try {
    const res = await describeOAuthAuthorizationBackend(query.toString(), accessToken);
    if (!res.ok) return forwardBackendError(res, "Invalid authorization request");
    return NextResponse.json(await res.json(), { status: 200 });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Reports whether the request comes from the panel itself. The session cookie is SameSite=Lax, which
 * still lets sibling subdomains (other self-hosted apps on the same domain) send it with a POST; a
 * consent must only come from this origin.
 */
function fromOwnOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  if (process.env.APP_URL) {
    try {
      return originHost === new URL(process.env.APP_URL).host;
    } catch {
      return false;
    }
  }
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim() ?? req.headers.get("host");
  return !!host && originHost === host;
}

/** POST /api/oauth/authorize: approves or denies the request; answers where to send the browser. */
export async function POST(req: Request) {
  if (!fromOwnOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const accessToken = await getAccessTokenFromCookie();
  if (!accessToken) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "invalid json body" }, { status: 400 });

  try {
    const res = await decideOAuthAuthorizationBackend(body, accessToken);
    if (!res.ok) return forwardBackendError(res, "Could not complete the authorization");
    // redirect_to carries a one-time authorization code: make sure no cache keeps it.
    return NextResponse.json(await res.json(), { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
