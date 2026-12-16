// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { Package, Download, CheckCircle2, XCircle, Loader2, ArrowRightLeft } from "lucide-react";
import type { AppCatalogEntry, MarketplaceApp } from "@/lib/types";
import { cn } from "@/lib/utils";

export function categoryLabel(cat: string) {
  const map: Record<string, string> = {
    productivity: "Productivity",
    database: "Database",
    storage: "Storage",
    media: "Media",
    security: "Security",
    monitoring: "Monitoring",
    development: "Development",
    network: "Network",
    dashboard: "Dashboard",
    automation: "Automation",
    finance: "Finance",
    ai: "AI",
    analytics: "Analytics",
  };
  return map[cat] ?? cat;
}

export function statusBadge(status: MarketplaceApp["status"]) {
  const cfg = {
    installing: { label: "Installing", color: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400" },
    running:    { label: "Running",    color: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400" },
    failed:     { label: "Failed",     color: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400" },
  } as const;
  const s = cfg[status] ?? { label: status, color: "bg-muted text-muted-foreground" };
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", s.color)}>{s.label}</span>
  );
}

interface AppCardProps {
  app: AppCatalogEntry;
  installedOn: MarketplaceApp[];
  /** Name to show for a node ID. */
  nodeName: (nodeId: string) => string;
  onInstall: () => void;
  /** Move or clone a running install to another node; without it the action is hidden. */
  onMigrate?: (install: MarketplaceApp) => void;
}

export function AppCard({ app, installedOn, nodeName, onInstall, onMigrate }: AppCardProps) {
  return (
    <div className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Package className="h-5 w-5" />
        </div>
        <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
          {categoryLabel(app.category)}
        </span>
      </div>

      <div className="mt-3 flex-1 space-y-1">
        <h3 className="font-semibold text-foreground">{app.display_name}</h3>
        <p className="text-sm text-muted-foreground line-clamp-2">{app.description}</p>
      </div>

      {installedOn.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Installed on:</p>
          <div className="space-y-1.5">
            {installedOn.map((inst) => (
              <div key={inst.id} className="space-y-1">
                <div className="flex items-center gap-1.5">
                  {inst.status === "running" ? (
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-green-500" />
                  ) : inst.status === "failed" ? (
                    <XCircle className="h-3 w-3 shrink-0 text-destructive" />
                  ) : (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-yellow-500" />
                  )}
                  <span className="truncate text-xs text-foreground">{nodeName(inst.node_id)}</span>
                  {statusBadge(inst.status)}
                  {onMigrate && inst.status === "running" && (
                    <button
                      type="button"
                      onClick={() => onMigrate(inst)}
                      title="Move or clone to another node"
                      aria-label={`Move or clone from ${nodeName(inst.node_id)}`}
                      className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {inst.status === "failed" && inst.error && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-destructive">Why it failed</summary>
                    <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 font-mono text-[11px] text-muted-foreground">
                      {inst.error}
                    </pre>
                  </details>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={onInstall}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
      >
        <Download className="h-4 w-4" />
        Install
      </button>
    </div>
  );
}
