// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { verifyEmailBackend } from "@/lib/features/auth/fech/api";
import { backendUnavailable, sessionResponse } from "@/lib/features/auth/fech/session";
import { forwardedForHeaders } from "@/lib/client-ip";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const token = typeof body?.token === "string" ? body.token : "";

  let res: Response;
  try {
    res = await verifyEmailBackend(token, forwardedForHeaders(req));
  } catch (err) {
    return backendUnavailable(err);
  }
  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.access_token) {
    return NextResponse.json(
      { error: data.error ?? "Invalid or expired verification link" },
      { status: res.ok ? 502 : res.status }
    );
  }
  return sessionResponse(data);
}
