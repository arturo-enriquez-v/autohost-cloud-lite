// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { ConnectorAuth, ConnectorAuthType } from "@/lib/features/connectors/interfaces/connector"

export type SecretMode = "keep" | "replace" | "clear"

/** Auth type and its settings (header or query name for API keys, user for basic). */
export function AuthFields({ auth, onChange }: { auth: ConnectorAuth; onChange: (auth: ConnectorAuth) => void }) {
  return (
    <>
      <div className="space-y-1">
        <Label>Authentication</Label>
        <Select value={auth.type} onValueChange={(v) => onChange({ type: v as ConnectorAuthType, in: "header" })}>
          <SelectTrigger className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">None</SelectItem>
            <SelectItem value="bearer">Bearer token</SelectItem>
            <SelectItem value="api_key">API key</SelectItem>
            <SelectItem value="basic">Basic (user and password)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {auth.type === "api_key" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="auth-key-name">{auth.in === "query" ? "Query parameter" : "Header name"}</Label>
            <Input
              id="auth-key-name"
              className="font-mono text-xs"
              value={auth.name ?? ""}
              placeholder={auth.in === "query" ? "api_key" : "X-API-Key"}
              onChange={(e) => onChange({ ...auth, name: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label>Send in</Label>
            <Select value={auth.in ?? "header"} onValueChange={(v) => onChange({ ...auth, in: v as "header" | "query" })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="header">Header</SelectItem>
                <SelectItem value="query">Query string</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {auth.type === "basic" && (
        <div className="space-y-1">
          <Label htmlFor="auth-user">Username</Label>
          <Input id="auth-user" value={auth.username ?? ""} onChange={(e) => onChange({ ...auth, username: e.target.value })} />
        </div>
      )}
    </>
  )
}

interface SecretFieldProps {
  auth: ConnectorAuth
  /** Credentials are already stored: offer to keep, replace or remove them. */
  hasStored: boolean
  mode: SecretMode
  onModeChange: (m: SecretMode) => void
  value: string
  onValueChange: (v: string) => void
  /** The destination host changed: stored credentials must be entered again. */
  originChanged: boolean
  note: string
}

/** The token, key or password; write-only, the API never returns it. */
export function SecretField({ auth, hasStored, mode, onModeChange, value, onValueChange, originChanged, note }: SecretFieldProps) {
  return (
    <div className="space-y-2 rounded-lg border p-4">
      <Label htmlFor="auth-secret">{auth.type === "basic" ? "Password" : auth.type === "api_key" ? "API key" : "Token"}</Label>
      {hasStored && (
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["keep", "Keep the stored one"],
              ["replace", "Replace"],
              ["clear", "Remove"],
            ] as const
          ).map(([m, label]) => (
            <Button key={m} type="button" size="sm" variant={mode === m ? "default" : "outline"} onClick={() => onModeChange(m)}>
              {label}
            </Button>
          ))}
        </div>
      )}
      {mode === "replace" && (
        <Input
          id="auth-secret"
          type="password"
          autoComplete="new-password"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder={hasStored ? "New value" : "Paste the value"}
        />
      )}
      <p className="text-xs text-muted-foreground">{note}</p>
      {originChanged && mode === "keep" && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          The URL now points to another host: enter the credentials again to save or test it.
        </p>
      )}
    </div>
  )
}
