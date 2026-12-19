// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";

/**
 * Forwards an API response as JSON with its status. Some API errors are plain text: they become
 * `{ "error": "<text>" }` so the client can show them.
 */
export async function backendJSONResponse(res: Response): Promise<NextResponse> {
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = res.ok ? {} : { error: text.trim() || res.statusText };
  }
  return NextResponse.json(data, { status: res.status });
}

/** The message of an API error response: `error` of its JSON body, or the body as text. */
export async function backendErrorText(res: Response, fallback = ""): Promise<string> {
  const text = (await res.text().catch(() => "")).trim();
  try {
    const data = JSON.parse(text);
    if (typeof data?.error === "string" && data.error) return data.error;
  } catch {
    // Plain-text body.
  }
  return text || fallback;
}
