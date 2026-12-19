// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useState } from "react"
import { AlertCircle, Loader2, Plug, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AutohostLogo } from "@/components/ui/AutohostLogo"
import { ApiTokenScopePicker } from "@/components/features/settings/ApiTokenScopePicker"
import { useOAuthConsent } from "@/lib/features/oauth/hooks/useOAuthConsent"
import type { ApiTokenScope } from "@/lib/features/api-tokens/interfaces/api-token"
import type { OAuthAuthorizeParams } from "@/lib/features/oauth/interfaces/oauth"

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl space-y-6 rounded-xl border border-border bg-card p-8">{children}</div>
    </div>
  )
}

function ErrorState({ message }: { message: string }) {
  return (
    <Shell>
      <div className="space-y-2 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="text-lg font-semibold text-foreground">This authorization request is not valid</h1>
        <p className="text-sm text-muted-foreground">{message}</p>
        <p className="text-xs text-muted-foreground">Start the connection again from the app that sent you here.</p>
      </div>
    </Shell>
  )
}

/**
 * Consent screen of the OAuth flow MCP clients (claude.ai...) use to connect to the AutoHost API. The user
 * picks the access the app gets, as for a personal API token, and is sent back to the app.
 */
export function OAuthConsentCard({ params }: { params: OAuthAuthorizeParams | null }) {
  const { request, isLoading, error, decide } = useOAuthConsent(params)
  const [scope, setScope] = useState<ApiTokenScope>("read")
  const [permissions, setPermissions] = useState<string[]>([])
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [redirecting, setRedirecting] = useState(false)

  if (!params) return <ErrorState message="The link is missing its parameters." />
  if (isLoading) {
    return (
      <Shell>
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </Shell>
    )
  }
  if (error || !request) return <ErrorState message={error ?? "Unknown request"} />

  const customInvalid = scope === "custom" && permissions.length === 0

  const answer = async (approve: boolean) => {
    setSubmitting(approve ? "approve" : "deny")
    setSubmitError(null)
    const res = await decide(approve ? { approve, scope, ...(scope === "custom" ? { permissions } : {}) } : { approve })
    if (!res.success) {
      setSubmitting(null)
      setSubmitError(res.error)
      return
    }
    setRedirecting(true)
    window.location.assign(res.data)
  }

  if (redirecting) {
    return (
      <Shell>
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-primary">
          <ShieldCheck className="h-4 w-4" />
          <span>Returning to {request.redirect_host}…</span>
        </div>
      </Shell>
    )
  }

  const busy = submitting !== null

  return (
    <Shell>
      <div className="flex items-center justify-center gap-3">
        <AutohostLogo />
        <Plug className="h-5 w-5 text-muted-foreground" />
      </div>

      <div className="space-y-2 text-center">
        <h1 className="text-xl font-semibold text-foreground">
          Connect <span className="text-primary">{request.client_name}</span> to AutoHost
        </h1>
        <p className="text-sm text-muted-foreground">
          This app wants to use the AutoHost API as you, with the access you choose below. After you answer you will
          go back to <span className="font-mono text-foreground">{request.redirect_host}</span>.
        </p>
        <p className="text-xs text-muted-foreground">
          The app named itself; only continue if you started this connection and recognize that address.
        </p>
      </div>

      {submitError && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <ApiTokenScopePicker
        scope={scope}
        onScopeChange={setScope}
        permissions={permissions}
        onPermissionsChange={setPermissions}
        disabled={busy}
        subject="app"
      />

      <p className="text-xs text-muted-foreground">
        You can disconnect it at any time from Settings → API Tokens. It never gets more access than you have.
      </p>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={() => answer(false)} disabled={busy}>
          {submitting === "deny" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Deny
        </Button>
        <Button onClick={() => answer(true)} disabled={busy || customInvalid}>
          {submitting === "approve" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Allow access
        </Button>
      </div>
    </Shell>
  )
}
