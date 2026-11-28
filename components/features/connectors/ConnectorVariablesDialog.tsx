// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useEffect, useState } from "react"
import { Check, Copy, KeyRound, Loader2, Lock, Pencil, Plus, Trash2, Variable } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useConnectorVariables } from "@/lib/features/connectors/hooks/useConnectorVariables"
import type { ConnectorVariable, ConnectorVariableInput } from "@/lib/features/connectors/interfaces/connector"
import type { Project } from "@/lib/types"

const textareaClass =
  "w-full min-h-16 rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] dark:bg-input/30"

interface Form {
  name: string
  description: string
  secret: boolean
  value: string
  origins: string
}

const emptyForm: Form = { name: "", description: "", secret: false, value: "", origins: "" }

function originsOf(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((o) => o.trim())
    .filter(Boolean)
}

/** The origin of a URL typed in the value ("https://api.x.com/v1" → "https://api.x.com"), to suggest it. */
function originOf(value: string): string {
  const m = /^(https?:\/\/[^/?#\s]+)/i.exec(value.trim())
  return m ? m[1].toLowerCase() : ""
}

export function CopyRef({ name }: { name: string }) {
  const [copied, setCopied] = useState(false)
  const ref = `{{vars.${name}}}`
  return (
    <button
      type="button"
      title={`Copy ${ref}`}
      onClick={() => {
        navigator.clipboard?.writeText(ref)
        setCopied(true)
        setTimeout(() => setCopied(false), 1200)
      }}
      className="inline-flex items-center gap-1 rounded px-1 font-mono text-xs hover:bg-accent"
    >
      {ref}
      {copied ? <Check className="h-3 w-3 text-success" /> : <Copy className="h-3 w-3 text-muted-foreground" />}
    </button>
  )
}

interface ConnectorVariablesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: Project[]
  /** Fixed project; otherwise the user picks one. */
  projectId?: string
}

/**
 * The variables shared by a project's connectors: tokens, base URLs, IDs. Secret ones are only sent to
 * the origins they allow and are never shown again.
 */
export function ConnectorVariablesDialog({ open, onOpenChange, projects, projectId }: ConnectorVariablesDialogProps) {
  const [selected, setSelected] = useState(projectId ?? "")
  const project = projectId ?? selected
  const { variables, isLoading, error, create, update, remove } = useConnectorVariables(open && project ? project : undefined)
  // null: list; "new": creating; a variable: editing it.
  const [editing, setEditing] = useState<ConnectorVariable | "new" | null>(null)
  const [form, setForm] = useState<Form>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<ConnectorVariable | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setEditing(null)
    setSelected(projectId ?? (projects.length === 1 ? projects[0].id : ""))
  }, [open, projectId, projects])

  const startNew = () => {
    setForm(emptyForm)
    setSaveError(null)
    setEditing("new")
  }

  const startEdit = (v: ConnectorVariable) => {
    setForm({ name: v.name, description: v.description, secret: v.secret, value: v.secret ? "" : v.value, origins: v.allowed_origins.join("\n") })
    setSaveError(null)
    setEditing(v)
  }

  const existing = editing && editing !== "new" ? editing : null
  const origins = originsOf(form.origins)
  // The API asks for the value again in these cases (so a secret cannot be redirected or revealed).
  const valueRequired =
    form.secret &&
    (!existing || !existing.secret || origins.some((o) => !existing.allowed_origins.includes(o.replace(/\/+$/, "").toLowerCase())))
  const suggestedOrigin = form.secret && origins.length === 0 ? originOf(form.value) : ""

  const save = async () => {
    if (!project) return
    const input: ConnectorVariableInput = {
      project_id: project,
      name: form.name.trim(),
      description: form.description.trim(),
      secret: form.secret,
      allowed_origins: form.secret ? origins : [],
    }
    // A secret value left empty keeps the stored one; a plain value is always sent.
    if (!form.secret || form.value !== "") input.value = form.value
    setSaving(true)
    setSaveError(null)
    try {
      if (existing) await update(existing.id, input)
      else await create(input)
      toast.success(existing ? "Variable saved" : "Variable created")
      setEditing(null)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Failed to save the variable")
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await remove(deleting.id)
      toast.success("Variable deleted")
      setDeleting(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete the variable")
    } finally {
      setDeleteBusy(false)
    }
  }

  const canSave =
    form.name.trim() !== "" &&
    (!form.secret || (origins.length > 0 && (!valueRequired || form.value !== ""))) &&
    !(existing?.secret && !form.secret && form.value === "")

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[90vh] flex-col gap-4 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Variable className="h-4 w-4 text-[#70AEFF]" />
              Connector variables
            </DialogTitle>
            <DialogDescription>
              Values shared by the project&apos;s connectors. Use them as <code>{"{{vars.NAME}}"}</code> in the URL,
              headers or body, or start the URL with one to share a base URL.
            </DialogDescription>
          </DialogHeader>

          {!projectId && (
            <Select value={selected} onValueChange={(v) => { setSelected(v); setEditing(null) }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {!project ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Choose a project to see its variables.</p>
            ) : editing ? (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="var-name">Name</Label>
                    <Input
                      id="var-name"
                      className="font-mono"
                      value={form.name}
                      maxLength={64}
                      placeholder="CF_TOKEN"
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value.replace(/[^A-Za-z0-9_]/g, "_") }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="var-desc">Description</Label>
                    <Input id="var-desc" value={form.description} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                  </div>
                </div>

                <label className="flex items-start gap-3 rounded-lg border p-3">
                  <Switch checked={form.secret} onCheckedChange={(c) => setForm((f) => ({ ...f, secret: c }))} className="mt-0.5" />
                  <span className="text-sm">
                    <span className="flex items-center gap-1.5 font-medium">
                      <Lock className="h-3.5 w-3.5" /> Secret
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      For tokens and keys: stored encrypted, never shown again, hidden in responses and only sent to
                      the origins below.
                    </span>
                  </span>
                </label>

                <div className="space-y-1">
                  <Label htmlFor="var-value">Value</Label>
                  <Input
                    id="var-value"
                    className="font-mono text-xs"
                    type={form.secret ? "password" : "text"}
                    autoComplete="new-password"
                    value={form.value}
                    maxLength={4096}
                    placeholder={
                      existing?.secret && form.secret && !valueRequired ? "Leave empty to keep the stored value" : form.secret ? "Paste the value" : "https://api.example.com"
                    }
                    onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
                  />
                  {existing && valueRequired && form.value === "" && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      {existing.secret
                        ? "A new origin was added: enter the value again, so a stored secret cannot be sent elsewhere."
                        : "Enter the value to make it secret."}
                    </p>
                  )}
                  {existing?.secret && !form.secret && form.value === "" && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">Enter the value to make it plain: the secret one is not shown.</p>
                  )}
                </div>

                {form.secret && (
                  <div className="space-y-1">
                    <Label htmlFor="var-origins">Allowed origins</Label>
                    <textarea
                      id="var-origins"
                      className={textareaClass}
                      value={form.origins}
                      placeholder={"https://api.cloudflare.com\nhttps://api.github.com"}
                      onChange={(e) => setForm((f) => ({ ...f, origins: e.target.value }))}
                    />
                    <p className="text-xs text-muted-foreground">
                      One per line, scheme and host only. A connector pointing anywhere else cannot use it.
                    </p>
                    {suggestedOrigin && (
                      <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => setForm((f) => ({ ...f, origins: suggestedOrigin }))}>
                        Use {suggestedOrigin}
                      </Button>
                    )}
                  </div>
                )}

                {saveError && <p className="text-sm text-destructive">{saveError}</p>}
                <div className="flex justify-end gap-2">
                  <Button variant="outline" disabled={saving} onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                  <Button disabled={saving || !canSave} onClick={save}>
                    {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {existing ? "Save" : "Create"}
                  </Button>
                </div>
              </div>
            ) : isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : error ? (
              <p className="py-4 text-sm text-destructive">{error}</p>
            ) : variables.length === 0 ? (
              <div className="rounded-lg border border-dashed py-8 text-center">
                <KeyRound className="mx-auto mb-2 h-6 w-6 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No variables yet. Add a token or a base URL to reuse it.</p>
              </div>
            ) : (
              <ul className="divide-y rounded-lg border">
                {variables.map((v) => (
                  <li key={v.id} className="flex items-start gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <CopyRef name={v.name} />
                        {v.secret && (
                          <Badge variant="outline" className="gap-1 text-[10px]">
                            <Lock className="h-2.5 w-2.5" /> secret
                          </Badge>
                        )}
                      </div>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {v.secret ? `••••••  →  ${v.allowed_origins.join(", ")}` : v.value || "(empty)"}
                      </p>
                      {v.description && <p className="text-xs text-muted-foreground">{v.description}</p>}
                    </div>
                    <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit" onClick={() => startEdit(v)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" title="Delete" onClick={() => setDeleting(v)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {project && !editing && !error && (
            <div className="flex justify-end">
              <Button size="sm" onClick={startNew}>
                <Plus className="mr-2 h-4 w-4" />
                New variable
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="Connectors that use it must be changed first; the API refuses to delete a variable in use."
        confirmLabel="Delete"
        destructive
        loading={deleteBusy}
        onConfirm={confirmDelete}
      />
    </>
  )
}
