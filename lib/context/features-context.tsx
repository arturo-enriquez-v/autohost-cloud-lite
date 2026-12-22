// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ServerFeaturesService } from "@/lib/features/server-features/services/features.service";
import type { ExperimentalFeature, ServerFeatures } from "@/lib/features/server-features/interfaces";

interface FeaturesContextValue {
  features: ServerFeatures | null;
  loading: boolean;
}

const FeaturesContext = createContext<FeaturesContextValue>({ features: null, loading: true });

/** Loads once for the dashboard which experimental features the server offers. */
export function FeaturesProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<FeaturesContextValue>({ features: null, loading: true });

  useEffect(() => {
    let cancelled = false;
    ServerFeaturesService.get().then(
      (features) => !cancelled && setValue({ features, loading: false }),
      // Unknown: keep experimental features hidden.
      () => !cancelled && setValue({ features: { experimental: {} }, loading: false })
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return <FeaturesContext.Provider value={value}>{children}</FeaturesContext.Provider>;
}

/** Whether the API runs its own Cloudflare Tunnel; false while it is not known yet. */
export function useServerCloudflareTunnel(): { enabled: boolean; loading: boolean } {
  const { features, loading } = useContext(FeaturesContext);
  return { enabled: features?.server_cloudflare_tunnel === true, loading };
}

/** Whether the server offers an experimental feature; false while it is not known yet. */
export function useExperimental(key: ExperimentalFeature): { enabled: boolean; loading: boolean } {
  const { features, loading } = useContext(FeaturesContext);
  return { enabled: features?.experimental[key] === true, loading };
}
