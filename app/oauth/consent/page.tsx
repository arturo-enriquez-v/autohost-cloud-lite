// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { Suspense, useMemo } from "react"
import { useSearchParams } from "next/navigation"
import { OAuthConsentCard } from "@/components/features/oauth/OAuthConsentCard"
import { OAUTH_PARAM_NAMES, type OAuthAuthorizeParams } from "@/lib/features/oauth/interfaces/oauth"

/**
 * /oauth/consent: the API's /oauth/authorize sends the browser here with the client's request. The proxy
 * makes sure there is a session first (login keeps the query in `next`).
 */
function Consent() {
  const searchParams = useSearchParams()
  const params = useMemo<OAuthAuthorizeParams | null>(() => {
    const out: Record<string, string> = {}
    for (const name of OAUTH_PARAM_NAMES) {
      const value = searchParams.get(name)
      if (value) out[name] = value
    }
    if (!out.client_id || !out.redirect_uri) return null
    return out as unknown as OAuthAuthorizeParams
  }, [searchParams])

  return <OAuthConsentCard params={params} />
}

export default function OAuthConsentPage() {
  return (
    <Suspense>
      <Consent />
    </Suspense>
  )
}
