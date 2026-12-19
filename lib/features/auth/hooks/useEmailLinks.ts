// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useState } from "react";

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Asks the server to email a link (verification or password reset) to `email`, at most once a minute
 * (the API also enforces it).
 */
export function useSendEmailLink(endpoint: string, email: string) {
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Resolves to true when the server accepted the request. */
  const resend = useCallback(async (): Promise<boolean> => {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(res.status === 429 ? "Too many attempts. Try again in a minute." : data?.error || "Could not send the email");
        return false;
      }
      setSentAt(Date.now());
      return true;
    } catch {
      setError("Network error");
      return false;
    } finally {
      setSending(false);
    }
  }, [endpoint, email]);

  return { resend, sending, sentAt, error, cooldownSeconds: RESEND_COOLDOWN_SECONDS };
}

export type EmailLinkSender = ReturnType<typeof useSendEmailLink>;

/** Sends a new verification link. */
export function useResendVerification(email: string) {
  return useSendEmailLink("/api/auth/resend-verification", email);
}

/** Sends a password reset link. */
export function useForgotPassword(email: string) {
  return useSendEmailLink("/api/auth/forgot-password", email);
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

/** Sets a new password with a reset link; on success the session cookies are set. */
export async function resetPassword(token: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    if (res.ok) return { ok: true };
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data?.error || "Could not reset the password" };
  } catch {
    return { ok: false, error: "Network error" };
  }
}
