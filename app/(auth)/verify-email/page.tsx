// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Mail } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AutohostLogo } from "@/components/ui/AutohostLogo"
import { ResendVerification } from "@/components/features/auth/ResendVerification"
import { verifyEmailToken } from "@/lib/features/auth/hooks/useEmailVerification"

function VerifyEmail() {
  const token = useSearchParams()?.get("token") ?? ""
  const [error, setError] = useState<string | null>(null)
  const [email, setEmail] = useState("")
  // The link works once: never send it twice (React runs effects twice in development).
  const started = useRef(false)

  useEffect(() => {
    if (!token || started.current) return
    started.current = true
    verifyEmailToken(token).then((r) => {
      // Hard redirect so the proxy sees the new session cookies
      if (r.ok) window.location.replace("/")
      else setError(r.error)
    })
  }, [token])

  const failure = token ? error : "This verification link is incomplete."
  if (!failure) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-sm text-muted-foreground">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        Confirming your email address...
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2 text-center">
        <h2 className="text-xl font-semibold text-foreground">Could not verify your email</h2>
        <p className="text-sm text-muted-foreground">
          {failure} Links work once and expire after 24 hours. Enter your email to get a new one.
        </p>
      </div>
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
          />
        </div>
      </div>
      {email.includes("@") && <ResendVerification email={email} label="Send a new link" />}
      <div className="text-center text-sm text-muted-foreground">
        Already verified?{" "}
        <Link href="/login" className="text-primary hover:text-primary/80 transition-colors font-medium">
          Sign in
        </Link>
      </div>
    </div>
  )
}

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <AutohostLogo className="h-16 w-16" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">AutoHost Cloud</h1>
        </div>
        <div className="rounded-lg border border-border bg-card p-8 shadow-lg">
          <Suspense fallback={null}>
            <VerifyEmail />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
