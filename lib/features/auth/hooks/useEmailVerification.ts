// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useState } from "react";

const RESEND_COOLDOWN_SECONDS = 60;

/** Sends a new verification link, at most once a minute (the API also enforces it). */
export function useResendVerification(email: string) {
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resend = useCallback(async () => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(res.status === 429 ? "Too many attempts. Try again in a minute." : data?.error || "Could not send the email");
        return;
      }
      setSentAt(Date.now());
    } catch {
      setError("Network error");
    } finally {
      setSending(false);
    }
  }, [email]);

  return { resend, sending, sentAt, error, cooldownSeconds: RESEND_COOLDOWN_SECONDS };
}

/** Consumes a verification link; on success the session cookies are set. */
export async function verifyEmailToken(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data?.error || "Invalid or expired verification link" };
  } catch {
    return { ok: false, error: "Network error" };
  }
}
