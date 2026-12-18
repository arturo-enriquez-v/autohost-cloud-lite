// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import Link from "next/link";
import { ArrowRight, Database, Network } from "lucide-react";
import { cn } from "@/lib/utils";
import { isReplicationRunning, type ReplicationGroup } from "@/lib/features/db-replication/interfaces/group";
import { STATUS_STYLE } from "./ReplicationParts";

/**
 * The cluster as boxes: the primary, the gateway on its node when it needs one, and the replica. `compact`
 * is for cards in a list.
 */
export function ReplicationTopology({
  group: g,
  nodeName,
  compact = false,
}: {
  group: ReplicationGroup;
  nodeName: (id: string) => string;
  compact?: boolean;
}) {
  const linked = isReplicationRunning(g.status) && g.status !== "broken";
  const promoted = g.status === "promoted";
  // A solid line while the replica follows the primary, dashed otherwise.
  const line = linked
    ? cn("h-0.5 min-w-4 flex-1 rounded", STATUS_STYLE[g.status].dot)
    : "min-w-4 flex-1 border-t-2 border-dashed border-border";

  return (
    <div className="flex items-center gap-2">
      <Box
        compact={compact}
        role={promoted ? "Former primary" : "Primary"}
        container={g.primary_container}
        nodeId={g.primary_node_id}
        nodeName={nodeName}
        detail={g.primary_port && !g.relay ? `port ${g.primary_port}` : undefined}
      />
      <div className={line} />
      {g.relay && !promoted && (
        <>
          <div
            className="flex shrink-0 flex-col items-center rounded-md border border-dashed border-border px-2 py-1 text-[11px] text-muted-foreground"
            title={`${g.relay}: forwards replication connections to ${g.primary_container}. It holds no data.`}
          >
            <Network className="h-3.5 w-3.5" />
            Gateway
            {!compact && g.primary_port && <span className="font-mono">:{g.primary_port}</span>}
          </div>
          <div className={line} />
        </>
      )}
      {!compact && <ArrowRight className={cn("h-4 w-4 shrink-0", linked ? "text-foreground" : "text-muted-foreground")} />}
      <Box
        compact={compact}
        role={promoted ? "Promoted" : "Replica"}
        container={g.replica_container}
        nodeId={g.replica_node_id}
        nodeName={nodeName}
        detail={g.replica_port ? `read-only on port ${g.replica_port}` : undefined}
      />
    </div>
  );
}

function Box({
  role,
  container,
  nodeId,
  nodeName,
  detail,
  compact,
}: {
  role: string;
  container: string;
  nodeId: string;
  nodeName: (id: string) => string;
  detail?: string;
  compact: boolean;
}) {
  return (
    <div className={cn("min-w-0 shrink rounded-lg border border-border bg-muted/30", compact ? "px-2 py-1.5" : "px-3 py-2")}>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{role}</p>
      <p className="flex items-center gap-1.5 truncate font-mono text-sm font-medium text-foreground">
        <Database className="h-3.5 w-3.5 shrink-0" />
        {container}
      </p>
      {compact ? (
        <p className="truncate text-xs text-muted-foreground">{nodeName(nodeId)}</p>
      ) : (
        <Link href={`/node/${nodeId}`} className="block truncate text-xs text-muted-foreground hover:text-foreground hover:underline">
          {nodeName(nodeId)}
        </Link>
      )}
      {!compact && detail && <p className="truncate text-xs text-muted-foreground">{detail}</p>}
    </div>
  );
}
