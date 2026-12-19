import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

/**
 * Returns the public-facing origin (scheme + host) using the headers that
 * Caddy (or any compliant reverse proxy) adds automatically:
 *   X-Forwarded-Proto  — original scheme seen by the browser (https)
 *   X-Forwarded-Host   — original domain seen by the browser (yourdomain.com)
 *
 * Without this, NextResponse.redirect() would produce URLs like
 * http://0.0.0.0:3000/ instead of https://yourdomain.com/.
 */
function publicOrigin(req: NextRequest): string {
  // APP_URL is the authoritative source — prevents Host Header Injection.
  // Only fall back to forwarded headers in dev (when APP_URL is not set).
  if (process.env.APP_URL) return process.env.APP_URL
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim()
    ?? req.nextUrl.protocol.replace(":", "")
  const host = req.headers.get("x-forwarded-host")
    ?? req.headers.get("host")
    ?? req.nextUrl.host
  return `${proto}://${host}`
}

export function proxy(req: NextRequest) {
  const origin = publicOrigin(req)
  const path = req.nextUrl.pathname
  if (
    process.env.NEXT_PUBLIC_EDITION === "community" &&
    (path.startsWith("/billing/plans") || path.startsWith("/billing/invoices"))
  ) {
    return NextResponse.redirect(new URL("/billing", origin))
  }
  const access  = req.cookies.get("access_token")?.value
  const refresh = req.cookies.get("refresh_token")?.value
  const isSharePortal = req.nextUrl.pathname.startsWith("/share/")
  // Open from an email link, signed in or not: they sign in as the account the link belongs to.
  const isEmailLink = req.nextUrl.pathname === "/verify-email" || req.nextUrl.pathname === "/reset-password"
  if (isSharePortal || isEmailLink) {
    return NextResponse.next()
  }
  const isPublic = req.nextUrl.pathname.startsWith("/login")
                || req.nextUrl.pathname.startsWith("/register")
                || req.nextUrl.pathname === "/forgot-password"

  if (!access && !isPublic) {
    if (refresh) {
      // access_token expirado pero hay refresh_token — renovar silenciosamente
      const url = new URL("/api/auth/silent-refresh", origin)
      url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search)
      return NextResponse.redirect(url)
    }
    // Sin ningún token — al login
    const url = new URL("/login", origin)
    // Keep the query: pages such as /oauth/consent carry their request in it.
    url.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search)
    return NextResponse.redirect(url)
  }

  if (access && isPublic) {
    return NextResponse.redirect(new URL("/", origin))
  }

  return NextResponse.next()
}

export const config = {
  // Excluir _next, api y archivos estáticos (imágenes, fuentes, scripts, etc.)
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|ttf|otf)$).*)",
  ],
}
