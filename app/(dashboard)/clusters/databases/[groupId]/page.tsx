// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { use, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useNodesContext } from "@/lib/context/nodes-context";
import { usePermissions } from "@/lib/features/users/hooks/usePermissions";
import { PERMS } from "@/lib/features/users/permissions";
import { useReplicationGroup } from "@/lib/features/db-replication/hooks/useReplicationGroup";
import { engineLabel, isReplicationRunning, type ReplicationGroup } from "@/lib/features/db-replication/interfaces/group";
import { ReplicationTopology } from "@/components/features/clusters/database/ReplicationTopology";
import { ConnectCard } from "@/components/features/clusters/database/ConnectCard";
import {
  GroupProblems,
  ModeBadge,
  ReplicationActions,
  SetupSteps,
  StatusBadge,
  formatBytes,
  formatLag,
} from "@/components/features/clusters/database/ReplicationParts";

export default function DatabaseClusterPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = use(params);
  const router = useRouter();
  const { group, loading, gone, error, refresh } = useReplicationGroup(groupId);
  const { allNodes } = useNodesContext();
  const { canNode } = usePermissions();
  const nodeName = (id: string) => {
    const n = allNodes.find((node) => node.id === id);
    return n?.hostname || n?.name || id.slice(0, 8);
  };

  // A deleted cluster disappears once both nodes report: go back to the list then.
  const removing = group?.status === "removing";
  useEffect(() => {
    if (gone && removing) router.replace("/clusters?type=databases");
  }, [gone, removing, router]);

  if (loading && !group) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <RefreshCw className="mr-2 h-6 w-6 animate-spin" />
        Loading database cluster...
      </div>
    );
  }
  if (!group || (gone && !removing)) {
    return (
      <div className="py-16 text-center">
        <h2 className="text-xl font-semibold">Database cluster not found</h2>
        {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
        <Link href="/clusters?type=databases" className="mt-2 inline-block text-primary">
          Back to database clusters
        </Link>
      </div>
    );
  }

  const g = group;
  const canManage =
    canNode(g.primary_node_id, PERMS.CONTAINERS_DEPLOY) && canNode(g.replica_node_id, PERMS.CONTAINERS_DEPLOY);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            href="/clusters?type=databases"
            className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to database clusters
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold tracking-tight">{g.primary_container}</h1>
            <StatusBadge status={g.status} />
            <ModeBadge mode={g.mode} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {engineLabel(g)} · created {new Date(g.created_at).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Button variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          {canManage && (
            <ReplicationActions
              group={g}
              nodeName={nodeName}
              onChanged={() => void refresh()}
              // A promoted cluster is forgotten at once; a removal is followed until both nodes report.
              onRemoved={() => g.status === "promoted" && router.replace("/clusters?type=databases")}
            />
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Topology</CardTitle>
          <CardDescription>
            {g.relay && g.status !== "promoted"
              ? `The database does not publish its port, so a gateway on ${nodeName(g.primary_node_id)} lets the replica reach it over the VPN. It holds no data.`
              : g.status === "promoted"
                ? `The replica was promoted: ${g.replica_container} is a read-write database of its own, and both keep running.`
                : `The replica connects straight to the port the database publishes, over the VPN.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ReplicationTopology group={g} nodeName={nodeName} />
          {(g.status === "provisioning" || g.status === "switching") && (
            <SetupSteps step={g.step} switching={g.status === "switching"} />
          )}
          {g.status === "removing" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Removing the replica and the database&apos;s replication
              settings…
            </p>
          )}
          <GroupProblems group={g} />
        </CardContent>
      </Card>

      {g.status !== "failed" && g.status !== "removing" && (
        <ConnectCard group={g} nodeName={nodeName} onChanged={() => void refresh()} />
      )}

      {isReplicationRunning(g.status) && <Health group={g} nodeName={nodeName} />}

      {/* Promoted, the two databases are on their own: the replication settings no longer apply. */}
      {g.status !== "promoted" && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Item label="Mode">
                {g.mode === "sync"
                  ? "Synchronous: every commit waits for the replica"
                  : "Asynchronous: the replica follows a moment behind"}
              </Item>
              <Item label="Most changes kept for the replica">{formatBytes(g.wal_keep_limit_mb * 1024 * 1024)}</Item>
              <Item label="Image">
                <span className="break-all font-mono text-xs">{g.image ?? "—"}</span>
              </Item>
              <Item label="Read-only connections">
                {g.replica_port ? (
                  <span className="font-mono">
                    {allNodes.find((n) => n.id === g.replica_node_id)?.ipVpn ?? "VPN address"}:{g.replica_port}
                  </span>
                ) : (
                  "Not published"
                )}
              </Item>
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Health({ group: g, nodeName }: { group: ReplicationGroup; nodeName: (id: string) => string }) {
  const retainedShare =
    g.retained_bytes !== undefined ? Math.min(100, (g.retained_bytes / (g.wal_keep_limit_mb * 1024 * 1024)) * 100) : 0;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Health</CardTitle>
        <CardDescription>AutoHost asks both nodes every two minutes.</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          <Item label="Replica behind the database">
            {g.lag_seconds !== undefined ? formatLag(g.lag_seconds) : "—"}
          </Item>
          <Item label={`Changes kept on ${nodeName(g.primary_node_id)}`}>
            {g.retained_bytes !== undefined ? formatBytes(g.retained_bytes) : "—"}
            <span className="text-muted-foreground"> of {formatBytes(g.wal_keep_limit_mb * 1024 * 1024)}</span>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded bg-muted">
              <div
                className={retainedShare > 80 ? "h-full bg-destructive" : "h-full bg-primary"}
                style={{ width: `${retainedShare}%` }}
              />
            </div>
          </Item>
          <Item label="Last check">
            {g.last_checked_at ? new Date(g.last_checked_at).toLocaleTimeString() : "Pending"}
          </Item>
        </dl>
      </CardContent>
    </Card>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  );
}
