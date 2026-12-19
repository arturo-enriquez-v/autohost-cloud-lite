// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import Link from "next/link";
import { FlaskConical, RefreshCw } from "lucide-react";
import { useExperimental } from "@/lib/context/features-context";

/** Clusters are experimental: shown only when the server enables them, and marked as such. */
export default function ClustersLayout({ children }: { children: React.ReactNode }) {
  const { enabled, loading } = useExperimental("clusters");

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
        Loading…
      </div>
    );
  }
  if (!enabled) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <FlaskConical className="mx-auto h-10 w-10 text-muted-foreground" />
        <h2 className="mt-3 text-xl font-semibold">Clusters are not available on this server</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Clusters are experimental. The server&apos;s operator can turn them on with{" "}
          <span className="font-mono">EXPERIMENTAL_FEATURES=clusters</span>.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-primary">
          Back to the dashboard
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-700 dark:text-amber-400">
        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Clusters are experimental: they may change or have rough edges. Keep a backup of anything important before
          relying on them.
        </p>
      </div>
      {children}
    </div>
  );
}
