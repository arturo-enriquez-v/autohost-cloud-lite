// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Database,
  Loader2,
  Server,
  ShieldCheck,
} from "lucide-react";
import type { Node } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useNodesContext } from "@/lib/context/nodes-context";
import { usePermissions } from "@/lib/features/users/hooks/usePermissions";
import { PERMS } from "@/lib/features/users/permissions";
import { useContainersLive } from "@/lib/features/nodes/containers/hooks/useContainersLive";
import { DBReplicationService } from "@/lib/features/db-replication/services/db-replication.service";
import { isPostgresImage, type ReplicationMode } from "@/lib/features/db-replication/interfaces/group";

const DEFAULT_WAL_LIMIT_GB = 2;

export default function NewDatabaseClusterPage() {
  return (
    <Suspense fallback={null}>
      <NewDatabaseCluster />
    </Suspense>
  );
}

/** Nodes that can take part: online, on the VPN, and where the user may open a terminal (the API asks for it). */
function usable(n: Node) {
  return n.status === "online" && !!n.ipVpn;
}

function NewDatabaseCluster() {
  const router = useRouter();
  const params = useSearchParams();
  const { allNodes } = useNodesContext();
  const { canNode } = usePermissions();
  const nodeName = (id: string) => {
    const n = allNodes.find((node) => node.id === id);
    return n?.hostname || n?.name || id.slice(0, 8);
  };
  // Copying a database is reading it: the API asks for terminal access on both nodes.
  const eligible = allNodes.filter((n) => canNode(n.id, PERMS.TERMINAL_EXEC));

  const [primaryId, setPrimaryId] = useState(() => params.get("node") ?? "");
  const [container, setContainer] = useState(() => params.get("container") ?? "");
  const [replicaId, setReplicaId] = useState("");
  const [mode, setMode] = useState<ReplicationMode>("async");
  const [publish, setPublish] = useState(false);
  const [walLimitGB, setWalLimitGB] = useState(String(DEFAULT_WAL_LIMIT_GB));
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primary = allNodes.find((n) => n.id === primaryId);
  const replica = allNodes.find((n) => n.id === replicaId);
  const archMismatch = Boolean(primary?.arch && replica?.arch && primary.arch !== replica.arch);
  const walLimitMB = Math.round(Number(walLimitGB) * 1024);
  const walLimitValid = Number.isFinite(walLimitMB) && walLimitMB >= 64 && walLimitMB <= 1048576;
  const ready = !!primaryId && !!container && !!replicaId && replicaId !== primaryId && walLimitValid;

  async function handleCreate() {
    if (!ready) return;
    setCreating(true);
    setError(null);
    try {
      const group = await DBReplicationService.create({
        node_id: primaryId,
        container,
        replica_node_id: replicaId,
        mode,
        publish_replica: publish,
        wal_keep_limit_mb: walLimitMB,
      });
      router.push(`/clusters/databases/${group.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/clusters?type=databases"
          className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to database clusters
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">New database cluster</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Keep a live copy of a PostgreSQL database on another node. The database keeps running while the copy is
          made.
        </p>
      </div>

      <Step n={1} title="Database" description="The PostgreSQL container to replicate, and the node it runs on.">
        <NodeList
          nodes={eligible}
          selected={primaryId}
          onSelect={(id) => {
            setPrimaryId(id);
            setContainer("");
            if (id === replicaId) setReplicaId("");
          }}
          empty="There is no node where you have terminal access."
        />
        {primaryId && (
          <PostgresPicker key={primaryId} nodeId={primaryId} selected={container} onSelect={setContainer} />
        )}
      </Step>

      <Step n={2} title="Replica node" description="Where the copy runs. Same architecture as the database's node.">
        <NodeList
          nodes={eligible.filter((n) => n.id !== primaryId)}
          selected={replicaId}
          onSelect={setReplicaId}
          empty="There is no other node where you have terminal access."
        />
        {archMismatch && (
          <p className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/10 dark:text-yellow-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {nodeName(primaryId)} is {primary?.arch} and {nodeName(replicaId)} is {replica?.arch}: a replica needs the
            same architecture, so the check will fail.
          </p>
        )}
      </Step>

      <Step n={3} title="Replication" description="How the copy follows the database.">
        <div className="grid gap-2 sm:grid-cols-2">
          <ModeOption
            selected={mode === "async"}
            onSelect={() => setMode("async")}
            icon={<Copy className="h-4 w-4" />}
            title="Asynchronous"
            description="Writes are as fast as now. If the database's node fails, the last second or so of writes may be missing on the copy."
          />
          <ModeOption
            selected={mode === "sync"}
            onSelect={() => setMode("sync")}
            icon={<ShieldCheck className="h-4 w-4" />}
            title="Synchronous"
            description="Every commit waits for the copy: nothing committed is lost, but writes are slower."
          />
        </div>
        {mode === "sync" && (
          <p className="text-xs text-muted-foreground">
            If the copy stops answering, AutoHost switches to asynchronous so the database keeps accepting writes.
          </p>
        )}

        <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2">
          <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="mt-0.5" />
          <span className="text-sm text-foreground">
            Allow read-only connections to the copy
            <span className="block text-xs text-muted-foreground">
              Publishes its port on the replica node&apos;s VPN address, for reports or read-only clients.
            </span>
          </span>
        </label>

        <div className="space-y-1.5">
          <label htmlFor="cluster-wal" className="text-sm font-medium text-foreground">
            Most changes to keep for the copy (GB)
          </label>
          <input
            id="cluster-wal"
            type="number"
            min={0.0625}
            step={0.5}
            value={walLimitGB}
            onChange={(e) => setWalLimitGB(e.target.value)}
            className="w-32 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <p className="text-xs text-muted-foreground">
            While the copy is unreachable, the database&apos;s node keeps the changes it has not received (its WAL), up
            to this much disk. Past it the copy has to be created again.
          </p>
          {!walLimitValid && <p className="text-xs text-destructive">Use a value between 0.0625 and 1024 GB.</p>}
        </div>
      </Step>

      <div className="space-y-1 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <p>
          It needs PostgreSQL 13 or later with <span className="font-mono">wal_level</span> set to{" "}
          <span className="font-mono">replica</span> (the default). AutoHost checks this first and lists what is
          missing.
        </p>
        <p>
          The whole database is copied over the VPN, which can take a while for large databases. If the database does
          not publish its port, AutoHost adds a small gateway container next to it so the copy can reach it.
        </p>
      </div>

      {error && (
        <p className="whitespace-pre-wrap break-words rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Link
          href="/clusters?type=databases"
          className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-accent"
        >
          Cancel
        </Link>
        <button
          onClick={handleCreate}
          disabled={creating || !ready}
          className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
          Create database cluster
        </button>
      </div>
    </div>
  );
}

function Step({ n, title, description, children }: { n: number; title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs text-primary">
            {n}
          </span>
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function NodeList({
  nodes,
  selected,
  onSelect,
  empty,
}: {
  nodes: Node[];
  selected: string;
  onSelect: (id: string) => void;
  empty: string;
}) {
  if (nodes.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {nodes.map((n) => {
        const reason = n.status !== "online" ? "Offline" : !n.ipVpn ? "Not on the VPN" : null;
        return (
          <button
            key={n.id}
            type="button"
            disabled={!usable(n)}
            onClick={() => onSelect(n.id)}
            className={cn(
              "flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-left text-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
              selected === n.id && "border-primary bg-primary/10 text-primary"
            )}
          >
            <Server className="h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{n.hostname ?? n.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {reason ?? ([n.ipVpn, n.arch].filter(Boolean).join(" · ") || "—")}
              </p>
            </div>
            {selected === n.id && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          </button>
        );
      })}
    </div>
  );
}

/** The running PostgreSQL containers of a node, from its live container list. */
function PostgresPicker({
  nodeId,
  selected,
  onSelect,
}: {
  nodeId: string;
  selected: string;
  onSelect: (name: string) => void;
}) {
  const { containers, connected, streamError } = useContainersLive(nodeId);
  const databases = containers.filter((c) => c.state === "running" && isPostgresImage(c.image));

  if (!connected && containers.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {streamError ?? "Loading the node's containers…"}
      </p>
    );
  }
  if (databases.length === 0) {
    return <p className="text-sm text-muted-foreground">This node has no running PostgreSQL container.</p>;
  }
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-foreground">Container</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {databases.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelect(c.name)}
            className={cn(
              "flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-left text-sm transition-colors hover:bg-accent",
              selected === c.name && "border-primary bg-primary/10 text-primary"
            )}
          >
            <Database className="h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono font-medium">{c.name}</p>
              <p className="truncate text-xs text-muted-foreground">{c.image}</p>
            </div>
            {selected === c.name && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          </button>
        ))}
      </div>
      {selected && (
        <p className="text-xs text-muted-foreground">
          The copy is created as <span className="font-mono">{selected}-replica</span>.
        </p>
      )}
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
