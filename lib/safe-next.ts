// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

/**
 * Returns raw if it is a safe place to send the user after logging in: a path on this site (with its
 * query). Absolute URLs (https://evil.com), protocol-relative ones (//evil.com, /\evil.com) and auth
 * routes (loops) fall back to "/", so `next` cannot be used as an open redirect.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/"
  if (raw.startsWith("/api/auth")) return "/"
  return raw
}

/** Cookie that carries `next` through the Google sign-in round trip. */
export const LOGIN_NEXT_COOKIE = "_login_next"
