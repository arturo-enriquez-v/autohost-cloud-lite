// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useCallback, useEffect, useState } from "react";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";
import type { Node } from "@/lib/types";
import { NodesService } from "@/lib/features/nodes/nodes/services/nodes.service";
import { MarketplaceService } from "../services/marketplace.service";
import type { AppCatalogEntry, DeployAppResponse, MarketplaceApp } from "../interfaces/marketplace";

/** Installed apps of every node; a node that fails to answer is skipped. */
async function fetchInstalled(nodes: Node[]): Promise<MarketplaceApp[]> {
    const perNode = await Promise.all(
        nodes.map(async (node) => {
            try {
                return (await MarketplaceService.getAppsByNode(node.id)) as MarketplaceApp[];
            } catch {
                return [];
            }
        }),
    );
    return perNode.flat();
}

/** How often the installed apps are refreshed while an install is in progress. */
const INSTALL_POLL_MS = 5000;

export function useMarketplace() {
    const [apps, setApps] = useState<AppCatalogEntry[]>([]);
    const [nodes, setNodes] = useState<Node[]>([]);
    const [installed, setInstalled] = useState<MarketplaceApp[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedApp, setSelectedApp] = useState<AppCatalogEntry | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);

    const load = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const [appsData, nodesData] = await Promise.all([
                MarketplaceService.getApps() as Promise<AppCatalogEntry[]>,
                NodesService.getNodesWithMetrics(),
            ]);

            setApps(appsData);
            setNodes(nodesData);
            setInstalled(await fetchInstalled(nodesData));
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unexpected error");
        } finally {
            setIsLoading(false);
        }
    }, []);

    const deploy = useCallback(
        async (
            nodeId: string,
            appName: string,
            envVars: Record<string, string>,
            devices: string[] = [],
        ): Promise<DeployAppResponse> => {
            return MarketplaceService.deployApp(nodeId, appName, envVars, devices);
        },
        [],
    );

    function handleDeploySuccess() {
        const name = selectedApp?.display_name ?? "The app";
        setSelectedApp(null);
        setSuccessMsg(`${name} is being installed. Its status and any error show on its card.`);
        fetchInstalled(nodes).then(setInstalled);
        setTimeout(() => setSuccessMsg(null), 8000);
    }

    const refreshInstalled = useCallback(() => {
        fetchInstalled(nodes).then(setInstalled);
    }, [nodes]);

    useEffect(() => {
        load();
    }, [load]);

    // Refresh while an install runs, so the card shows when it finishes or why it failed.
    const installing = installed.some((i) => i.status === "installing");
    // With the event stream connected, the install's job result arrives as an event: no polling then.
    const eventsConnected = useEventsConnected();
    useVisibleInterval(() => {
        fetchInstalled(nodes).then(setInstalled);
    }, installing && !eventsConnected ? INSTALL_POLL_MS : null);
    useAppEvents((e) => {
        const relevant =
            (e.type === "job.updated" && e.data.command_type === "install_app") ||
            // A migration that ends adds the app on its target.
            (e.type === "app_migration.updated" && (e.data.status === "completed" || e.data.status === "failed")) ||
            (e.type === "resync" && installing);
        if (relevant) fetchInstalled(nodes).then(setInstalled);
    });

    return {
        apps,
        nodes,
        installed,
        isLoading,
        error,
        selectedApp,
        setSelectedApp,
        successMsg,
        load,
        refreshInstalled,
        deploy,
        handleDeploySuccess,
    };
}