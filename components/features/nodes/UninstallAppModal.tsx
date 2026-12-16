// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Trash2, XCircle } from "lucide-react";
import type { MarketplaceApp } from "@/lib/types";
import { JobService } from "@/lib/features/nodes/jobs/services/job.service";
import { pollJob } from "@/lib/features/nodes/jobs/pollJob";

interface UninstallAppModalProps {
  nodeId: string;
  nodeName: string;
  /** Apps installed on the node. */
  apps: MarketplaceApp[];
  onClose: () => void;
  /** Called once an app is uninstalled, to reload the node's apps. */
  onUninstalled: () => void;
}

/**
 * Uninstalls an app installed from the marketplace: its containers, network and files go, and with
 * "delete its data" also the volumes Docker Compose created for it.
 */
export function UninstallAppModal({ nodeId, nodeName, apps, onClose, onUninstalled }: UninstallAppModalProps) {
  const [appName, setAppName] = useState(apps[0]?.app_name ?? "");
  const [deleteVolumes, setDeleteVolumes] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const stopPoll = useRef<(() => void) | null>(null);
  useEffect(() => () => stopPoll.current?.(), []);

  async function handleUninstall() {
    if (!appName) return;
    setRunning(true);
    setError(null);
    try {
      const params: Record<string, unknown> = { app_name: appName };
      if (deleteVolumes) params.delete_volumes = true;
      const job = await JobService.dispatchJob(nodeId, "app.remove", "default", params);
      stopPoll.current = pollJob(job.id, {
        maxAttempts: 150,
        onUpdate: (j) => {
          if (j.status === "completed") {
            setRunning(false);
            setDone(appName);
            onUninstalled();
            return true;
          }
          if (j.status === "failed") {
            setRunning(false);
            setError(j.error || "The app could not be uninstalled.");
            return true;
          }
        },
        onTimeout: () => {
          setRunning(false);
          setError("The node did not answer in time. Check the job in the node's job history.");
        },
      });
    } catch (err) {
      setRunning(false);
      setError(err instanceof Error ? err.message : "Unexpected error");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">Uninstall an app</h3>
            <p className="text-xs text-muted-foreground">From {nodeName}</p>
          </div>
          <button
            onClick={onClose}
            disabled={running}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent disabled:opacity-50"
          >
            <XCircle className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-4">
          {done ? (
            <p className="text-sm text-foreground">
              <span className="font-medium">{done}</span> was uninstalled
              {deleteVolumes ? " with its data." : ". Its volumes are still on the node."}
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                <label htmlFor="uninstall-app" className="text-sm font-medium text-foreground">
                  App
                </label>
                <select
                  id="uninstall-app"
                  value={appName}
                  disabled={running}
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

              <p className="text-xs text-muted-foreground">
                Its containers, network, compose file and settings are deleted from the node.
              </p>

              <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2">
                <input
                  type="checkbox"
                  checked={deleteVolumes}
                  disabled={running}
                  onChange={(e) => setDeleteVolumes(e.target.checked)}
                  className="mt-0.5"
                />
                <span className="text-sm text-foreground">
                  Also delete its data
                  <span className="block text-xs text-muted-foreground">
                    Deletes the app&apos;s volumes. Without this they stay on the node, and installing the app
                    again reuses them.
                  </span>
                </span>
              </label>

              {deleteVolumes && (
                <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  The app&apos;s data is deleted for good. Make sure you have a backup if you need it.
                </p>
              )}

              {error && (
                <p className="whitespace-pre-wrap break-words rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
          <button
            onClick={onClose}
            disabled={running}
            className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-accent disabled:opacity-50"
          >
            {done ? "Close" : "Cancel"}
          </button>
          {!done && (
            <button
              onClick={handleUninstall}
              disabled={running || !appName}
              className="flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50"
            >
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {deleteVolumes ? "Uninstall and delete data" : "Uninstall"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
