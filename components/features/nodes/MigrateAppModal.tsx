// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Circle,
  Copy,
  Loader2,
  Search,
  Server,
  Trash2,
  XCircle,
} from "lucide-react";
import type { MarketplaceApp, Node } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useAppMigration } from "@/lib/features/marketplace/hooks/useAppMigration";
import {
  isLeftoverDataError,
  type AppMigration,
  type MigrationMode,
  type MigrationStatus,
} from "@/lib/features/marketplace/interfaces/migration";
import { JobService } from "@/lib/features/nodes/jobs/services/job.service";
import { pollJob } from "@/lib/features/nodes/jobs/pollJob";

interface MigrateAppModalProps {
  /** The node the app runs on. */
  sourceNodeId: string;
  /** Apps installed on the source node that can be moved or cloned. */
  apps: MarketplaceApp[];
  /** Every node the user can see; the source is left out of the targets. */
  nodes: Node[];
  /** Whether the user may deploy on a node: the API also checks it on the target. */
  canDeployOn: (nodeId: string) => boolean;
  onClose: () => void;
  /** Called when the migration ends, and after the app is removed from the source, to reload installs. */
  onChanged: () => void;
}

const STEPS: { status: MigrationStatus; label: string }[] = [
  { status: "exporting", label: "Packing the app and its volumes on the source" },
  { status: "transferring", label: "Copying the archive to the target" },
  { status: "importing", label: "Restoring and starting it on the target" },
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

type RemoveState = { phase: "idle" } | { phase: "removing" } | { phase: "removed" } | { phase: "failed"; error: string };

export function MigrateAppModal({ sourceNodeId, apps, nodes, canDeployOn, onClose, onChanged }: MigrateAppModalProps) {
  const nodeName = (id: string) => {
    const n = nodes.find((node) => node.id === id);
    return n?.hostname || n?.name || id.slice(0, 8);
  };
  const source = nodes.find((n) => n.id === sourceNodeId);
  const targets = nodes.filter((n) => n.id !== sourceNodeId && canDeployOn(n.id));
  const [appName, setAppName] = useState(apps[0]?.app_name ?? "");
  const [targetId, setTargetId] = useState(
    () => targets.find((n) => n.status === "online")?.id ?? ""
  );
  const [nodeSearch, setNodeSearch] = useState("");
  const [mode, setMode] = useState<MigrationMode>("clone");
  const { migration, starting, error, start } = useAppMigration(() => onChanged());

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [remove, setRemove] = useState<RemoveState>({ phase: "idle" });
  const stopPoll = useRef<(() => void) | null>(null);
  useEffect(() => () => stopPoll.current?.(), []);

  const target = nodes.find((n) => n.id === targetId);
  const archMismatch = Boolean(source?.arch && target?.arch && source.arch !== target.arch);

  const filteredTargets = targets.filter((n) => {
    const q = nodeSearch.toLowerCase();
    return (n.hostname ?? n.name ?? "").toLowerCase().includes(q) || (n.ipLocal ?? "").toLowerCase().includes(q);
  });

  async function handleStart() {
    if (!targetId || !appName) return;
    await start(sourceNodeId, { app_name: appName, target_node_id: targetId, mode });
  }

  /** Runs the failed migration again, deleting the data a previous install left on the target. */
  async function handleRetryReplacing() {
    if (!migration) return;
    setConfirmReplace(false);
    await start(migration.source_node_id, {
      app_name: migration.app_name,
      target_node_id: migration.target_node_id,
      mode: migration.mode,
      replace_target_data: true,
    });
  }

  async function handleRemoveFromSource() {
    setRemove({ phase: "removing" });
    try {
      // After a move the data lives on the target: the source's copy goes with the app, so it cannot get in
      // the way of moving the app back later.
      const job = await JobService.dispatchJob(sourceNodeId, "app.remove", "default", {
        app_name: appName,
        delete_volumes: true,
      });
      stopPoll.current = pollJob(job.id, {
        maxAttempts: 60,
        onUpdate: (j) => {
          if (j.status === "completed") {
            setRemove({ phase: "removed" });
            onChanged();
            return true;
          }
          if (j.status === "failed") {
            setRemove({ phase: "failed", error: j.error || "The app could not be removed." });
            return true;
          }
        },
        onTimeout: () =>
          setRemove({ phase: "failed", error: "The node did not answer in time. Check the job in the node's activity." }),
      });
    } catch (err) {
      setRemove({ phase: "failed", error: err instanceof Error ? err.message : "Unexpected error" });
    } finally {
      setConfirmRemove(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">
              Move or clone {migration ? migration.app_name : "an app"}
            </h3>
            <p className="text-xs text-muted-foreground">From {nodeName(sourceNodeId)}</p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-muted-foreground hover:bg-accent">
            <XCircle className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto px-6 py-4">
          {migration ? (
            <MigrationProgress
              key={migration.id}
              migration={migration}
              nodeName={nodeName}
              remove={remove}
              onRemove={() => setConfirmRemove(true)}
              retrying={starting}
              retryError={error}
              onReplaceTargetData={() => setConfirmReplace(true)}
            />
          ) : (
            <>
              {/* App selector */}
              <div className="space-y-1.5">
                <label htmlFor="migrate-app" className="text-sm font-medium text-foreground">
                  App
                </label>
                <select
                  id="migrate-app"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.app_name}>
                      {a.app_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Target selector */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">Target node</label>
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
                    const offline = n.status !== "online";
                    return (
                      <button
                        key={n.id}
                        type="button"
                        disabled={offline}
                        onClick={() => setTargetId(n.id)}
                        className={cn(
                          "flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",
                          targetId === n.id && "bg-primary/10 text-primary"
                        )}
                      >
                        <Server className="h-4 w-4 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{n.hostname ?? n.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {offline ? "Offline" : [n.ipLocal, n.arch].filter(Boolean).join(" · ") || "—"}
                          </p>
                        </div>
                        {targetId === n.id && <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />}
                      </button>
                    );
                  })}
                  {filteredTargets.length === 0 && (
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      {targets.length === 0
                        ? "There is no other node you can deploy apps on."
                        : "No nodes match your search"}
                    </p>
                  )}
                </div>
              </div>

              {/* Mode */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-foreground">What to do</label>
                <div className="grid gap-2 sm:grid-cols-2">
                  <ModeOption
                    selected={mode === "clone"}
                    onSelect={() => setMode("clone")}
                    icon={<Copy className="h-4 w-4" />}
                    title="Clone"
                    description="Copy it to the target. It starts again on the source once its data is packed."
                  />
                  <ModeOption
                    selected={mode === "move"}
                    onSelect={() => setMode("move")}
                    icon={<ArrowRightLeft className="h-4 w-4" />}
                    title="Move"
                    description="Copy it to the target and leave it stopped on the source, to remove once you check the copy."
                  />
                </div>
              </div>

              {archMismatch && (
                <p className="flex gap-2 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/10 dark:text-yellow-400">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  The source is {source?.arch} and the target is {target?.arch}. The app only runs there if its
                  images are published for {target?.arch}.
                </p>
              )}

              <div className="space-y-1 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <p>The app is stopped on the source while its volumes are packed, so it is offline for a while.</p>
                <p>
                  Its files, settings and named volumes are copied; images are pulled again on the target. Domains,
                  tunnels, monitors and backups set up for it stay on the source node.
                </p>
              </div>

              {error && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-accent"
          >
            {migration ? "Close" : "Cancel"}
          </button>
          {!migration && (
            <button
              onClick={handleStart}
              disabled={starting || !targetId || !appName}
              className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
              {mode === "move" ? "Move" : "Clone"}
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmReplace}
        onOpenChange={setConfirmReplace}
        title={`Delete the old data on ${migration ? nodeName(migration.target_node_id) : "the target"}?`}
        description={`The volumes a previous install of ${migration?.app_name ?? "the app"} left there are deleted for good, and the migration runs again with the data from ${nodeName(sourceNodeId)}.`}
        confirmLabel="Delete and retry"
        loading={starting}
        onConfirm={handleRetryReplacing}
      />

      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={`Remove ${appName} from ${nodeName(sourceNodeId)}?`}
        description={`Its data now lives on ${migration ? nodeName(migration.target_node_id) : "the target"}. The app and its copy of the data (containers, files and volumes) are deleted from ${nodeName(sourceNodeId)} for good.`}
        confirmLabel="Remove"
        loading={remove.phase === "removing"}
        onConfirm={handleRemoveFromSource}
      />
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

function MigrationProgress({
  migration,
  nodeName,
  remove,
  onRemove,
  retrying,
  retryError,
  onReplaceTargetData,
}: {
  migration: AppMigration;
  nodeName: (nodeId: string) => string;
  remove: RemoveState;
  onRemove: () => void;
  retrying: boolean;
  retryError: string | null;
  onReplaceTargetData: () => void;
}) {
  const current = STEPS.findIndex((s) => s.status === migration.status);
  const failed = migration.status === "failed";
  const completed = migration.status === "completed";

  // The migration only says which step failed; the node's reason is in that step's job.
  const failedJobId = !failed
    ? undefined
    : migration.error?.startsWith("the import")
      ? migration.import_job_id
      : migration.error?.startsWith("the export")
        ? migration.export_job_id
        : undefined;
  const [jobError, setJobError] = useState<string | null>(null);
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
    <div className="space-y-4">
      <p className="text-sm text-foreground">
        {migration.mode === "move" ? "Moving" : "Cloning"} to{" "}
        <span className="font-medium">{nodeName(migration.target_node_id)}</span>
        {migration.archive_size_bytes ? (
          <span className="text-muted-foreground"> · {formatBytes(migration.archive_size_bytes)}</span>
        ) : null}
      </p>

      {!failed && (
        <ol className="space-y-2">
          {STEPS.map((step, i) => {
            const done = completed || i < current;
            const active = i === current;
            return (
              <li key={step.status} className="flex items-center gap-2 text-sm">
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

      {!completed && !failed && (
        <p className="text-xs text-muted-foreground">
          You can close this window: the migration goes on, and the app appears on the target node when it ends.
        </p>
      )}

      {failed && (
        <div className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <p className="font-medium">The migration failed.</p>
          {migration.error && <p className="whitespace-pre-wrap break-words">{migration.error}</p>}
          {jobError && (
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-background/60 p-2 font-mono text-[11px]">
              {jobError}
            </pre>
          )}
          {migration.mode === "move" && (
            <p>AutoHost tries to start the app again on the source; check it is running there.</p>
          )}
        </div>
      )}

      {failed && isLeftoverDataError(jobError) && (
        <div className="space-y-2 rounded-lg border border-border px-3 py-2">
          <p className="text-xs text-muted-foreground">
            {nodeName(migration.target_node_id)} still has the data of a previous install of {migration.app_name}.
            Delete it to bring the data from {nodeName(migration.source_node_id)} instead.
          </p>
          <button
            onClick={onReplaceTargetData}
            disabled={retrying}
            className="flex items-center gap-2 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
          >
            {retrying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            Delete the old data and retry
          </button>
          {retryError && <p className="text-xs text-destructive">{retryError}</p>}
        </div>
      )}

      {migration.warnings.length > 0 && (
        <div className="space-y-1 rounded-lg border border-yellow-300 bg-yellow-50 px-3 py-2 text-xs text-yellow-800 dark:border-yellow-800 dark:bg-yellow-900/10 dark:text-yellow-400">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-3.5 w-3.5" /> Check these on the target
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            {migration.warnings.map((w, i) => (
              <li key={i} className="break-words">
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}

      {completed && (
        <p className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          The app is running on {nodeName(migration.target_node_id)}.
        </p>
      )}

      {completed && migration.mode === "move" && (
        <div className="space-y-2 rounded-lg border border-border px-3 py-2">
          <p className="text-xs text-muted-foreground">
            It is stopped on {nodeName(migration.source_node_id)}. Once the copy works, remove it and its data
            from there.
          </p>
          {remove.phase === "removed" ? (
            <p className="flex items-center gap-2 text-xs text-green-700 dark:text-green-400">
              <CheckCircle2 className="h-4 w-4" /> Removed from {nodeName(migration.source_node_id)}.
            </p>
          ) : (
            <button
              onClick={onRemove}
              disabled={remove.phase === "removing"}
              className="flex items-center gap-2 rounded-lg border border-destructive/40 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
            >
              {remove.phase === "removing" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Remove from {nodeName(migration.source_node_id)}
            </button>
          )}
          {remove.phase === "failed" && <p className="text-xs text-destructive">{remove.error}</p>}
        </div>
      )}
    </div>
  );
}
