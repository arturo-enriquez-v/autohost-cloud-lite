"use client";

import { useState, useEffect, useCallback } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import type { ContainerMetricHistoryPoint, MetricRange } from "@/lib/features/nodes/types";
import { METRIC_RANGE_CONFIG } from "@/lib/features/nodes/types";
import { fetchContainerMetricsHistory } from "@/lib/features/nodes/api";

export function useContainerMetrics(
  nodeId: string,
  containerNameOrId: string,
  range: MetricRange = "7d",
  enabled: boolean = true
) {
  const [points, setPoints] = useState<ContainerMetricHistoryPoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchMetrics = useCallback(async () => {
    if (!nodeId || !containerNameOrId || !enabled) return;
    try {
      const data = await fetchContainerMetricsHistory(nodeId, containerNameOrId, range);
      setPoints(data);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      console.error("[useContainerMetrics] fetch error:", err);
      setError("Failed to load container metrics");
    } finally {
      setIsLoading(false);
    }
  }, [nodeId, containerNameOrId, range, enabled]);

  const active = enabled && Boolean(nodeId) && Boolean(containerNameOrId);
  useEffect(() => {
    if (!active) return;
    setIsLoading(true);
    fetchMetrics();
  }, [fetchMetrics, active]);
  useVisibleInterval(fetchMetrics, active ? METRIC_RANGE_CONFIG[range].refreshMs : null);

  return { points, isLoading, error, lastUpdated, refresh: fetchMetrics, rangeConfig: METRIC_RANGE_CONFIG };
}
