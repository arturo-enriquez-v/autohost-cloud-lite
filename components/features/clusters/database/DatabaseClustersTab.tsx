// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import Link from "next/link";
import { ArrowRight, Database, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useNodesContext } from "@/lib/context/nodes-context";
import { useReplicationGroups } from "@/lib/features/db-replication/hooks/useReplicationGroups";
import { engineLabel, isReplicationRunning, type ReplicationGroup } from "@/lib/features/db-replication/interfaces/group";
import { ReplicationTopology } from "./ReplicationTopology";
import { ModeBadge, StatusBadge, formatLag } from "./ReplicationParts";

/** The user's database clusters: each a PostgreSQL container and its live replica on another node. */
export function DatabaseClustersTab() {
  const { groups, loading, error } = useReplicationGroups();
  const { allNodes } = useNodesContext();
  const nodeName = (id: string) => {
    const n = allNodes.find((node) => node.id === id);
    return n?.hostname || n?.name || id.slice(0, 8);
  };

  if (loading && groups.length === 0) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <RefreshCw className="mr-2 h-6 w-6 animate-spin" />
        Loading database clusters...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      )}

      {groups.length === 0 ? (
        <Card className="border-dashed border-border/80 bg-card/30">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-4 rounded-full bg-primary/10 p-4">
              <Database className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-lg font-semibold">No database clusters yet</h3>
            <p className="mb-6 mt-1 max-w-md text-sm text-muted-foreground">
              Keep a live copy of a PostgreSQL database on another node. If the node with the database fails, promote
              the copy and carry on with it.
            </p>
            <Link href="/clusters/databases/new">
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                Create a database cluster
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {groups.map((g) => (
            <DatabaseClusterCard key={g.id} group={g} nodeName={nodeName} />
          ))}
        </div>
      )}
    </div>
  );
}

function DatabaseClusterCard({ group: g, nodeName }: { group: ReplicationGroup; nodeName: (id: string) => string }) {
  const running = isReplicationRunning(g.status);
  return (
    <Card className="group border-border/60 bg-gradient-to-br from-card/80 via-card/40 to-background transition-all duration-200 hover:border-primary/50">
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          <span className="font-mono">{g.primary_container}</span>
          <StatusBadge status={g.status} />
          <ModeBadge mode={g.mode} />
        </CardTitle>
        <CardDescription className="text-xs">{engineLabel(g)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ReplicationTopology group={g} nodeName={nodeName} compact />
        <p className="text-xs text-muted-foreground">
          {g.status === "provisioning"
            ? "Setting up the replica…"
            : g.status === "switching"
              ? "Switching the roles…"
              : running
                ? g.lag_seconds !== undefined
                  ? `Replica ${formatLag(g.lag_seconds)} behind`
                  : "Waiting for the first check"
                : g.status === "promoted"
                  ? "The replica is a database of its own now."
                  : g.status === "failed"
                    ? g.error ?? "The set-up failed."
                    : "Removing…"}
        </p>
        <Link href={`/clusters/databases/${g.id}`} className="block">
          <Button
            variant="secondary"
            className="w-full justify-between transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
          >
            Manage
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
