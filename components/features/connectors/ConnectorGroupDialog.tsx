// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useEffect, useState } from "react"
import { FolderPlus, Loader2, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type {
  ConnectorGroup,
  ConnectorGroupDefinition,
  ConnectorGroupInput,
} from "@/lib/features/connectors/interfaces/connector"
import { AuthFields, type SecretMode, SecretField } from "./AuthFields"

function emptyGroup(): ConnectorGroupDefinition {
  return { name: "", description: "", base_url: "", headers: [], auth: { type: "none" } }
}

function fromGroup(g: ConnectorGroup): ConnectorGroupDefinition {
  return {
    name: g.name,
    description: g.description ?? "",
    base_url: g.base_url ?? "",
    headers: (g.headers ?? []).map((h) => ({ ...h })),
    auth: { ...g.auth },
  }
}

function urlOrigin(url: string): string {
  const m = /^([a-z]+):\/\/([^/?#]*)/i.exec(url.trim())
  return m ? `${m[1]}://${m[2]}`.toLowerCase() : ""
}

interface ConnectorGroupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Group being edited; null to create one. */
  group: ConnectorGroup | null
  /** Methods in the group: with any, the base URL cannot be added or removed. */
  methodCount: number
  onSave: (input: ConnectorGroupInput, id?: string) => Promise<unknown>
}

/**
 * A group is one external API ("WhatsApp"): its base URL, the headers and the credentials its methods
 * share. Methods then only give the path.
 */
export function ConnectorGroupDialog({ open, onOpenChange, group, methodCount, onSave }: ConnectorGroupDialogProps) {
  const editing = !!group
  const [def, setDef] = useState<ConnectorGroupDefinition>(emptyGroup)
  const [secretMode, setSecretMode] = useState<SecretMode>("replace")
  const [secret, setSecret] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDef(group ? fromGroup(group) : emptyGroup())
    setSecretMode(group?.has_secret ? "keep" : "replace")
    setSecret("")
    setSaveError(null)
  }, [open, group])

  const patch = (p: Partial<ConnectorGroupDefinition>) => setDef((d) => ({ ...d, ...p }))
  const hasBase = def.base_url.trim() !== ""
  // The API refuses these with 409: the methods' URLs are relative to the base, or full without it.
  const baseLocked = editing && methodCount > 0
  const originChanged = editing && group!.has_secret && urlOrigin(def.base_url) !== urlOrigin(group!.base_url)

  const handleSave = async () => {
    const input: ConnectorGroupInput = {
      ...def,
      name: def.name.trim(),
      base_url: def.base_url.trim(),
      headers: def.headers.filter((h) => h.name.trim() !== ""),
      auth: hasBase ? def.auth : { type: "none" },
    }
    if (input.auth.type !== "none") {
      if (secretMode === "replace" && secret) input.secret = secret
      if (secretMode === "clear") input.secret = ""
    }
    setSaving(true)
    setSaveError(null)
    try {
      await onSave(input, group?.id)
      onOpenChange(false)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Failed to save the group")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-[#70AEFF]" />
            {editing ? `Edit ${group!.name}` : "New group"}
          </DialogTitle>
          <DialogDescription>
            One external API and its methods. Set the base URL and credentials here once; each method only
            gives its path, like <code>/chats</code>.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="group-name">Name</Label>
              <Input id="group-name" value={def.name} maxLength={100} placeholder="WhatsApp" onChange={(e) => patch({ name: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="group-desc">Description</Label>
              <Input id="group-desc" value={def.description} maxLength={500} onChange={(e) => patch({ description: e.target.value })} />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="group-base">Base URL</Label>
            <Input
              id="group-base"
              className="font-mono text-xs"
              value={def.base_url}
              disabled={baseLocked && !hasBase}
              placeholder="https://wa.example.com/api"
              onChange={(e) => patch({ base_url: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              {baseLocked
                ? hasBase
                  ? "The group has methods: you can change the base URL, but not remove it."
                  : "The group has methods with full URLs: a base URL can only be set on an empty group."
                : "Optional. Without it, the methods keep full URLs and the group cannot hold credentials."}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Common headers</Label>
              <Button type="button" size="sm" variant="ghost" onClick={() => patch({ headers: [...def.headers, { name: "", value: "" }] })}>
                <Plus className="mr-1 h-3.5 w-3.5" /> Add header
              </Button>
            </div>
            {def.headers.map((h, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  className="w-48 font-mono text-xs"
                  placeholder="Accept"
                  value={h.name}
                  onChange={(e) => patch({ headers: def.headers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                />
                <Input
                  className="font-mono text-xs"
                  placeholder="application/json or {{vars.NAME}}"
                  value={h.value}
                  onChange={(e) => patch({ headers: def.headers.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}
                />
                <Button type="button" size="icon" variant="ghost" onClick={() => patch({ headers: def.headers.filter((_, j) => j !== i) })}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Sent by every method; a method header with the same name wins. Only <code>{"{{vars.NAME}}"}</code> can be used here.
            </p>
          </div>

          {hasBase ? (
            <div className="space-y-3">
              <AuthFields auth={def.auth} onChange={(auth) => patch({ auth })} />
              {def.auth.type !== "none" && (
                <SecretField
                  auth={def.auth}
                  hasStored={editing && group!.has_secret}
                  mode={secretMode}
                  onModeChange={setSecretMode}
                  value={secret}
                  onValueChange={setSecret}
                  originChanged={originChanged}
                  note="Stored encrypted and only sent to the base URL. Every method of the group uses it."
                />
              )}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
              Set a base URL to store the API&apos;s credentials in the group.
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          {saveError && <p className="mr-auto text-sm text-destructive">{saveError}</p>}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || def.name.trim() === ""}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? "Save" : "Create"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
