// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useEffect, useState } from "react";
import { JobService } from "@/lib/features/nodes/jobs/services/job.service";
import { pollJob } from "@/lib/features/nodes/jobs/pollJob";
import type { Job } from "@/lib/features/nodes/jobs/interfaces/job";

/** A user-defined Docker network of a node, as the `docker.networks.list` job reports it. */
export interface NodeNetwork {
  name: string;
  driver: string;
  internal: boolean;
  /** Names of the containers on it. */
  containers: string[];
}

function parseNetworks(job: Job): NodeNetwork[] {
  try {
    const data: unknown = JSON.parse(job.output);
    if (!Array.isArray(data)) return [];
    return data
      .filter((n): n is Record<string, unknown> => !!n && typeof n === "object" && typeof n.name === "string")
      .map((n) => ({
        name: n.name as string,
        driver: typeof n.driver === "string" ? n.driver : "",
        internal: n.internal === true,
        containers: Array.isArray(n.containers) ? n.containers.filter((c): c is string => typeof c === "string") : [],
      }));
  } catch {
    return [];
  }
}

/** The Docker networks apps use on `nodeId`, asked to its agent. Nothing is asked while `nodeId` is empty. */
export function useNodeNetworks(nodeId: string) {
  const [reloads, setReloads] = useState(0);
  // The answer for one node and reload: anything else is still loading.
  const [answer, setAnswer] = useState<{ key: string; networks: NodeNetwork[]; error: string | null }>({
    key: "",
    networks: [],
    error: null,
  });
  const key = `${nodeId}#${reloads}`;

  useEffect(() => {
    if (!nodeId) return;
    let cancelled = false;
    let stop: (() => void) | null = null;
    const done = (networks: NodeNetwork[], error: string | null) => {
      if (!cancelled) setAnswer({ key, networks, error });
    };
    JobService.dispatchJob(nodeId, "docker.networks.list", "default").then(
      (job) => {
        if (cancelled) return;
        stop = pollJob(job.id, {
          intervalMs: 1000,
          maxAttempts: 30,
          onUpdate: (updated) => {
            if (updated.status === "completed") done(parseNetworks(updated), null);
            else if (updated.status === "failed") done([], "The node could not list its networks. Is its agent up to date?");
            else return false;
            return true;
          },
          onTimeout: () => done([], "The node did not answer. Is it online?"),
        });
      },
      (err: unknown) => done([], err instanceof Error ? err.message : "Could not ask the node for its networks")
    );
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [nodeId, key]);

  const current = answer.key === key;
  return {
    networks: current ? answer.networks : [],
    loading: !!nodeId && !current,
    error: current ? answer.error : null,
    reload: useCallback(() => setReloads((r) => r + 1), []),
  };
}
