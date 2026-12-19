// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useEffect, useMemo, useState } from "react"
import { KeyRound, Loader2, Plus, Send, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import { ConnectorsService } from "@/lib/features/connectors/services/connectors.service"
import { useConnectorVariables } from "@/lib/features/connectors/hooks/useConnectorVariables"
import {
  applyMapping,
  placeholdersIn,
  relativeToRoot,
  parsePath,
  extract,
} from "@/lib/features/connectors/mapping"
import type {
  Connector,
  ConnectorBodyType,
  ConnectorDefinition,
  ConnectorGroup,
  ConnectorInput,
  ConnectorMethod,
  ConnectorParam,
  ConnectorParamType,
  ConnectorResult,
  ConnectorView,
} from "@/lib/features/connectors/interfaces/connector"
import { ConnectorResultView, RawBody, ResultStatus } from "./ConnectorResultView"
import { JsonPathPicker } from "./JsonPathPicker"
import { defaultParamValues, ParamInputs, toParamValues } from "./ParamInputs"
import { CopyRef } from "./ConnectorVariablesDialog"
import { AuthFields, type SecretMode, SecretField } from "./AuthFields"

/** {{vars.NAME}} used in a text. */
function variablesIn(text: string): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/\{\{\s*vars\.([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g)) out.add(m[1])
  return [...out]
}

const METHODS: ConnectorMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]
const textareaClass =
  "w-full min-h-28 rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] dark:bg-input/30"

// Radix Select items cannot have an empty value.
const NO_GROUP = "__none__"

const AUTH_LABEL: Record<string, string> = { bearer: "Bearer token", api_key: "API key", basic: "Basic auth" }

function emptyDefinition(groupId: string): ConnectorDefinition {
  return {
    group_id: groupId,
    name: "",
    description: "",
    kind: "query",
    method: "GET",
    url: "",
    headers: [],
    body_type: "none",
    body: "",
    params: [],
    auth: { type: "none" },
    response: { root: "", fields: [], view: "table" },
    cache_ttl_seconds: 30,
    timeout_seconds: 15,
  }
}

function fromConnector(c: Connector): ConnectorDefinition {
  return {
    group_id: c.group_id ?? "",
    name: c.name,
    description: c.description ?? "",
    kind: c.kind,
    method: c.method,
    url: c.url,
    headers: (c.headers ?? []).map((h) => ({ ...h })),
    body_type: c.body_type ?? "none",
    body: c.body ?? "",
    params: (c.params ?? []).map((p) => ({ ...p })),
    auth: { ...c.auth },
    response: { root: c.response?.root ?? "", fields: (c.response?.fields ?? []).map((f) => ({ ...f })), view: c.response?.view ?? "json" },
    cache_ttl_seconds: c.cache_ttl_seconds ?? 0,
    timeout_seconds: c.timeout_seconds || 15,
  }
}

function urlOrigin(url: string): string {
  const m = /^([a-z]+):\/\/([^/?#]*)/i.exec(url.trim())
  return m ? `${m[1]}://${m[2]}`.toLowerCase() : ""
}

interface EditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Connector being edited; null to create one. */
  connector: Connector | null
  /** The user's groups, to pick where the connector goes. */
  groups: ConnectorGroup[]
  /** Group a new connector starts in ("Add method" on a group). */
  groupId?: string
  onSave: (input: ConnectorInput, id?: string) => Promise<unknown>
}

export function ConnectorEditorDialog({ open, onOpenChange, connector, groups, groupId, onSave }: EditorProps) {
  const editing = !!connector
  const [def, setDef] = useState<ConnectorDefinition>(() => emptyDefinition(groupId ?? ""))
  const [secretMode, setSecretMode] = useState<SecretMode>("replace")
  const [secret, setSecret] = useState("")
  const [tab, setTab] = useState("request")
  const [testValues, setTestValues] = useState<Record<string, string>>({})
  const [testResult, setTestResult] = useState<ConnectorResult | null>(null)
  const [testError, setTestError] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  // Reset the form every time the dialog opens.
  useEffect(() => {
    if (!open) return
    const d = connector ? fromConnector(connector) : emptyDefinition(groupId ?? "")
    setDef(d)
    setSecretMode(connector?.has_secret ? "keep" : "replace")
    setSecret("")
    setTab("request")
    setTestValues(defaultParamValues(d.params))
    setTestResult(null)
    setTestError(null)
    setSaveError(null)
  }, [open, connector, groupId])

  const patch = (p: Partial<ConnectorDefinition>) => setDef((d) => ({ ...d, ...p }))
  const patchResponse = (p: Partial<ConnectorDefinition["response"]>) =>
    setDef((d) => ({ ...d, response: { ...d.response, ...p } }))
  const patchParam = (i: number, p: Partial<ConnectorParam>) =>
    setDef((d) => ({ ...d, params: d.params.map((x, j) => (j === i ? { ...x, ...p } : x)) }))

  const group = groups.find((g) => g.id === def.group_id) ?? null
  // In a group with a base URL the method only gives the path and uses the group's credentials.
  const base = group?.base_url ?? ""
  const originChanged = editing && !base && connector!.has_secret && urlOrigin(def.url) !== urlOrigin(connector!.url)

  const pickGroup = (id: string) => {
    const g = groups.find((x) => x.id === id)
    setDef((d) => {
      let url = d.url
      // A full URL under the new group's base becomes the path (the API does the same).
      if (g?.base_url && url.startsWith(g.base_url)) url = url.slice(g.base_url.length)
      // Leaving a group with a base: the path becomes a full URL again.
      const old = groups.find((x) => x.id === d.group_id)
      if (old?.base_url && !g?.base_url && (url === "" || url.startsWith("/") || url.startsWith("?"))) url = old.base_url + url
      return { ...d, group_id: id, url, auth: g?.base_url ? { type: "none" } : d.auth }
    })
  }
  const usedPlaceholders = useMemo(
    () => placeholdersIn([def.url, def.body, ...def.headers.map((h) => h.value)].join("\n")),
    [def.url, def.body, def.headers]
  )
  const undeclared = usedPlaceholders.filter((n) => !def.params.some((p) => p.name === n))
  // The user's variables, to list them and spot unknown ones (also those in the group's headers).
  const { variables } = useConnectorVariables(open)
  const usedVariables = useMemo(
    () => variablesIn([def.url, def.body, ...def.headers.map((h) => h.value), ...(group?.headers ?? []).map((h) => h.value)].join("\n")),
    [def.url, def.body, def.headers, group]
  )
  const unknownVariables = usedVariables.filter((n) => !variables.some((v) => v.name === n))
  const baseVariable = !base && /^\{\{\s*vars\.[A-Za-z_][A-Za-z0-9_]*\s*\}\}/.test(def.url.trim())

  const buildInput = (): ConnectorInput => {
    const input: ConnectorInput = { ...def, auth: base ? { type: "none" } : def.auth }
    if (input.auth.type === "none") return input
    if (secretMode === "replace" && secret) input.secret = secret
    if (secretMode === "clear") input.secret = ""
    return input
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError(null)
    try {
      await onSave(buildInput(), connector?.id)
      onOpenChange(false)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Failed to save connector")
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setTestError(null)
    try {
      const input = buildInput()
      const res = await ConnectorsService.test({
        connector: input,
        connector_id: editing && input.secret === undefined ? connector!.id : undefined,
        params: toParamValues(def.params, testValues),
      })
      setTestResult(res)
    } catch (e) {
      setTestResult(null)
      setTestError(e instanceof Error ? e.message : "Test failed")
    } finally {
      setTesting(false)
    }
  }

  // Live preview of the mapping over the last test response.
  const rootInfo = useMemo(() => {
    if (!testResult || testResult.body === undefined || typeof testResult.body === "string") return null
    try {
      const root = def.response.root ? extract(testResult.body, parsePath(def.response.root)) : testResult.body
      return { isList: Array.isArray(root) }
    } catch {
      return null
    }
  }, [testResult, def.response.root])

  const preview = useMemo(() => {
    if (!testResult || testResult.body === undefined || typeof testResult.body === "string") return null
    try {
      const mapped = applyMapping(testResult.body, def.response)
      return { result: { ...testResult, mapped: mapped ?? undefined, mapping_error: undefined }, error: null }
    } catch (e) {
      return { result: null, error: e instanceof Error ? e.message : "Invalid path" }
    }
  }, [testResult, def.response])

  const addField = (absPath: string, key: string) => {
    const rel = relativeToRoot(def.response.root ?? "", absPath, rootInfo?.isList ?? false)
    if (!rel) return
    const fields = def.response.fields ?? []
    if (fields.some((f) => f.path === rel)) return
    const label = key.startsWith("[") ? rel : key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())
    patchResponse({ fields: [...fields, { label, path: rel }], view: def.response.view === "json" ? "table" : def.response.view })
  }

  const canSave = def.name.trim() !== "" && (def.url.trim() !== "" || base !== "")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-3">
          <DialogTitle>
            {editing ? `Edit ${connector!.name}` : group ? `New method in ${group.name}` : "New connector"}
          </DialogTitle>
          <DialogDescription>
            A saved request to an external API, only visible to you. The credentials stay on the server.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
          <TabsList className="mx-6 self-start">
            <TabsTrigger value="request">Request</TabsTrigger>
            <TabsTrigger value="auth">Auth</TabsTrigger>
            <TabsTrigger value="params">
              Params{def.params.length > 0 && ` (${def.params.length})`}
              {undeclared.length > 0 && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-amber-500" />}
            </TabsTrigger>
            <TabsTrigger value="response">Test &amp; response</TabsTrigger>
          </TabsList>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {/* ── Request ─────────────────────────────────────────────── */}
            <TabsContent value="request" className="mt-0 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="conn-name">Name</Label>
                  <Input id="conn-name" value={def.name} maxLength={100} onChange={(e) => patch({ name: e.target.value })} placeholder="Open issues" />
                </div>
                <div className="space-y-1">
                  <Label>Group</Label>
                  <Select value={def.group_id || NO_GROUP} onValueChange={(v) => pickGroup(v === NO_GROUP ? "" : v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_GROUP}>No group</SelectItem>
                      {groups.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="conn-desc">Description</Label>
                <Input id="conn-desc" value={def.description} maxLength={500} onChange={(e) => patch({ description: e.target.value })} />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {(["query", "action"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => patch({ kind: k, method: k === "action" && def.method === "GET" ? "POST" : def.method })}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-colors",
                      def.kind === k ? "border-[#70AEFF] bg-[#70AEFF]/10" : "hover:bg-accent"
                    )}
                  >
                    <p className="text-sm font-medium">{k === "query" ? "Query" : "Action"}</p>
                    <p className="text-xs text-muted-foreground">
                      {k === "query"
                        ? "Reads data and shows it as a widget; results can be cached."
                        : "Triggers a change (send, restart, delete). Every run is recorded."}
                    </p>
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <Label htmlFor="conn-url">URL</Label>
                <div className="flex gap-2">
                  <Select value={def.method} onValueChange={(v) => patch({ method: v as ConnectorMethod })}>
                    <SelectTrigger className="w-28 font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {METHODS.map((m) => (
                        <SelectItem key={m} value={m} className="font-mono">
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex min-w-0 flex-1 items-center rounded-md border border-input focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30">
                    {base && (
                      <span className="max-w-[45%] shrink-0 truncate border-r px-2 font-mono text-xs text-muted-foreground" title={base}>
                        {base}
                      </span>
                    )}
                    <input
                      id="conn-url"
                      className="h-9 min-w-0 flex-1 bg-transparent px-3 font-mono text-xs outline-none"
                      value={def.url}
                      onChange={(e) => patch({ url: e.target.value })}
                      placeholder={base ? "/chats?limit={{limit}}" : "https://api.example.com/v1/items/{{id}}?limit={{limit}}"}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {base ? (
                    <>
                      The path after the group&apos;s base URL, starting with <code>/</code> or <code>?</code>. Use{" "}
                      <code>{"{{param}}"}</code> or <code>{"{{vars.NAME}}"}</code> in it.
                    </>
                  ) : (
                    <>
                      Use <code>{"{{param}}"}</code> or <code>{"{{vars.NAME}}"}</code> in the path or query; the host is
                      fixed, unless the URL starts with a variable holding a base URL. Private addresses are blocked
                      unless the server allows them.
                    </>
                  )}
                </p>
                {variables.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                    <span>Variables:</span>
                    {variables.map((v) => (
                      <span key={v.id} title={v.secret ? `Secret, only for ${v.allowed_origins.join(", ")}` : v.value}>
                        <CopyRef name={v.name} />
                      </span>
                    ))}
                  </div>
                )}
                {unknownVariables.length > 0 && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Not defined: {unknownVariables.map((n) => `{{vars.${n}}}`).join(", ")}. Add them in Variables.
                  </p>
                )}
                {baseVariable && def.auth.type !== "none" && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    A URL that starts with a variable cannot use the connector&apos;s own credentials: set Auth to none
                    and send the token from a secret variable (e.g. a header <code>{"Authorization: Bearer {{vars.TOKEN}}"}</code>).
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Headers</Label>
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
                      placeholder="application/json"
                      value={h.value}
                      onChange={(e) => patch({ headers: def.headers.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })}
                    />
                    <Button type="button" size="icon" variant="ghost" onClick={() => patch({ headers: def.headers.filter((_, j) => j !== i) })}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {group && group.headers.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    From the group: {group.headers.map((h) => h.name).join(", ")} (a header here with the same name replaces it).
                  </p>
                )}
                {def.headers.length > 0 && (
                  <p className="text-xs text-muted-foreground">Put tokens in the Auth tab or a secret variable, not here: header values are stored in clear.</p>
                )}
              </div>

              <div className="space-y-1">
                <Label>Body</Label>
                <Select value={def.body_type} onValueChange={(v) => patch({ body_type: v as ConnectorBodyType })}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No body</SelectItem>
                    <SelectItem value="json">JSON</SelectItem>
                    <SelectItem value="form">Form (urlencoded)</SelectItem>
                    <SelectItem value="text">Text</SelectItem>
                  </SelectContent>
                </Select>
                {def.body_type !== "none" && (
                  <>
                    <textarea
                      className={textareaClass}
                      value={def.body}
                      onChange={(e) => patch({ body: e.target.value })}
                      placeholder={def.body_type === "json" ? '{"name": "{{name}}", "count": {{count}}}' : "a={{a}}&b={{b}}"}
                    />
                    {def.body_type === "json" && (
                      <p className="text-xs text-muted-foreground">
                        Write text params between quotes (<code>{'"{{name}}"'}</code>) and numbers or booleans without them.
                      </p>
                    )}
                  </>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {def.kind === "query" && (
                  <div className="space-y-1">
                    <Label htmlFor="conn-cache">Cache (seconds)</Label>
                    <Input
                      id="conn-cache"
                      type="number"
                      min={0}
                      max={3600}
                      value={def.cache_ttl_seconds}
                      onChange={(e) => patch({ cache_ttl_seconds: Number(e.target.value) || 0 })}
                    />
                    <p className="text-xs text-muted-foreground">0 = no cache.</p>
                  </div>
                )}
                <div className="space-y-1">
                  <Label htmlFor="conn-timeout">Timeout (seconds)</Label>
                  <Input
                    id="conn-timeout"
                    type="number"
                    min={1}
                    max={30}
                    value={def.timeout_seconds}
                    onChange={(e) => patch({ timeout_seconds: Number(e.target.value) || 15 })}
                  />
                </div>
              </div>
            </TabsContent>

            {/* ── Auth ────────────────────────────────────────────────── */}
            <TabsContent value="auth" className="mt-0 space-y-4">
              {base ? (
                <div className="flex items-start gap-3 rounded-lg border p-4 text-sm">
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <p>
                    {group!.auth.type === "none" ? (
                      <>Methods of <b>{group!.name}</b> use the group&apos;s credentials, and it has none.</>
                    ) : (
                      <>
                        Uses the credentials of <b>{group!.name}</b> ({AUTH_LABEL[group!.auth.type] ?? group!.auth.type}
                        {group!.has_secret ? "" : ", not set yet"}).
                      </>
                    )}{" "}
                    Edit the group to change them.
                  </p>
                </div>
              ) : (
                <>
                  <AuthFields auth={def.auth} onChange={(auth) => patch({ auth })} />
                  {def.auth.type !== "none" && (
                    <SecretField
                      auth={def.auth}
                      hasStored={editing && connector!.has_secret}
                      mode={secretMode}
                      onModeChange={setSecretMode}
                      value={secret}
                      onValueChange={setSecret}
                      originChanged={!!originChanged}
                      note="Stored encrypted on the server and never shown again, not even to you."
                    />
                  )}
                </>
              )}
            </TabsContent>

            {/* ── Params ──────────────────────────────────────────────── */}
            <TabsContent value="params" className="mt-0 space-y-3">
              <p className="text-sm text-muted-foreground">
                Values filled in when the connector runs, used as <code>{"{{name}}"}</code> in the URL, headers or body.
              </p>
              {undeclared.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
                  <span>Used but not declared: {undeclared.map((n) => `{{${n}}}`).join(", ")}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7"
                    onClick={() => patch({ params: [...def.params, ...undeclared.map((name) => ({ name, type: "string" as const, required: true }))] })}
                  >
                    Add them
                  </Button>
                </div>
              )}
              {def.params.map((p, i) => (
                <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_8rem_1fr_auto]">
                  <Input className="font-mono text-xs" placeholder="name" value={p.name} onChange={(e) => patchParam(i, { name: e.target.value })} />
                  <Input placeholder="Label" value={p.label ?? ""} onChange={(e) => patchParam(i, { label: e.target.value })} />
                  <Select value={p.type} onValueChange={(v) => patchParam(i, { type: v as ConnectorParamType })}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="string">Text</SelectItem>
                      <SelectItem value="number">Number</SelectItem>
                      <SelectItem value="boolean">Boolean</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input placeholder="Default" value={p.default ?? ""} onChange={(e) => patchParam(i, { default: e.target.value })} />
                  <Button type="button" size="icon" variant="ghost" onClick={() => setDef((d) => ({ ...d, params: d.params.filter((_, j) => j !== i) }))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  <div className="flex flex-wrap items-center gap-4 text-xs sm:col-span-5">
                    <label className="flex items-center gap-2">
                      <Switch checked={!!p.required} onCheckedChange={(c) => patchParam(i, { required: c })} /> Required
                    </label>
                    <label className="flex items-center gap-2">
                      <Switch checked={!!p.sensitive} onCheckedChange={(c) => patchParam(i, { sensitive: c })} /> Hide in history
                    </label>
                    {!usedPlaceholders.includes(p.name) && p.name && <span className="text-muted-foreground">Not used yet</span>}
                  </div>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" onClick={() => patch({ params: [...def.params, { name: "", type: "string" }] })}>
                <Plus className="mr-1 h-3.5 w-3.5" /> Add param
              </Button>
            </TabsContent>

            {/* ── Test & response ─────────────────────────────────────── */}
            <TabsContent value="response" className="mt-0 space-y-4">
              <div className="space-y-3 rounded-lg border p-4">
                <ParamInputs params={def.params.filter((p) => p.name)} values={testValues} onChange={setTestValues} idPrefix="conn-test" />
                <div className="flex items-center gap-3">
                  <Button type="button" size="sm" onClick={handleTest} disabled={testing || (!def.url && !base)}>
                    {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                    Send test request
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {def.kind === "action" ? "This really runs the action." : "Not cached or recorded."}
                  </span>
                </div>
                {testError && <p className="text-sm text-destructive">{testError}</p>}
                {testResult && (
                  <div className="space-y-2">
                    <ResultStatus result={testResult} />
                    {testResult.body !== undefined && typeof testResult.body !== "string" ? (
                      <>
                        <p className="text-xs text-muted-foreground">
                          Pick a list with <b>use as rows</b> and the values to show with <b>column</b>.
                        </p>
                        <JsonPathPicker
                          value={testResult.body}
                          onPickRoot={(path) => patchResponse({ root: path, fields: [], view: "table" })}
                          onPickField={addField}
                          canPickField={(path) => relativeToRoot(def.response.root ?? "", path, rootInfo?.isList ?? false) !== null}
                        />
                      </>
                    ) : (
                      <RawBody body={testResult.body} />
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
                  <div className="space-y-1">
                    <Label htmlFor="conn-root">Rows from</Label>
                    <Input
                      id="conn-root"
                      className="font-mono text-xs"
                      value={def.response.root ?? ""}
                      onChange={(e) => patchResponse({ root: e.target.value })}
                      placeholder="data.items (empty = the whole response)"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Show as</Label>
                    <Select value={def.response.view ?? "json"} onValueChange={(v) => patchResponse({ view: v as ConnectorView })}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="table">Table</SelectItem>
                        <SelectItem value="list">List</SelectItem>
                        <SelectItem value="value">Single value</SelectItem>
                        <SelectItem value="json">Raw JSON</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Columns</Label>
                  {(def.response.fields ?? []).map((f, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        className="w-48"
                        value={f.label}
                        placeholder="Label"
                        onChange={(e) => patchResponse({ fields: def.response.fields!.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                      />
                      <Input
                        className="font-mono text-xs"
                        value={f.path}
                        placeholder="user.name"
                        onChange={(e) => patchResponse({ fields: def.response.fields!.map((x, j) => (j === i ? { ...x, path: e.target.value } : x)) })}
                      />
                      <Button type="button" size="icon" variant="ghost" onClick={() => patchResponse({ fields: def.response.fields!.filter((_, j) => j !== i) })}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => patchResponse({ fields: [...(def.response.fields ?? []), { label: "", path: "" }] })}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" /> Add column
                  </Button>
                </div>
                {preview?.error && <p className="text-xs text-destructive">{preview.error}</p>}
                {preview?.result && (
                  <div className="rounded-lg border p-3">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Preview</p>
                    <ConnectorResultView result={preview.result} view={def.response.view} />
                  </div>
                )}
              </div>
            </TabsContent>
          </div>
        </Tabs>

        <div className="flex items-center justify-end gap-2 border-t px-6 py-3">
          {saveError && <p className="mr-auto text-sm text-destructive">{saveError}</p>}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !canSave}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? "Save" : "Create"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
