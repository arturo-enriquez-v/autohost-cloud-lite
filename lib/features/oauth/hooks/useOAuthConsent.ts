// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useCallback, useEffect, useState } from "react"
import { OAuthService } from "../services/oauth.service"
import type { OAuthAnswer, OAuthAuthorizationRequest, OAuthAuthorizeParams } from "../interfaces/oauth"

type Result<T> = { success: true; data: T } | { success: false; error: string }

function messageOf(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback
}

/** Loads an OAuth authorization request (null params: the page has none) and submits the user's answer. */
export function useOAuthConsent(params: OAuthAuthorizeParams | null) {
  const [request, setRequest] = useState<OAuthAuthorizationRequest | null>(null)
  const [isLoading, setIsLoading] = useState(params !== null)
  const [error, setError] = useState<string | null>(null)
  const key = params ? JSON.stringify(params) : ""

  useEffect(() => {
    // The request comes from the page's URL, so it is loaded once; isLoading starts true for it.
    if (!params) return
    let cancelled = false
    OAuthService.describe(params)
      .then((r) => !cancelled && setRequest(r))
      .catch((err) => !cancelled && setError(messageOf(err, "Invalid authorization request")))
      .finally(() => !cancelled && setIsLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key stands for params
  }, [key])

  const decide = useCallback(async (answer: OAuthAnswer): Promise<Result<string>> => {
    if (!params) return { success: false, error: "Missing authorization request" }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the requested scope is not part of the answer
    const { scope: _requested, ...request } = params
    try {
      const res = await OAuthService.decide({ ...request, ...answer })
      return { success: true, data: res.redirect_to }
    } catch (err) {
      return { success: false, error: messageOf(err, "Could not complete the authorization") }
    }
  }, [params])

  return { request, isLoading, error, decide }
}
