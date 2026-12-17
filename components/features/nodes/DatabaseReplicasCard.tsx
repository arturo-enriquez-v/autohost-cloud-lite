// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Crown,
  Database,
  Loader2,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import { useNodesContext } from "@/lib/context/nodes-context";
import { usePermissions } from "@/lib/features/users/hooks/usePermissions";
import { PERMS } from "@/lib/features/users/permissions";
import { JobService } from "@/lib/features/nodes/jobs/services/job.service";
import { useReplicationGroups } from "@/lib/features/db-replication/hooks/useReplicationGroups";
import { DBReplicationService } from "@/lib/features/db-replication/services/db-replication.service";
import {
  isReplicationBusy,
  isReplicationRunning,
  type ReplicationGroup,
  type ReplicationStatus,
  type ReplicationStep,
} from "@/lib/features/db-replication/interfaces/group";

const STATUS_STYLE: Record<ReplicationStatus, { label: string; className: string }> = {
  provisioning: { label: "Setting up", className: "bg-blue-500/10 text-blue-600 border-blue-500/30" },
  streaming: { label: "In sync", className: "bg-green-500/10 text-green-600 border-green-500/30" },
  lagging: { label: "Lagging", className: "bg-yellow-500/10 text-yellow-700 border-yellow-500/30" },
  broken: { label: "Broken", className: "bg-destructive/10 text-destructive border-destructive/30" },
  promoted: { label: "Promoted", className: "bg-purple-500/10 text-purple-600 border-purple-500/30" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive border-destructive/30" },
  removing: { label: "Removing", className: "bg-muted text-muted-foreground border-border" },
};

const STEPS: { step: Exclude<ReplicationStep, "">; label: string }[] = [
  { step: "checking", label: "Checking both nodes" },
  { step: "preparing", label: "Preparing the primary" },
  { step: "copying", label: "Copying the database and starting the replica" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(1)} ${units[i]}`;
}

function formatLag(seconds: number): string {
  if (seconds < 1) return "under a second";
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

type Action = { kind: "promote" | "async" | "remove"; group: ReplicationGroup };

/**
 * The database replicas with their primary or their replica on the node, with their state and actions.
 * Changing `refreshKey` reloads them (after creating one).
 */
export function DatabaseReplicasCard({ nodeId, refreshKey = 0 }: { nodeId: string; refreshKey?: number }) {
  const { groups, loading, error, refresh } = useReplicationGroups(nodeId);
  useEffect(() => {
    if (refreshKey > 0) void refresh();
  }, [refreshKey, refresh]);
  const { allNodes } = useNodesContext();
  const { canNode } = usePermissions();
  const nodeName = (id: string) => {
    const n = allNodes.find((node) => node.id === id);
    return n?.hostname || n?.name || id.slice(0, 8);
  };
  const vpnAddress = (id: string) => allNodes.find((n) => n.id === id)?.ipVpn;

  const [action, setAction] = useState<Action | null>(null);
  const [deleteVolume, setDeleteVolume] = useState(false);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<{ groupId: string; message: string } | null>(null);

  async function runAction() {
    if (!action) return;
    setActing(true);
    setActionError(null);
    const { kind, group } = action;
    try {
      if (kind === "promote") await DBReplicationService.promote(group.id);
      else if (kind === "async") await DBReplicationService.makeAsync(group.id);
      else await DBReplicationService.remove(group.id, deleteVolume);
      await refresh();
    } catch (err) {
      setActionError({ groupId: group.id, message: err instanceof Error ? err.message : "Unexpected error" });
    } finally {
      setActing(false);
      setAction(null);
      setDeleteVolume(false);
    }
  }

  if (loading || (groups.length === 0 && !error)) return null;

  return (
    <Card className="overflow-hidden">
      <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4">
        <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
          <Database className="h-5 w-5 shrink-0" />
          Database replicas
          <Badge variant="outline" className="text-xs">
            {groups.length}
          </Badge>
        </CardTitle>
        <CardDescription className="mt-1 text-xs sm:text-sm">
          PostgreSQL containers kept in sync with a copy on another node. Checked every two minutes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 p-4 sm:p-6 pt-0 sm:pt-0">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {groups.map((g) => (
          <ReplicaRow
            key={g.id}
            group={g}
            nodeId={nodeId}
            nodeName={nodeName}
            replicaAddress={g.replica_port ? `${vpnAddress(g.replica_node_id) ?? "VPN address"}:${g.replica_port}` : null}
            canManage={
              canNode(g.primary_node_id, PERMS.CONTAINERS_DEPLOY) && canNode(g.replica_node_id, PERMS.CONTAINERS_DEPLOY)
            }
            actionError={actionError?.groupId === g.id ? actionError.message : null}
            onAction={(kind) => {
              setActionError(null);
              setAction({ kind, group: g });
            }}
          />
        ))}
      </CardContent>

      <ConfirmDialog
        open={action?.kind === "promote"}
        onOpenChange={(open) => !open && setAction(null)}
        title={`Promote the replica on ${action ? nodeName(action.group.replica_node_id) : ""}?`}
        description={
          action
            ? `${action.group.replica_container} stops following ${action.group.primary_container} and starts accepting writes, as a database of its own. This cannot be undone: to replicate again, create a new replica. ${action.group.primary_container} keeps running on ${nodeName(action.group.primary_node_id)}: stop the apps writing to it and point them to the replica, or the two databases will drift apart.`
            : ""
        }
        confirmLabel="Promote"
        loading={acting}
        onConfirm={runAction}
      />
      <ConfirmDialog
        open={action?.kind === "async"}
        onOpenChange={(open) => !open && setAction(null)}
        title="Switch to asynchronous?"
        description="The primary stops waiting for the replica on each commit. Writes get faster, but if the primary fails, the last moment of writes may be missing on the replica."
        confirmLabel="Switch"
        destructive={false}
        loading={acting}
        onConfirm={runAction}
      />
      {action?.kind === "remove" && (
        <RemoveReplicaDialog
          group={action.group}
          promoted={action.group.status === "promoted"}
          nodeName={nodeName}
          deleteVolume={deleteVolume}
          onDeleteVolumeChange={setDeleteVolume}
          removing={acting}
          onCancel={() => {
            setAction(null);
            setDeleteVolume(false);
          }}
          onConfirm={runAction}
        />
      )}
    </Card>
  );
}

function ReplicaRow({
  group: g,
  nodeId,
  nodeName,
  replicaAddress,
  canManage,
  actionError,
  onAction,
}: {
  group: ReplicationGroup;
  nodeId: string;
  nodeName: (id: string) => string;
  replicaAddress: string | null;
  canManage: boolean;
  actionError: string | null;
  onAction: (kind: Action["kind"]) => void;
}) {
  const style = STATUS_STYLE[g.status];
  const running = isReplicationRunning(g.status);
  const busy = isReplicationBusy(g.status);
  const here = g.primary_node_id === nodeId ? "primary" : "replica";

  // The group only says which step failed; the node's reason is in that step's job.
  const [jobError, setJobError] = useState<string | null>(null);
  const failedJobId = g.status === "failed" ? g.failed_job_id : undefined;
  useEffect(() => {
    if (!failedJobId) return;
    let cancelled = false;
    JobService.getJob(failedJobId)
      .then((job) => {
        if (!cancelled && job.error) setJobError(job.error);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [failedJobId]);

  const currentStep = STEPS.findIndex((s) => s.step === g.step);

  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
            <span className="font-mono">{g.primary_container}</span>
            <span className="text-xs font-normal text-muted-foreground">on {nodeName(g.primary_node_id)}</span>
            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-mono">{g.replica_container}</span>
            <span className="text-xs font-normal text-muted-foreground">on {nodeName(g.replica_node_id)}</span>
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className={cn("text-xs", style.className)}>
              {style.label}
            </Badge>
            <Badge variant="outline" className="text-xs">
              {g.mode === "sync" ? "Synchronous" : "Asynchronous"}
            </Badge>
            <Badge variant="outline" className="text-xs text-muted-foreground">
              {g.status === "promoted" ? "Former " : ""}
              {here === "primary" ? "primary" : "replica"} here
            </Badge>
            {g.pg_version && <span className="text-xs text-muted-foreground">{g.pg_version}</span>}
          </div>
        </div>
        {canManage && (
          <div className="flex shrink-0 flex-wrap gap-1.5">
            {running && (
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onAction("promote")}>
                <Crown className="h-3.5 w-3.5" />
                Promote
              </Button>
            )}
            {running && g.mode === "sync" && (
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => onAction("async")}>
                <Zap className="h-3.5 w-3.5" />
                Make async
              </Button>
            )}
            {!busy && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-destructive hover:text-destructive"
                onClick={() => onAction("remove")}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {g.status === "promoted" ? "Forget" : "Remove"}
              </Button>
            )}
          </div>
        )}
      </div>

      {g.status === "provisioning" && (
        <ol className="space-y-1.5">
          {STEPS.map((step, i) => {
            const done = i < currentStep;
            const active = i === currentStep;
            return (
              <li key={step.step} className="flex items-center gap-2 text-sm">
                {done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" />
                ) : active ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" />
                )}
                <span className={cn(done || active ? "text-foreground" : "text-muted-foreground")}>{step.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {g.status === "removing" && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Removing the replica and the primary&apos;s replication
          settings…
        </p>
      )}

      {running && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Behind the primary</dt>
            <dd className="text-foreground">{g.lag_seconds !== undefined ? formatLag(g.lag_seconds) : "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">WAL kept for it</dt>
            <dd className="text-foreground">
              {g.retained_bytes !== undefined ? formatBytes(g.retained_bytes) : "—"}
              <span className="text-muted-foreground"> / {formatBytes(g.wal_keep_limit_mb * 1024 * 1024)}</span>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Last check</dt>
            <dd className="text-foreground">
              {g.last_checked_at ? new Date(g.last_checked_at).toLocaleTimeString() : "Pending"}
            </dd>
          </div>
          {replicaAddress && (
            <div className="col-span-2 sm:col-span-3">
              <dt className="text-muted-foreground">Read-only connections</dt>
              <dd className="font-mono text-foreground">{replicaAddress}</dd>
            </div>
          )}
        </dl>
      )}

      {g.status === "broken" && (
        <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          The replica is not following the primary: a node may be offline, or the primary dropped the changes the
          replica needed. If it does not recover on its own, remove it and create it again.
        </p>
      )}

      {g.status === "promoted" && (
        <p className="text-xs text-muted-foreground">
          {g.replica_container} on {nodeName(g.replica_node_id)} is a read-write database of its own now. Forgetting
          the group leaves both containers as they are.
        </p>
      )}

      {g.status === "failed" && (
        <div className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {g.error && <p className="whitespace-pre-wrap break-words font-medium">{g.error}</p>}
          {jobError && (
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-background/60 p-2 font-mono text-[11px]">
              {jobError}
            </pre>
          )}
          <p>Remove it to clean up, then try again.</p>
        </div>
      )}
      {g.status !== "failed" && g.error && (
        <p className="whitespace-pre-wrap break-words text-xs text-destructive">{g.error}</p>
      )}

      {g.warnings.length > 0 && (
        <ul className="list-disc space-y-0.5 rounded-lg border border-yellow-300 bg-yellow-50 py-2 pl-8 pr-3 text-xs text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/10 dark:text-yellow-400">
          {g.warnings.map((w, i) => (
            <li key={i} className="break-words">
              {w}
            </li>
          ))}
        </ul>
      )}

      {actionError && <p className="text-xs text-destructive">{actionError}</p>}
    </div>
  );
}

function RemoveReplicaDialog({
  group: g,
  promoted,
  nodeName,
  deleteVolume,
  onDeleteVolumeChange,
  removing,
  onCancel,
  onConfirm,
}: {
  group: ReplicationGroup;
  promoted: boolean;
  nodeName: (id: string) => string;
  deleteVolume: boolean;
  onDeleteVolumeChange: (value: boolean) => void;
  removing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h3 className="text-base font-semibold text-foreground">
            {promoted ? "Forget this replication?" : `Remove the replica on ${nodeName(g.replica_node_id)}?`}
          </h3>
          <button onClick={onCancel} className="rounded-md p-1 text-muted-foreground hover:bg-accent">
            <XCircle className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 px-6 py-4">
          {promoted ? (
            <p className="text-sm text-muted-foreground">
              The group is removed from AutoHost. {g.replica_container} on {nodeName(g.replica_node_id)} and{" "}
              {g.primary_container} on {nodeName(g.primary_node_id)} keep running as they are.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {g.replica_container} is deleted from {nodeName(g.replica_node_id)}, and {g.primary_container} stops
                keeping changes for it. {g.primary_container} keeps running.
              </p>
              <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2">
                <input
                  type="checkbox"
                  checked={deleteVolume}
                  disabled={removing}
                  onChange={(e) => onDeleteVolumeChange(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-sm text-foreground">
                  Also delete the replica&apos;s data
                  <span className="block text-xs text-muted-foreground">
                    Without this, its volume stays on {nodeName(g.replica_node_id)}, taking disk space, in case
                    you need its data.
                  </span>
                </span>
              </label>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
          <button
            onClick={onCancel}
            disabled={removing}
            className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-accent disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={removing}
            className="flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
          >
            {removing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            {promoted ? "Forget" : deleteVolume ? "Remove with its data" : "Remove"}
          </button>
        </div>
      </div>
    </div>
  );
}
