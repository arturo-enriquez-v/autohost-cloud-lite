// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeftRight, CheckCircle2, Circle, Crown, Info, Loader2, Trash2, XCircle, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import { JobService } from "@/lib/features/nodes/jobs/services/job.service";
import { DBReplicationService } from "@/lib/features/db-replication/services/db-replication.service";
import {
  isReplicationBusy,
  isReplicationRunning,
  type ReplicationGroup,
  type ReplicationStatus,
  type ReplicationStep,
} from "@/lib/features/db-replication/interfaces/group";

export const STATUS_STYLE: Record<ReplicationStatus, { label: string; className: string; dot: string }> = {
  provisioning: { label: "Setting up", className: "bg-blue-500/10 text-blue-600 border-blue-500/30", dot: "bg-blue-500" },
  streaming: { label: "In sync", className: "bg-green-500/10 text-green-600 border-green-500/30", dot: "bg-green-500" },
  lagging: { label: "Lagging", className: "bg-yellow-500/10 text-yellow-700 border-yellow-500/30", dot: "bg-yellow-500" },
  broken: { label: "Broken", className: "bg-destructive/10 text-destructive border-destructive/30", dot: "bg-destructive" },
  promoted: { label: "Promoted", className: "bg-purple-500/10 text-purple-600 border-purple-500/30", dot: "bg-purple-500" },
  failed: { label: "Failed", className: "bg-destructive/10 text-destructive border-destructive/30", dot: "bg-destructive" },
  removing: { label: "Removing", className: "bg-muted text-muted-foreground border-border", dot: "bg-muted-foreground" },
  switching: { label: "Switching", className: "bg-blue-500/10 text-blue-600 border-blue-500/30", dot: "bg-blue-500" },
};

export function StatusBadge({ status }: { status: ReplicationStatus }) {
  const style = STATUS_STYLE[status];
  return (
    <Badge variant="outline" className={cn("text-xs", style.className)}>
      {style.label}
    </Badge>
  );
}

export function ModeBadge({ mode }: { mode: ReplicationGroup["mode"] }) {
  return (
    <Badge variant="outline" className="text-xs">
      {mode === "sync" ? "Synchronous" : "Asynchronous"}
    </Badge>
  );
}

