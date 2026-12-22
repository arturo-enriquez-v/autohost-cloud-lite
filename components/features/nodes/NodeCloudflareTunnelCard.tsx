// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useMemo, useState } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useNodeTunnel } from "@/lib/features/nodes/cloudflare-tunnel/useNodeTunnel"
import type { NodeTunnel } from "@/lib/features/nodes/cloudflare-tunnel/interfaces"
import { useContainersLive } from "@/lib/features/nodes/containers/hooks/useContainersLive"
import { firstPublicPort } from "@/lib/features/nodes/containers/ports"
import { useNodePermissions } from "@/lib/features/users/hooks/usePermissions"
import { PERMS } from "@/lib/features/users/permissions"

const MANUAL_PORT = "__manual__"

function StatusBadge({ tunnel }: { tunnel: NodeTunnel }) {
  if (!tunnel.node_connected) return <Badge variant="outline">Node offline</Badge>
  if (tunnel.login_in_progress) return <Badge variant="outline">Waiting for authorization</Badge>
  if (!tunnel.authenticated) return <Badge variant="outline">Not connected</Badge>
  if (tunnel.running && tunnel.connections > 0) {
    return (
      <Badge className="gap-1 bg-emerald-600/15 text-emerald-500 hover:bg-emerald-600/15">
        <CheckCircle2 className="h-3 w-3" /> Connected ({tunnel.connections})
      </Badge>
    )
  }
  if (tunnel.running) return <Badge variant="outline">Starting</Badge>
  return <Badge variant="outline">Stopped</Badge>
}

/**
 * The node's own Cloudflare Tunnel: the user logs in to their Cloudflare account from the node, and each
 * route publishes a hostname of the authorized zone on a port of this node. Traffic goes from Cloudflare
 * straight to the node.
 */
export function NodeCloudflareTunnelCard({ nodeId }: { nodeId: string }) {
  const { tunnel, loading, error, busyAction, login, disconnect, upsertRoute, deleteRoute } = useNodeTunnel(nodeId)
  const { can } = useNodePermissions(nodeId)
  const canManage = can(PERMS.NETWORK_MANAGE)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [copied, setCopied] = useState(false)

  const copyLink = (url: string) => {
    void navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Cloud className="h-4 w-4 text-orange-500" />
            Cloudflare Tunnel
          </CardTitle>
          <CardDescription className="text-xs">
            Publish apps of this node on your own domain with your Cloudflare account. Visitors reach the node
            through Cloudflare, without opening ports.
          </CardDescription>
        </div>
        {tunnel && <StatusBadge tunnel={tunnel} />}
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && !tunnel ? (
          <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading tunnel…
          </div>
        ) : !tunnel ? (
          <p className="text-xs text-destructive">{error ?? "Could not load the tunnel"}</p>
        ) : (
          <>
            {(error || tunnel.error) && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="break-words">{error || tunnel.error}</span>
              </div>
            )}

            {tunnel.login_in_progress && tunnel.login_url ? (
              <div className="space-y-2 rounded-md border border-border p-3">
                <p className="text-sm">
                  Open this link, log in to Cloudflare and choose the domain this node may use.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" className="gap-1.5">
                    <a href={tunnel.login_url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" /> Open Cloudflare
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => copyLink(tunnel.login_url)}>
                    <Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy link"}
                  </Button>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" /> Waiting for the authorization…
                </p>
              </div>
            ) : tunnel.login_in_progress ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" /> Starting the login on the node…
              </p>
            ) : !tunnel.authenticated ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  The node runs <code>cloudflared tunnel login</code> and shows you a link to authorize a domain. The
                  login stays on the node; AutoHost does not keep your Cloudflare credentials. The first time, the
                  node downloads cloudflared, which can take a minute.
                </p>
                <Button
                  size="sm"
                  className="gap-1.5"
                  disabled={!canManage || !tunnel.node_connected || busyAction !== null}
                  onClick={() => void login()}
                >
                  {busyAction === "login" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />}
                  Connect Cloudflare
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <p>
                    Domain <span className="font-mono text-foreground">{tunnel.zone || "unknown"}</span>
                  </p>
                  {tunnel.tunnel_name && (
                    <p className="text-muted-foreground">
                      Tunnel <span className="font-mono">{tunnel.tunnel_name}</span>
                    </p>
                  )}
                </div>
                {canManage && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      disabled={!tunnel.node_connected || busyAction !== null}
                      onClick={() => void login()}
                      title="Log in again, for example to use another domain"
                    >
                      <RefreshCw className="h-4 w-4" /> Change domain
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-destructive"
                      disabled={!tunnel.node_connected || busyAction !== null}
                      onClick={() => setConfirmDisconnect(true)}
                    >
                      <LogOut className="h-4 w-4" /> Disconnect
                    </Button>
                  </div>
                )}
              </div>
            )}

            {tunnel.authenticated && (
              <RoutesSection
                nodeId={nodeId}
                tunnel={tunnel}
                canManage={canManage}
                busyAction={busyAction}
                onUpsert={upsertRoute}
                onDelete={deleteRoute}
              />
            )}

            {tunnel.logs.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer text-muted-foreground">cloudflared log</summary>
                <pre className="mt-2 max-h-56 overflow-auto rounded-md bg-muted/40 p-2 font-mono text-[11px] leading-relaxed">
                  {tunnel.logs.join("\n")}
                </pre>
              </details>
            )}
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title="Disconnect Cloudflare?"
        description="The node stops its tunnel, deletes the DNS records of its routes and the tunnel from your Cloudflare account, and forgets the login. The routes are removed."
        confirmLabel="Disconnect"
        destructive
        loading={busyAction === "disconnect"}
        onConfirm={async () => {
          if (await disconnect()) setConfirmDisconnect(false)
        }}
      />
    </Card>
  )
}

