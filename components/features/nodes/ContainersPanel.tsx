// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Box, RefreshCw, Activity, AlertTriangle, Terminal, Wifi, WifiOff, ArrowRightLeft, Trash2, Database } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SortableContainersTable, type ContainerNote } from "@/components/features/nodes/SortableContainersTable"
import { MigrateAppModal } from "@/components/features/nodes/MigrateAppModal"
import { UninstallAppModal } from "@/components/features/nodes/UninstallAppModal"
import { isPostgresImage, replicationContainers } from "@/lib/features/db-replication/interfaces/group"
import { useReplicationGroups } from "@/lib/features/db-replication/hooks/useReplicationGroups"
import { useExperimental } from "@/lib/context/features-context"
import { useContainersLive } from "@/lib/features/nodes/containers/hooks/useContainersLive"
import { useNodesContext } from "@/lib/context/nodes-context"
import { usePermissions } from "@/lib/features/users/hooks/usePermissions"
import { PERMS } from "@/lib/features/users/permissions"
import { MarketplaceService } from "@/lib/features/marketplace/services/marketplace.service"
import type { MarketplaceApp } from "@/lib/types"

interface ContainersPanelProps {
  nodeId: string
}

export function ContainersPanel({ nodeId }: ContainersPanelProps) {
  const router = useRouter()
  const {
    containers,
    connected,
    streamError,
    dockerUnavailable,
    actionState,
    reconnect,
    runAction,
  } = useContainersLive(nodeId)

  // Apps installed here from the marketplace can be uninstalled, or moved or cloned to another node the
  // user can deploy on.
  const { allNodes } = useNodesContext()
  const { canNode } = usePermissions()
  const canManageApps = canNode(nodeId, PERMS.CONTAINERS_DEPLOY)
  const canMigrate =
    canManageApps && allNodes.some((n) => n.id !== nodeId && canNode(n.id, PERMS.CONTAINERS_DEPLOY))
  const node = allNodes.find((n) => n.id === nodeId)
  const [apps, setApps] = useState<MarketplaceApp[]>([])
  const [appDialog, setAppDialog] = useState<"migrate" | "uninstall" | null>(null)

  // Running PostgreSQL containers can be replicated to another node. Copying a database is reading it, so the
  // API asks for terminal access on both nodes.
  const postgresContainers = containers
    .filter((c) => c.state === "running" && isPostgresImage(c.image))
    .map((c) => c.name)
  // Containers that replication depends on are marked, and stopping or removing them warns what it breaks.
  const clusters = useExperimental("clusters")
  const { groups: replicationGroups } = useReplicationGroups(nodeId, clusters.enabled)
  const nodeLabel = (id: string) => {
    const n = allNodes.find((x) => x.id === id)
    return n?.hostname || n?.name || id.slice(0, 8)
  }
  const notes = new Map<string, ContainerNote>()
  for (const [name, { role, group: g }] of replicationContainers(replicationGroups, nodeId)) {
    const replicaAt = `${g.replica_container} on ${nodeLabel(g.replica_node_id)}`
    if (role === "proxy") {
      notes.set(name, {
        href: `/clusters/databases/${g.id}`,
        label: `Access point of ${g.switched ? g.replica_container : g.primary_container}'s cluster (no data)`,
        warning: `Apps on this node may reach their database through this proxy, which forwards to the cluster's primary. AutoHost puts it back within a few minutes; to remove it, do it from its database cluster in Clusters.`,
      })
    } else if (role === "relay") {
      notes.set(name, {
        href: `/clusters/databases/${g.id}`,
        label: `Gateway for ${g.primary_container}'s replica (no data)`,
        warning: `This container carries the replication of ${g.primary_container} to ${replicaAt}. Without it the replica stops receiving changes until AutoHost brings it back, within a few minutes. To stop replicating, delete its database cluster in Clusters.`,
      })
    } else if (role === "replica") {
      notes.set(name, {
        href: `/clusters/databases/${g.id}`,
        label: `Replica of ${g.primary_container} on ${nodeLabel(g.primary_node_id)}`,
        warning: `This is the replica of ${g.primary_container} on ${nodeLabel(g.primary_node_id)}: without it the replication is broken, and the primary keeps the changes it did not receive, up to the group's limit. To stop replicating, delete its database cluster in Clusters.`,
      })
    } else {
      notes.set(name, {
        href: `/clusters/databases/${g.id}`,
        label: `Replicated to ${nodeLabel(g.replica_node_id)}`,
        warning: `This database is replicated to ${replicaAt}, which stops receiving changes while it is down.${g.mode === "sync" ? " The group is synchronous: AutoHost switches it to asynchronous if the replica stops answering." : ""} If you are moving away from it, promote the replica first in its database cluster.`,
      })
    }
  }

  const canReplicate =
    clusters.enabled &&
    canNode(nodeId, PERMS.TERMINAL_EXEC) && allNodes.some((n) => n.id !== nodeId && canNode(n.id, PERMS.TERMINAL_EXEC))
  const loadApps = useCallback(() => {
    MarketplaceService.getAppsByNode(nodeId)
      .then((list: MarketplaceApp[]) => setApps(list.filter((a) => a.status !== "installing")))
      .catch(() => setApps([]))
  }, [nodeId])
  useEffect(() => {
    if (canManageApps) loadApps()
  }, [canManageApps, loadApps])

  return (
    <Card className="overflow-hidden">
      <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4 flex flex-row items-center justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Box className="h-5 w-5 shrink-0" />
            Containers
            {containers.length > 0 && (
              <Badge variant="outline" className="text-xs">{containers.length}</Badge>
            )}
            <Badge
              variant="outline"
              className={`text-xs gap-1 ${connected
                ? "bg-green-500/10 text-green-600 border-green-500/30"
                : "bg-muted text-muted-foreground border-border"
              }`}
            >
              {connected ? (
                <><Activity className="h-3 w-3" />Live</>
              ) : (
                <><WifiOff className="h-3 w-3" />Offline</>
              )}
            </Badge>
          </CardTitle>
          <CardDescription className="mt-1 text-xs sm:text-sm">
            {connected
              ? "Real-time · updates via gRPC"
              : streamError ?? "Connecting…"}
          </CardDescription>
        </div>
        <div className="flex shrink-0 gap-2">
          {canReplicate && postgresContainers.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                // Straight to the database when there is only one to pick.
                const query = new URLSearchParams({ node: nodeId })
                if (postgresContainers.length === 1) query.set("container", postgresContainers[0])
                router.push(`/clusters/databases/new?${query}`)
              }}
              className="gap-2"
              title="Keep a live copy of a PostgreSQL container on another node"
            >
              <Database className="h-4 w-4" />
              <span className="hidden sm:inline">Replicate database</span>
            </Button>
          )}
          {canMigrate && apps.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAppDialog("migrate")}
              className="gap-2"
              title="Move or clone an app to another node"
            >
              <ArrowRightLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Move app</span>
            </Button>
          )}
          {canManageApps && apps.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAppDialog("uninstall")}
              className="gap-2"
              title="Uninstall an app installed from the marketplace"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Uninstall app</span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={reconnect}
            disabled={connected || actionState !== null}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="hidden sm:inline">Reconnect</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
        {dockerUnavailable ? (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/5 p-4">
              <AlertTriangle className="h-5 w-5 text-warning mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className="text-sm font-medium">Docker is not accessible on this node.</p>
                <p className="text-sm text-muted-foreground">
                  Either Docker is not installed, or the{" "}
                  <code className="font-mono bg-muted px-1 rounded text-xs">autohost</code> user is not in the{" "}
                  <code className="font-mono bg-muted px-1 rounded text-xs">docker</code> group.
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/50 p-3 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5" />
                Run on the node to fix:
              </p>
              <pre className="text-xs font-mono select-all">{`sudo usermod -aG docker autohost\nnewgrp docker`}</pre>
              <p className="text-xs text-muted-foreground">Then click <strong>Reconnect</strong> to verify.</p>
            </div>
          </div>
        ) : !connected && containers.length === 0 ? (
          <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground text-sm">
            <Wifi className="h-5 w-5" />
            {streamError ?? "Connecting to node…"}
          </div>
        ) : containers.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            No containers found on this node.
          </p>
        ) : (
          <SortableContainersTable
            nodeId={nodeId}
            containers={containers}
            notes={notes}
            actionState={actionState}
            onLog={(name) => router.push(`/node/${nodeId}/logs?container=${encodeURIComponent(name)}`)}
            onAction={runAction}
          />
        )}
      </CardContent>

      {appDialog === "migrate" && (
        <MigrateAppModal
          sourceNodeId={nodeId}
          apps={apps}
          nodes={allNodes}
          canDeployOn={(id) => canNode(id, PERMS.CONTAINERS_DEPLOY)}
          onClose={() => setAppDialog(null)}
          onChanged={loadApps}
        />
      )}
      {appDialog === "uninstall" && (
        <UninstallAppModal
          nodeId={nodeId}
          nodeName={node?.hostname || node?.name || nodeId.slice(0, 8)}
          apps={apps}
          onClose={() => setAppDialog(null)}
          onUninstalled={loadApps}
        />
      )}
    </Card>
  )
}
