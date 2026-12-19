// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { resendVerificationBackend } from "@/lib/features/auth/fech/api";
import { backendUnavailable } from "@/lib/features/auth/fech/session";
import { forwardedForHeaders } from "@/lib/client-ip";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = typeof body?.email === "string" ? body.email : "";

  let res: Response;
  try {
    res = await resendVerificationBackend(email, forwardedForHeaders(req));
  } catch (err) {
    return backendUnavailable(err);
  }
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(res.ok ? { sent: true } : { error: data.error ?? "Could not send the email" }, {
    status: res.status,
  });
}
