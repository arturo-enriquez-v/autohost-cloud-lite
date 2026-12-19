// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";

/** Forwards the API's answer; an error body that is not JSON keeps its text as the message. */
export async function forwardResponse(res: Response, fallback: string) {
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = res.ok ? {} : { error: text.trim() || fallback };
  }
  return NextResponse.json(data, { status: res.status });
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
