import { API_ENDPOINTS } from "@/config/constants";
import { backendFetch } from "@/lib/api";

export async function getMarketplaceAppsBackend(accessToken: string) {
  return backendFetch(API_ENDPOINTS.MARKETPLACE.APPS, { method: "GET" }, accessToken);
}

/** Installs an app; `devices` are host device mappings for the app's main container. */
export async function deployMarketplaceAppBackend(
  nodeId: string,
  appName: string,
  envVars: Record<string, string>,
  devices: string[],
  accessToken: string
) {
  return backendFetch(
    API_ENDPOINTS.MARKETPLACE.DEPLOY,
    {
      method: "POST",
      body: JSON.stringify({
        node_id: nodeId,
        app_name: appName,
        env_vars: envVars,
        ...(devices.length > 0 && { devices }),
      }),
    },
    accessToken
  );
}

export async function getNodeMarketplaceAppsBackend(nodeId: string, accessToken: string) {
  return backendFetch(
    API_ENDPOINTS.MARKETPLACE.BY_NODE(nodeId),
    { method: "GET" },
    accessToken
  );
}
