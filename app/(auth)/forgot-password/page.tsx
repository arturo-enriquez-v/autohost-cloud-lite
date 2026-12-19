// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import type React from "react"
import { useState } from "react"
import Link from "next/link"
import { Mail } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AutohostLogo } from "@/components/ui/AutohostLogo"
import { SendLinkButton } from "@/components/features/auth/EmailLinks"
import { useForgotPassword } from "@/lib/features/auth/hooks/useEmailLinks"

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [sentTo, setSentTo] = useState<string | null>(null)
  const link = useForgotPassword(email)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await link.resend()) setSentTo(email)
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <AutohostLogo className="h-16 w-16" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">AutoHost Cloud</h1>
          <p className="mt-2 text-sm text-muted-foreground">Reset your password</p>
        </div>

        <div className="rounded-lg border border-border bg-card p-8 shadow-lg">
          {sentTo ? (
            <div className="space-y-5 text-center">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-foreground">Check your inbox</h2>
                <p className="text-sm text-muted-foreground">
                  If <span className="font-medium text-foreground">{sentTo}</span> has an account, we sent it a link
                  to set a new password. The link expires in 1 hour.
                </p>
              </div>
              <SendLinkButton link={link} label="Send again" />
              <p className="text-xs text-muted-foreground">Can&apos;t find it? Check your spam folder.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <p className="text-sm text-muted-foreground">
                Enter the email of your account and we will send you a link to set a new password.
              </p>
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium text-foreground">
                  Email
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10 bg-background border-border text-foreground placeholder:text-muted-foreground"
                    required
                  />
                </div>
              </div>
              {link.error && <p className="text-sm text-destructive">{link.error}</p>}
              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={link.sending}
              >
                {link.sending ? "Sending..." : "Send reset link"}
              </Button>
            </form>
          )}
          <div className="mt-6 text-center text-sm text-muted-foreground">
            Remembered it?{" "}
            <Link href="/login" className="text-primary hover:text-primary/80 transition-colors font-medium">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
