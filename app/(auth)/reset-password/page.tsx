// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import type React from "react"
import { Suspense, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Lock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AutohostLogo } from "@/components/ui/AutohostLogo"
import { resetPassword } from "@/lib/features/auth/hooks/useEmailLinks"

const INVALID_LINK = "invalid or expired reset link"

function ResetPasswordForm() {
  const token = useSearchParams()?.get("token") ?? ""
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [linkFailed, setLinkFailed] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password !== confirm) {
      setError("Passwords do not match")
      return
    }
    if (password.length < 8 || password.length > 72) {
      setError("Password must be 8 to 72 characters")
      return
    }
    setIsLoading(true)
    const r = await resetPassword(token, password)
    if (r.ok) {
      // Hard redirect so the proxy sees the new session cookies
      window.location.replace("/")
      return
    }
    setIsLoading(false)
    if (r.error === INVALID_LINK) setLinkFailed(true)
    else setError(r.error)
  }

  if (!token || linkFailed) {
    return (
      <div className="space-y-5 text-center">
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-foreground">This link does not work</h2>
          <p className="text-sm text-muted-foreground">
            Reset links work once and expire after 1 hour. Ask for a new one.
          </p>
        </div>
        <Button asChild className="w-full">
          <Link href="/forgot-password">Get a new link</Link>
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Choose a new password. Your other sessions will be signed out.
      </p>
      <div className="space-y-2">
        <Label htmlFor="password" className="text-sm font-medium text-foreground">
          New password
        </Label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pl-10 bg-background border-border text-foreground placeholder:text-muted-foreground"
            required
          />
        </div>
        <p className="text-xs text-muted-foreground">Must be at least 8 characters</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm" className="text-sm font-medium text-foreground">
          Confirm password
        </Label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="pl-10 bg-background border-border text-foreground placeholder:text-muted-foreground"
            required
          />
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button
        type="submit"
        className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
        disabled={isLoading}
      >
        {isLoading ? "Saving..." : "Set new password"}
      </Button>
    </form>
  )
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <AutohostLogo className="h-16 w-16" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">AutoHost Cloud</h1>
          <p className="mt-2 text-sm text-muted-foreground">Set a new password</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-8 shadow-lg">
          <Suspense fallback={null}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
