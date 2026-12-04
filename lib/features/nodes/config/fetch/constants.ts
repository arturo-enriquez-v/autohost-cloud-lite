export const CLIENT_API_ALERT_ENDPOINTS = {
  NODE_ALERTS: {
    BY_NODE: (nodeId: string) => `/api/nodes/${nodeId}/alerts`,
    TEST: (nodeId: string) => `/api/nodes/${nodeId}/alerts/test`,
  },
} as const;

export const API_ALERT_ENDPOINTS = {
  NODE_ALERTS: {
    BY_NODE: (nodeId: string) => `/v1/node-alerts/${nodeId}`,
    TEST: (nodeId: string) => `/v1/node-alerts/${nodeId}/test`,
  },
} as const;
