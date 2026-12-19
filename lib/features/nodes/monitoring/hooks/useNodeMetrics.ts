"use client";

import { useState, useEffect, useCallback } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import type { NodeMetricHistoryPoint, MetricRange } from "../../types";
import { METRIC_RANGE_CONFIG } from "../../types";
import { fetchNodeMetricsHistory } from "../../api";

export type { MetricRange } from "../../types";

export function useNodeMetrics(nodeId: string, range: MetricRange = "7d") {
  const [points, setPoints] = useState<NodeMetricHistoryPoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchMetrics = useCallback(async () => {
    try {
      const data = await fetchNodeMetricsHistory(nodeId, range);
      setPoints(data);
      setError(null);
      setLastUpdated(new Date());
    } catch (err) {
      console.error("[useNodeMetrics] fetch error:", err);
      setError("Failed to load metrics");
    } finally {
      setIsLoading(false);
    }
  }, [nodeId, range]);

  useEffect(() => {
    setIsLoading(true);
    fetchMetrics();
  }, [fetchMetrics]);
  useVisibleInterval(fetchMetrics, METRIC_RANGE_CONFIG[range].refreshMs);

  return { points, isLoading, error, lastUpdated, refresh: fetchMetrics, rangeConfig: METRIC_RANGE_CONFIG };
}