function RoutesSection({
  nodeId,
  tunnel,
  canManage,
  busyAction,
  onUpsert,
  onDelete,
}: {
  nodeId: string
  tunnel: NodeTunnel
  canManage: boolean
  busyAction: string | null
  onUpsert: (req: { hostname: string; port: number; container_name?: string }) => Promise<boolean>
  onDelete: (hostname: string) => Promise<boolean>
}) {
  const { containers } = useContainersLive(nodeId)
  const published = useMemo(
    () =>
      containers
        .map((c) => ({ name: c.name, port: firstPublicPort(c) }))
        .filter((c): c is { name: string; port: number } => c.port !== undefined)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [containers]
  )
  const [container, setContainer] = useState<string>("")
  const [manualPort, setManualPort] = useState("")
  const [subdomain, setSubdomain] = useState("")
  const [toDelete, setToDelete] = useState<string | null>(null)

  const picked = published.find((c) => c.name === container)
  const port = picked ? picked.port : Number(manualPort)
  const sub = subdomain.trim().toLowerCase().replace(/\.$/, "")
  const hostname = tunnel.zone ? (sub ? `${sub}.${tunnel.zone}` : tunnel.zone) : sub
  const valid = hostname !== "" && Number.isInteger(port) && port >= 1 && port <= 65535

  const submit = async () => {
    const ok = await onUpsert({ hostname, port, container_name: picked?.name })
    if (ok) {
      setSubdomain("")
      setContainer("")
      setManualPort("")
    }
  }

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-medium">Routes</h4>
      {tunnel.routes.length === 0 ? (
        <p className="text-xs text-muted-foreground">No hostnames published yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {tunnel.routes.map((r) => (
            <li key={r.hostname} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:gap-3">
              <a
                href={`https://${r.hostname}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-w-0 items-center gap-1 font-mono text-sm hover:text-blue-400 hover:underline"
              >
                <span className="truncate">{r.hostname}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
              <span className="font-mono text-xs text-muted-foreground">
                → {r.container_name ? `${r.container_name} (:${r.port})` : `:${r.port}`}
              </span>
              <div className="flex items-center gap-2 sm:ml-auto">
                {!r.applied ? (
                  <Badge variant="outline" className="gap-1 text-[10px]">
                    <Loader2 className="h-3 w-3 animate-spin" /> Applying
                  </Badge>
                ) : r.dns_configured ? (
                  <Badge variant="outline" className="text-[10px] text-emerald-500">DNS ok</Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] text-amber-500" title={r.dns_message}>
                    DNS pending
                  </Badge>
                )}
                {canManage && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    disabled={!tunnel.node_connected || busyAction !== null}
                    onClick={() => setToDelete(r.hostname)}
                    aria-label={`Delete ${r.hostname}`}
                  >
                    {busyAction === `delete:${r.hostname}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                )}
              </div>
              {r.applied && !r.dns_configured && r.dns_message && (
                <p className="text-[11px] text-amber-500 sm:basis-full">{r.dns_message}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <div className="grid gap-3 rounded-lg border border-dashed border-border p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label className="text-xs">App</Label>
            <Select value={container || (manualPort ? MANUAL_PORT : "")} onValueChange={(v) => setContainer(v === MANUAL_PORT ? "" : v)}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Pick a container" />
              </SelectTrigger>
              <SelectContent>
                {published.map((c) => (
                  <SelectItem key={c.name} value={c.name}>
                    {c.name} (:{c.port})
                  </SelectItem>
                ))}
                <SelectItem value={MANUAL_PORT}>Another port…</SelectItem>
              </SelectContent>
            </Select>
            {!picked && (
              <Input
                className="h-9"
                inputMode="numeric"
                placeholder="Port on the node, e.g. 8080"
                value={manualPort}
                onChange={(e) => setManualPort(e.target.value.replace(/\D/g, ""))}
              />
            )}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Hostname</Label>
            <div className="flex items-center gap-1">
              <Input
                className="h-9"
                placeholder="app"
                value={subdomain}
                onChange={(e) => setSubdomain(e.target.value)}
              />
              {tunnel.zone && <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">.{tunnel.zone}</span>}
            </div>
          </div>
          <Button
            size="sm"
            className="h-9 gap-1.5"
            disabled={!valid || !tunnel.node_connected || busyAction !== null}
            onClick={() => void submit()}
          >
            {busyAction === "upsert" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Publish
          </Button>
          <p className="text-[11px] text-muted-foreground sm:col-span-3">
            An existing DNS record with the same name is replaced. Leave the hostname empty to use {tunnel.zone || "the domain"} itself.
          </p>
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Stop publishing ${toDelete ?? ""}?`}
        description="The node stops serving the hostname and removes its DNS record if it still points at this tunnel."
        confirmLabel="Delete"
        destructive
        loading={toDelete !== null && busyAction === `delete:${toDelete}`}
        onConfirm={async () => {
          if (toDelete && (await onDelete(toDelete))) setToDelete(null)
        }}
      />
    </div>
  )
}
