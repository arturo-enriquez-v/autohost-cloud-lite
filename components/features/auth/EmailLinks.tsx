// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { type EmailLinkSender, useResendVerification } from "@/lib/features/auth/hooks/useEmailLinks"

/** Button that asks for an emailed link, disabled for a minute after each send. */
export function SendLinkButton({ link, label }: { link: EmailLinkSender; label: string }) {
  const { resend, sending, sentAt, error, cooldownSeconds } = link
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (sentAt === null) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [sentAt])

  const wait =
    sentAt === null ? 0 : Math.min(cooldownSeconds, Math.max(0, cooldownSeconds - Math.floor((now - sentAt) / 1000)))

  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" className="w-full" onClick={resend} disabled={sending || wait > 0}>
        {sending ? "Sending..." : wait > 0 ? `Email sent. Resend in ${wait}s` : label}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** Sends a new verification link to `email`. */
export function ResendVerification({ email, label = "Resend email" }: { email: string; label?: string }) {
  const link = useResendVerification(email)
  return <SendLinkButton link={link} label={label} />
}

/** Shown after signing up when the server asks for email verification. */
export function CheckYourInbox({ email }: { email: string }) {
  return (
    <div className="space-y-5 text-center">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold text-foreground">Check your inbox</h2>
        <p className="text-sm text-muted-foreground">
          We sent a link to <span className="font-medium text-foreground">{email}</span>. Open it to confirm your
          address and sign in. The link expires in 24 hours.
        </p>
      </div>
      <ResendVerification email={email} />
      <p className="text-xs text-muted-foreground">Can&apos;t find it? Check your spam folder.</p>
    </div>
  )
}
