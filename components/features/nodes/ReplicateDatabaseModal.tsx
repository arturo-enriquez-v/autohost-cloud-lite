// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Copy, Database, Loader2, Search, Server, ShieldCheck, XCircle } from "lucide-react";
import type { Node } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DBReplicationService } from "@/lib/features/db-replication/services/db-replication.service";
import type { ReplicationGroup, ReplicationMode } from "@/lib/features/db-replication/interfaces/group";

interface ReplicateDatabaseModalProps {
  /** The node the database runs on. */
  nodeId: string;
  /** Running PostgreSQL containers on the node. */
  containers: string[];
  /** Every node the user can see; the primary's node is left out. */
  nodes: Node[];
  /** Whether the user may hold a replica on a node: the API asks for terminal access on both nodes. */
  canReplicateTo: (nodeId: string) => boolean;
  onClose: () => void;
  /** Called once the API accepted the replica: its progress shows in the node's replicas. */
  onCreated: (group: ReplicationGroup) => void;
}

const DEFAULT_WAL_LIMIT_GB = 2;

export function ReplicateDatabaseModal({
  nodeId,
  containers,
  nodes,
  canReplicateTo,
  onClose,
  onCreated,
}: ReplicateDatabaseModalProps) {
  const nodeName = (id: string) => {
    const n = nodes.find((node) => node.id === id);
    return n?.hostname || n?.name || id.slice(0, 8);
  };
  const source = nodes.find((n) => n.id === nodeId);
  const targets = nodes.filter((n) => n.id !== nodeId && canReplicateTo(n.id));
  const usable = (n: Node) => n.status === "online" && !!n.ipVpn;

  const [container, setContainer] = useState(containers[0] ?? "");
  const [replicaId, setReplicaId] = useState(() => targets.find(usable)?.id ?? "");
  const [nodeSearch, setNodeSearch] = useState("");
  const [mode, setMode] = useState<ReplicationMode>("async");
  const [publish, setPublish] = useState(false);
  const [walLimitGB, setWalLimitGB] = useState(String(DEFAULT_WAL_LIMIT_GB));
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const replica = nodes.find((n) => n.id === replicaId);
  const archMismatch = Boolean(source?.arch && replica?.arch && source.arch !== replica.arch);
  const walLimitMB = Math.round(Number(walLimitGB) * 1024);
  const walLimitValid = Number.isFinite(walLimitMB) && walLimitMB >= 64 && walLimitMB <= 1048576;

  const filteredTargets = targets.filter((n) => {
    const q = nodeSearch.toLowerCase();
    return (n.hostname ?? n.name ?? "").toLowerCase().includes(q) || (n.ipVpn ?? "").toLowerCase().includes(q);
  });

  async function handleCreate() {
    if (!container || !replicaId || !walLimitValid) return;
    setCreating(true);
    setError(null);
    try {
      const group = await DBReplicationService.create({
        node_id: nodeId,
        container,
        replica_node_id: replicaId,
        mode,
        publish_replica: publish,
        wal_keep_limit_mb: walLimitMB,
      });
      onCreated(group);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">Replicate a database</h3>
            <p className="text-xs text-muted-foreground">
              Keep a live copy of a PostgreSQL container of {nodeName(nodeId)} on another node
            </p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-accent">
            <XCircle className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto px-6 py-4">
          <div className="space-y-1.5">
            <label htmlFor="replicate-container" className="text-sm font-medium text-foreground">
              Database container
            </label>
            <select
              id="replicate-container"
              value={container}
              onChange={(e) => setContainer(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {containers.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            {container && (
              <p className="text-xs text-muted-foreground">
                The replica is created as <span className="font-mono">{container}-replica</span>.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Replica node</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search nodes…"
                value={nodeSearch}
                onChange={(e) => setNodeSearch(e.target.value)}
                className="w-full rounded-lg border border-border bg-background py-2 pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="max-h-36 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {filteredTargets.map((n) => {
                const disabled = !usable(n);
                const reason = n.status !== "online" ? "Offline" : !n.ipVpn ? "Not on the VPN" : null;
                return (
                  <button
                    key={n.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setReplicaId(n.id)}
                    className={cn(
                      "flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
                      replicaId === n.id && "bg-primary/10 text-primary"
                    )}
                  >
                    <Server className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{n.hostname ?? n.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {reason ?? ([n.ipVpn, n.arch].filter(Boolean).join(" · ") || "—")}
                      </p>
                    </div>
                    {replicaId === n.id && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
                  </button>
                );
              })}
              {filteredTargets.length === 0 && (
                <p className="px-3 py-2 text-xs text-muted-foreground">
                  {targets.length === 0
                    ? "There is no other node where you have terminal access."
                    : "No nodes match your search"}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Replication</label>
            <div className="grid gap-2 sm:grid-cols-2">
              <ModeOption
                selected={mode === "async"}
                onSelect={() => setMode("async")}
                icon={<Copy className="h-4 w-4" />}
                title="Asynchronous"
                description="Writes are as fast as now. If the primary fails, the last second or so of writes may be missing on the replica."
              />
              <ModeOption
                selected={mode === "sync"}
                onSelect={() => setMode("sync")}
                icon={<ShieldCheck className="h-4 w-4" />}
                title="Synchronous"
                description="Every commit waits for the replica: nothing committed is lost, but writes are slower."
              />
            </div>
            {mode === "sync" && (
              <p className="text-xs text-muted-foreground">
                If the replica stops answering, AutoHost switches to asynchronous so the database keeps accepting
                writes.
              </p>
            )}
          </div>

          <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2">
            <input
              type="checkbox"
              checked={publish}
              onChange={(e) => setPublish(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-sm text-foreground">
              Allow read-only connections to the replica
              <span className="block text-xs text-muted-foreground">
                Publishes its port on {replica ? nodeName(replica.id) : "the replica node"}&apos;s VPN address, for
                reports or read-only clients.
              </span>
            </span>
          </label>

          <div className="space-y-1.5">
            <label htmlFor="replicate-wal" className="text-sm font-medium text-foreground">
              Most WAL to keep for the replica (GB)
            </label>
            <input
              id="replicate-wal"
              type="number"
              min={0.0625}
              step={0.5}
              value={walLimitGB}
              onChange={(e) => setWalLimitGB(e.target.value)}
              className="w-32 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <p className="text-xs text-muted-foreground">
              While the replica is unreachable, {nodeName(nodeId)} keeps the changes it has not received, up to
              this much disk. Past it the replica has to be created again.
            </p>
            {!walLimitValid && <p className="text-xs text-destructive">Use a value between 0.0625 and 1024 GB.</p>}
          </div>

          {archMismatch && (
            <p className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/10 dark:text-yellow-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {nodeName(nodeId)} is {source?.arch} and {replica ? nodeName(replica.id) : "the replica node"} is{" "}
              {replica?.arch}: a replica needs the same architecture, so the check will fail.
            </p>
          )}

          <div className="space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <p>
              The database keeps running. It needs PostgreSQL 13 or later with <span className="font-mono">wal_level</span>{" "}
              set to <span className="font-mono">replica</span> (the default); AutoHost checks this first and lists
              what is missing.
            </p>
            <p>
              The whole database is copied to the replica node over the VPN, which can take a while for large
              databases. The replica can be promoted to take over if this node fails.
            </p>
          </div>

          {error && (
            <p className="whitespace-pre-wrap break-words rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-accent"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            disabled={creating || !container || !replicaId || !walLimitValid}
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
            Create replica
          </button>
        </div>
      </div>
    </div>
  );
}

function ModeOption({
  selected,
  onSelect,
  icon,
  title,
  description,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "rounded-lg border border-border p-3 text-left transition-colors hover:bg-accent",
        selected && "border-primary bg-primary/10"
      )}
    >
      <div className={cn("flex items-center gap-2 text-sm font-medium", selected ? "text-primary" : "text-foreground")}>
        {icon}
        {title}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
    </button>
  );
}
