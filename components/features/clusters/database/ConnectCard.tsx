// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Pencil, Plug, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useNodesContext } from "@/lib/context/nodes-context";
import { usePermissions } from "@/lib/features/users/hooks/usePermissions";
import { PERMS } from "@/lib/features/users/permissions";
import { DBReplicationService } from "@/lib/features/db-replication/services/db-replication.service";
import { useNodeNetworks } from "@/lib/features/db-replication/hooks/useNodeNetworks";
import type { ReplicationEndpoint, ReplicationGroup } from "@/lib/features/db-replication/interfaces/group";

/** Port the proxy listens on inside the networks it joins (the agent's HAProxy bind). */
const PROXY_PORT = "5432";
const MAX_NETWORKS = 16;

/** The original container's name with "-proxy", as the API names an access point by default. */
function defaultAlias(g: ReplicationGroup): string {
  return `${g.switched ? g.replica_container : g.primary_container}-proxy`;
}

/**
 * The access points of a cluster: proxies on nodes that forward to whichever copy is the primary, so apps
 * keep one address across switching roles. Lists them with the addresses to connect to, and adds, changes
 * and removes them.
 */
export function ConnectCard({
  group: g,
  nodeName,
  onChanged,
}: {
  group: ReplicationGroup;
  nodeName: (id: string) => string;
  onChanged: () => void;
}) {
  const { allNodes } = useNodesContext();
  const { canNode } = usePermissions();
  const [editing, setEditing] = useState<ReplicationEndpoint | "new" | null>(null);
  const [removing, setRemoving] = useState<ReplicationEndpoint | null>(null);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endpoints = g.endpoints ?? [];
  const usedNodes = new Set(endpoints.map((e) => e.node_id));
  const canAdd = g.status !== "removing" && allNodes.some((n) => !usedNodes.has(n.id) && canNode(n.id, PERMS.CONTAINERS_DEPLOY));

  async function remove() {
    if (!removing) return;
    setActing(true);
    setError(null);
    try {
      await DBReplicationService.deleteEndpoint(g.id, removing.id);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setActing(false);
      setRemoving(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0 pb-3">
        <div className="space-y-1.5">
          <CardTitle className="text-base">Connect</CardTitle>
          <CardDescription>
            Point your apps to an access point instead of a database: it forwards to whichever copy is the primary,
            also after switching roles. Keep the same user, password and database; only the host changes.
          </CardDescription>
        </div>
        {canAdd && (
          <Button variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => setEditing("new")}>
            <Plus className="h-3.5 w-3.5" />
            Add access point
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {endpoints.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No access points yet. Add one on the node of your app and pick the app&apos;s Docker network: the app then
            reaches the database as <span className="font-mono">{defaultAlias(g)}:{PROXY_PORT}</span>.
          </p>
        ) : (
          endpoints.map((e) => (
            <EndpointRow
              key={e.id}
              endpoint={e}
              nodeName={nodeName}
              vpnIP={allNodes.find((n) => n.id === e.node_id)?.ipVpn}
              canManage={canNode(e.node_id, PERMS.CONTAINERS_DEPLOY)}
              onEdit={() => setEditing(e)}
              onRemove={() => setRemoving(e)}
            />
          ))
        )}
        {error && <p className="text-xs text-destructive">{error}</p>}
        {endpoints.length > 0 && (
          <p className="text-xs text-muted-foreground">
            PostgreSQL sees the connections coming from the access point, not from the apps: rules in pg_hba.conf
            that allow addresses must allow the proxy&apos;s.
          </p>
        )}
      </CardContent>

      {editing && (
        <EndpointDialog
          group={g}
          endpoint={editing === "new" ? null : editing}
          usedNodes={usedNodes}
          nodeName={nodeName}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove the access point on ${removing ? nodeName(removing.node_id) : ""}?`}
        description={`The proxy ${removing?.alias ?? ""} is removed from its node, and the apps that connect through it lose the database until you point them elsewhere. The databases are not touched.`}
        confirmLabel="Remove"
        loading={acting}
        onConfirm={remove}
      />
    </Card>
  );
}

function EndpointRow({
  endpoint: e,
  nodeName,
  vpnIP,
  canManage,
  onEdit,
  onRemove,
}: {
  endpoint: ReplicationEndpoint;
  nodeName: (id: string) => string;
  vpnIP?: string;
  canManage: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-border px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Plug className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="font-medium text-foreground">{nodeName(e.node_id)}</span>
          <EndpointStatus endpoint={e} />
        </div>
        {canManage && (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" className="h-7 gap-1 px-2" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-destructive hover:text-destructive"
              onClick={onRemove}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </Button>
          </div>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {e.networks.length > 0 && (
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">
              From containers on {e.networks.length === 1 ? "the network" : "the networks"}{" "}
              <span className="font-mono">{e.networks.join(", ")}</span>
            </dt>
            <dd>
              <CopyValue value={`${e.alias}:${PROXY_PORT}`} />
            </dd>
          </div>
        )}
        {e.publish_port && (
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">From other nodes, over the VPN</dt>
            <dd>
              {vpnIP ? (
                <CopyValue value={`${vpnIP}:${e.publish_port}`} />
              ) : (
                <span className="font-mono">VPN address:{e.publish_port}</span>
              )}
            </dd>
          </div>
        )}
      </dl>
      <p className="text-xs text-muted-foreground">
        {e.paused
          ? "Paused: the cluster has no primary to send connections to, so the proxy refuses them."
          : e.target
            ? `Forwards to ${e.target}.`
            : "Waiting for the node to set up the proxy."}
      </p>
      {e.status === "failed" && e.error && <p className="text-xs text-destructive">{e.error}</p>}
    </div>
  );
}

function EndpointStatus({ endpoint: e }: { endpoint: ReplicationEndpoint }) {
  if (e.status === "applying") {
    return (
      <Badge variant="outline" className="gap-1 border-blue-500/30 bg-blue-500/10 text-blue-600">
        <Loader2 className="h-3 w-3 animate-spin" />
        Applying
      </Badge>
    );
  }
  if (e.status === "failed") {
    return (
      <Badge variant="outline" className="border-destructive/30 bg-destructive/10 text-destructive">
        Failed
      </Badge>
    );
  }
  if (e.paused) {
    return (
      <Badge variant="outline" className="border-yellow-500/30 bg-yellow-500/10 text-yellow-700">
        Paused
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-green-500/30 bg-green-500/10 text-green-600">
      Ready
    </Badge>
  );
}

function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="group inline-flex max-w-full items-center gap-1.5 rounded px-1 -mx-1 font-mono text-foreground hover:bg-accent"
      title="Copy"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      <span className="truncate">{value}</span>
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-green-600" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
      )}
    </button>
  );
}

/** Adds an access point (`endpoint` null) or changes the networks and port of one. */
function EndpointDialog({
  group: g,
  endpoint,
  usedNodes,
  nodeName,
  onClose,
  onSaved,
}: {
  group: ReplicationGroup;
  endpoint: ReplicationEndpoint | null;
  usedNodes: Set<string>;
  nodeName: (id: string) => string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { allNodes } = useNodesContext();
  const { canNode } = usePermissions();
  const candidates = allNodes.filter((n) => !usedNodes.has(n.id) && canNode(n.id, PERMS.CONTAINERS_DEPLOY));
  const [nodeId, setNodeId] = useState(endpoint?.node_id ?? "");
  const [selected, setSelected] = useState<string[]>(endpoint?.networks ?? []);
  const [port, setPort] = useState(endpoint?.publish_port ?? "");
  const [alias, setAlias] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { networks, loading, error: networksError, reload } = useNodeNetworks(nodeId);

  // The clusters' own replication networks are not for apps; networks already chosen stay listed even if the
  // node no longer reports them, so they can be unticked.
  const listed = networks.filter((n) => !n.name.startsWith("autohost-dbnet-"));
  const missing = selected.filter((name) => !listed.some((n) => n.name === name));
  const node = allNodes.find((n) => n.id === nodeId);
  const portValid = port === "" || (/^[0-9]{1,5}$/.test(port) && Number(port) >= 1 && Number(port) <= 65535);
  const canSave = !!nodeId && (selected.length > 0 || port !== "") && portValid && !saving;

  function pickNode(id: string) {
    setNodeId(id);
    setSelected([]);
  }

  function toggle(name: string) {
    setSelected((cur) =>
      cur.includes(name) ? cur.filter((n) => n !== name) : cur.length < MAX_NETWORKS ? [...cur, name] : cur
    );
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      if (endpoint) {
        await DBReplicationService.updateEndpoint(g.id, endpoint.id, { networks: selected, publish_port: port });
      } else {
        await DBReplicationService.createEndpoint(g.id, {
          node_id: nodeId,
          networks: selected,
          publish_port: port || undefined,
          alias: alias.trim() || undefined,
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{endpoint ? `Access point on ${nodeName(endpoint.node_id)}` : "Add an access point"}</DialogTitle>
          <DialogDescription>
            A small proxy on the node that forwards to the cluster&apos;s primary. Join it to your app&apos;s network, or
            publish it on the VPN for apps on other nodes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!endpoint && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="endpoint-node">
                Node
              </label>
              <select
                id="endpoint-node"
                value={nodeId}
                onChange={(e) => pickNode(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Choose the node of your app…</option>
                {candidates.map((n) => (
                  <option key={n.id} value={n.id} disabled={n.status !== "online"}>
                    {nodeName(n.id)}
                    {n.status !== "online" ? " (offline)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {nodeId && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-foreground">Networks</p>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 px-2"
                  disabled={loading}
                  onClick={reload}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                  Reload
                </Button>
              </div>
              {loading ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Asking the node for its networks…
                </p>
              ) : networksError ? (
                <p className="text-sm text-destructive">{networksError}</p>
              ) : listed.length === 0 && missing.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  This node has no Docker networks of its own. Apps installed with Compose get one; you can also
                  publish the proxy on the VPN below.
                </p>
              ) : null}
              <div className="space-y-1.5">
                {!loading &&
                  listed.map((n) => (
                    <label
                      key={n.name}
                      className={cn(
                        "flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2",
                        selected.includes(n.name) ? "border-primary bg-primary/5" : "border-border"
                      )}
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={selected.includes(n.name)}
                        onChange={() => toggle(n.name)}
                      />
                      <span className="min-w-0">
                        <span className="block font-mono text-sm text-foreground">{n.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {n.containers.length > 0 ? n.containers.join(", ") : "No containers"}
                          {n.internal ? " · internal" : ""}
                        </span>
                      </span>
                    </label>
                  ))}
                {missing.map((name) => (
                  <label
                    key={name}
                    className="flex cursor-pointer items-start gap-2 rounded-lg border border-primary bg-primary/5 px-3 py-2"
                  >
                    <input type="checkbox" className="mt-1" checked onChange={() => toggle(name)} />
                    <span className="min-w-0">
                      <span className="block font-mono text-sm text-foreground">{name}</span>
                      {!loading && <span className="block text-xs text-muted-foreground">Not on the node anymore</span>}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {nodeId && !endpoint && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="endpoint-alias">
                Name on the networks
              </label>
              <Input
                id="endpoint-alias"
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                placeholder={defaultAlias(g)}
                className="font-mono"
              />
              <p className="text-xs text-muted-foreground">
                Apps connect to <span className="font-mono">{alias.trim() || defaultAlias(g)}:{PROXY_PORT}</span>.
              </p>
            </div>
          )}

          {nodeId && (
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground" htmlFor="endpoint-port">
                Publish on the VPN (optional)
              </label>
              <Input
                id="endpoint-port"
                value={port}
                inputMode="numeric"
                onChange={(e) => setPort(e.target.value.trim())}
                placeholder="Port, e.g. 15432"
                className="font-mono"
              />
              <p className={cn("text-xs", portValid ? "text-muted-foreground" : "text-destructive")}>
                {!portValid
                  ? "Enter a port between 1 and 65535."
                  : port
                    ? `Apps on other nodes connect to ${node?.ipVpn ?? "the node's VPN address"}:${port}.`
                    : "Leave it empty to reach the proxy only from the networks above."}
              </p>
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={!canSave}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {endpoint ? "Save" : "Add access point"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
