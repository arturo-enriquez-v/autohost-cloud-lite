// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { registerBackend } from "@/lib/features/auth/fech/api";
import { backendUnavailable, sessionResponse } from "@/lib/features/auth/fech/session";
import { forwardedForHeaders } from "@/lib/client-ip";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  let res: Response;
  try {
    res = await registerBackend(body, forwardedForHeaders(req));
  } catch (err) {
    return backendUnavailable(err);
  }
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    return NextResponse.json({ error: data.error ?? "Registration failed" }, { status: res.status });
  }
  // The server asks for email verification first: no session yet.
  if (data.verification_required) {
    return NextResponse.json({ verification_required: true }, { status: 202 });
  }
  if (!data.access_token) {
    return NextResponse.json({ error: "Registration failed" }, { status: 502 });
  }
  return sessionResponse(data);
}
