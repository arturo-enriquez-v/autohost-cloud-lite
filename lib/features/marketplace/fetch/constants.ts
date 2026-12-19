export const API_MARKETPLACE_ENDPOINTS = {
 MARKETPLACE: {
    APPS: "/v1/marketplace/apps",
    DEPLOY: "/v1/marketplace/apps/deploy",
    BY_NODE: (nodeId: string) => `/v1/marketplace/apps/node/${nodeId}`,
  },
  MIGRATIONS: {
    BY_NODE: (nodeId: string) => `/v1/nodes/${nodeId}/migrations`,
    DETAIL: (nodeId: string, migrationId: string) => `/v1/nodes/${nodeId}/migrations/${migrationId}`,
  },
};

export const CLIENT_API_MARKETPLACE_ENDPOINTS = {
  MARKETPLACE: {
    APPS: "/api/marketplace/apps",
    DEPLOY: "/api/marketplace/apps/deploy",
    BY_NODE: (nodeId: string) => `/api/marketplace/node/${nodeId}`,
  },
  MIGRATIONS: {
    BY_NODE: (nodeId: string) => `/api/nodes/${nodeId}/migrations`,
    DETAIL: (nodeId: string, migrationId: string) =>
      `/api/nodes/${nodeId}/migrations/${encodeURIComponent(migrationId)}`,
  },
};