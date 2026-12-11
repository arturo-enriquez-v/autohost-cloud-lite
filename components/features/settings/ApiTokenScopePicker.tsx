// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { AlertTriangle, Eye, Loader2, ShieldCheck, SlidersHorizontal } from "lucide-react"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { PermissionMatrix } from "@/components/features/users/PermissionMatrix"
import { usePermissionsCatalog } from "@/lib/features/users/hooks/useUsers"
import type { ApiTokenScope } from "@/lib/features/api-tokens/interfaces/api-token"

const SCOPES: { id: ApiTokenScope; label: string; description: string; icon: typeof Eye }[] = [
  {
    id: "read",
    label: "Read only",
    description: "View nodes, metrics, containers, logs and files. Cannot change anything.",
    icon: Eye,
  },
  {
    id: "custom",
    label: "Custom",
    description: "Pick node permissions. Can only make changes on nodes, never on your account or the platform.",
    icon: SlidersHorizontal,
  },
  {
    id: "write",
    label: "Full access",
    description: "Everything you can do, including running commands on nodes and deleting resources.",
    icon: ShieldCheck,
  },
]

interface ApiTokenScopePickerProps {
  scope: ApiTokenScope
  onScopeChange: (scope: ApiTokenScope) => void
  permissions: string[]
  onPermissionsChange: (permissions: string[]) => void
  disabled?: boolean
  /** Who gets the access, for the texts: "token" or an app name. */
  subject?: string
}

/** The access of an API token or an OAuth app: read only, custom node permissions or full access. */
export function ApiTokenScopePicker({
  scope,
  onScopeChange,
  permissions,
  onPermissionsChange,
  disabled,
  subject = "token",
}: ApiTokenScopePickerProps) {
  const { catalog, isLoading: catalogLoading, error: catalogError } = usePermissionsCatalog()

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Access</Label>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
          {SCOPES.map((s) => {
            const Icon = s.icon
            const active = scope === s.id
            return (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={disabled}
                onClick={() => onScopeChange(s.id)}
                className={cn(
                  "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors disabled:opacity-60",
                  active ? "border-primary bg-primary/10" : "hover:bg-accent/40"
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="h-4 w-4" />
                  {s.label}
                </span>
                <span className="text-xs text-muted-foreground">{s.description}</span>
              </button>
            )
          })}
        </div>
      </div>

      {scope === "write" && (
        <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            With full access the {subject} can run commands on your nodes and delete anything you can. Prefer Read
            only or Custom for AI agents.
          </span>
        </div>
      )}

      {scope === "custom" && (
        <div className="space-y-2">
          <Label>Node permissions</Label>
          <p className="text-xs text-muted-foreground">
            The {subject} gets these permissions only on nodes where you have them too.
          </p>
          {catalogLoading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : catalogError || !catalog ? (
            <p className="text-sm text-destructive">{catalogError ?? "Could not load the permission catalog"}</p>
          ) : (
            <PermissionMatrix modules={catalog.modules} value={permissions} onChange={onPermissionsChange} disabled={disabled} />
          )}
          {permissions.length === 0 && <p className="text-xs text-muted-foreground">Select at least one permission.</p>}
        </div>
      )}
    </div>
  )
}