export function formatBytes(bytes: number): string {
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

export function formatLag(seconds: number): string {
  if (seconds < 1) return "under a second";
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

type Steps = { step: Exclude<ReplicationStep, "">; label: string }[];

const SETUP_STEPS: Steps = [
  { step: "checking", label: "Checking both nodes" },
  { step: "preparing", label: "Preparing the primary" },
  { step: "copying", label: "Copying the database and starting the replica" },
];

const SWITCH_STEPS: Steps = [
  { step: "checking", label: "Checking the replica can take over" },
  { step: "stopping", label: "Stopping the primary (writes pause)" },
  { step: "promoting", label: "Promoting the replica once it has every change" },
  { step: "preparing", label: "Preparing the new primary" },
  { step: "following", label: "Starting the old primary as the replica" },
];

/** The steps of a group being set up or switching roles. */
export function SetupSteps({ step, switching = false }: { step: ReplicationStep; switching?: boolean }) {
  const steps = switching ? SWITCH_STEPS : SETUP_STEPS;
  const current = steps.findIndex((s) => s.step === step);
  return (
    <ol className="space-y-1.5">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s.step} className="flex items-center gap-2 text-sm">
            {done ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-green-500" />
            ) : active ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" />
            )}
            <span className={cn(done || active ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** What went wrong with a group: its error, the node's reason from the failed job, and what to do. */
export function GroupProblems({ group: g }: { group: ReplicationGroup }) {
  const [jobError, setJobError] = useState<string | null>(null);
  const failedJobId = g.status === "failed" || g.status === "broken" ? g.failed_job_id : undefined;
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

  return (
    <>
      {g.status === "broken" && !g.error && (
        <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          The replica is not following the primary: a node may be offline, or the primary dropped the changes the
          replica needed. If it does not recover on its own within a few minutes, remove it and create it again.
        </p>
      )}
      {g.status === "broken" && g.error && (
        <div className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <p className="flex gap-2 whitespace-pre-wrap break-words font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {g.error}
          </p>
          {jobError && (
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-background/60 p-2 font-mono text-[11px]">
              {jobError}
            </pre>
          )}
          <p>Check both containers on their nodes before acting: a switch that stopped halfway is not undone on its own.</p>
        </div>
      )}
      {g.switched && g.status !== "promoted" && (
        <p className="flex gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-700 dark:text-blue-400">
          <Info className="h-4 w-4 shrink-0" />
          The roles are switched: {g.primary_container}, the copy, is the primary, and the original{" "}
          {g.replica_container} follows it. Switch the roles back before deleting the cluster.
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
          <p>Delete the cluster to clean up, then try again.</p>
        </div>
      )}
      {g.status !== "failed" && g.status !== "broken" && g.error && (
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
    </>
  );
}

type ActionKind = "promote" | "async" | "switch" | "remove";

/**
 * The actions on a group the user can manage (switch roles, promote, switch to asynchronous, delete), with their
 * confirmations. `onChanged` runs after an action is accepted; `onRemoved` after a delete is.
 */
export function ReplicationActions({
  group: g,
  nodeName,
  onChanged,
  onRemoved,
  size = "sm",
}: {
  group: ReplicationGroup;
  nodeName: (id: string) => string;
  onChanged: () => void;
  onRemoved?: () => void;
  size?: "sm" | "default";
}) {
  const [action, setAction] = useState<ActionKind | null>(null);
  const [deleteVolume, setDeleteVolume] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = isReplicationRunning(g.status);
  const busy = isReplicationBusy(g.status);
  const promoted = g.status === "promoted";

  function close() {
    setAction(null);
    setDeleteVolume(false);
  }

  async function run() {
    if (!action) return;
    setActing(true);
    setError(null);
    try {
      if (action === "promote") await DBReplicationService.promote(g.id);
      else if (action === "switch") await DBReplicationService.switchRoles(g.id);
      else if (action === "async") await DBReplicationService.makeAsync(g.id);
      else await DBReplicationService.remove(g.id, deleteVolume);
      if (action === "remove") onRemoved?.();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setActing(false);
      close();
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1.5">
        {g.status === "streaming" && (
          <Button variant="outline" size={size} className="gap-1.5" onClick={() => setAction("switch")}>
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Switch roles
          </Button>
        )}
        {running && (
          <Button variant="outline" size={size} className="gap-1.5" onClick={() => setAction("promote")}>
            <Crown className="h-3.5 w-3.5" />
            Promote replica
          </Button>
        )}
        {running && g.mode === "sync" && (
          <Button variant="outline" size={size} className="gap-1.5" onClick={() => setAction("async")}>
            <Zap className="h-3.5 w-3.5" />
            Make async
          </Button>
        )}
        {!busy && (promoted || !g.switched) && (
          <Button
            variant="outline"
            size={size}
            className="gap-1.5 text-destructive hover:text-destructive"
            onClick={() => setAction("remove")}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {promoted ? "Forget" : "Delete"}
          </Button>
        )}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}

      <ConfirmDialog
        open={action === "promote"}
        onOpenChange={(open) => !open && close()}
        title={`Promote the replica on ${nodeName(g.replica_node_id)}?`}
        description={`${g.replica_container} stops following ${g.primary_container} and starts accepting writes, as a database of its own. This cannot be undone: to replicate again, create a new cluster. ${g.primary_container} keeps running on ${nodeName(g.primary_node_id)}: stop the apps writing to it and point them to the replica, or the two databases will drift apart.`}
        confirmLabel="Promote"
        loading={acting}
        onConfirm={run}
      />
      <ConfirmDialog
        open={action === "switch"}
        onOpenChange={(open) => !open && close()}
        title={`Make ${g.replica_container} the primary?`}
        description={`${g.primary_container} on ${nodeName(g.primary_node_id)} stops, and ${g.replica_container} on ${nodeName(g.replica_node_id)} takes over once it has every change, then ${g.primary_container} starts again as its replica. Nothing is copied again. Writes pause for a few seconds. ${(g.endpoints ?? []).length > 0 ? "Apps that connect through an access point follow on their own; apps that connect to the database directly must then connect to " + g.replica_container + ", the new primary." : "The apps must then connect to " + g.replica_container + ", the new primary: add an access point to have them follow on their own."} You can switch back the same way. If the replica cannot take over, ${g.primary_container} starts again as the primary.`}
        confirmLabel="Switch roles"
        destructive={false}
        loading={acting}
        onConfirm={run}
      />
      <ConfirmDialog
        open={action === "async"}
        onOpenChange={(open) => !open && close()}
        title="Switch to asynchronous?"
        description="The primary stops waiting for the replica on each commit. Writes get faster, but if the primary fails, the last moment of writes may be missing on the replica."
        confirmLabel="Switch"
        destructive={false}
        loading={acting}
        onConfirm={run}
      />
      {action === "remove" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <h3 className="text-base font-semibold text-foreground">
                {promoted ? "Forget this cluster?" : "Delete this database cluster?"}
              </h3>
              <button onClick={close} className="rounded-md p-1 text-muted-foreground hover:bg-accent">
                <XCircle className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 px-6 py-4">
              {promoted ? (
                <p className="text-sm text-muted-foreground">
                  The cluster is removed from AutoHost. {g.replica_container} on {nodeName(g.replica_node_id)} and{" "}
                  {g.primary_container} on {nodeName(g.primary_node_id)} keep running as they are.
                </p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    The replica {g.replica_container} is deleted from {nodeName(g.replica_node_id)}, and{" "}
                    {g.primary_container} stops keeping changes for it. {g.primary_container} keeps running as it is.
                  </p>
                  <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2">
                    <input
                      type="checkbox"
                      checked={deleteVolume}
                      disabled={acting}
                      onChange={(e) => setDeleteVolume(e.target.checked)}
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
                onClick={close}
                disabled={acting}
                className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-accent disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={run}
                disabled={acting}
                className="flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
              >
                {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {promoted ? "Forget" : deleteVolume ? "Delete with the replica's data" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
