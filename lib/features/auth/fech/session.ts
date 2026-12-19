// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  ACCESS_COOKIE_OPTIONS,
  REFRESH_COOKIE,
  REFRESH_COOKIE_OPTIONS,
} from "@/lib/cookies";

/** A token pair from the Go API, turned into session cookies: the tokens never reach the browser's JS. */
export function sessionResponse(data: { access_token?: string; refresh_token?: string }) {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(ACCESS_COOKIE, data.access_token ?? "", ACCESS_COOKIE_OPTIONS);
  response.cookies.set(REFRESH_COOKIE, data.refresh_token ?? "", REFRESH_COOKIE_OPTIONS);
  return response;
}

export function backendUnavailable(err: unknown) {
  console.error("[AUTH] Error connecting to backend API:", err);
  return NextResponse.json(
    { error: "Could not connect to the backend server. Make sure the backend is running." },
    { status: 503 }
  );
}
