import { fetchWithAuth } from "@/lib/api/fetch-client";
import { CLIENT_API_ALERT_ENDPOINTS } from "./constants";
import type { NodeAlertConfig } from "../interfaces/node-alert";

export async function fetchNodeAlertConfig(nodeId: string): Promise<NodeAlertConfig | null> {
  const res = await fetchWithAuth(CLIENT_API_ALERT_ENDPOINTS.NODE_ALERTS.BY_NODE(nodeId));
  if (!res.ok) return null;
  return res.json();
}

export async function saveNodeAlertConfig(
  nodeId: string,
  data: Omit<NodeAlertConfig, "id" | "nodeId" | "createdAt" | "updatedAt">
): Promise<NodeAlertConfig> {
  const res = await fetchWithAuth(CLIENT_API_ALERT_ENDPOINTS.NODE_ALERTS.BY_NODE(nodeId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...data, nodeId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to save alert config");
  }
  return res.json();
}

/**
 * Sends a test message with the node's saved Telegram settings, to `chatId` when given. Returns
 * "unsupported" when the API has no such endpoint yet (older APIs).
 */
export async function testNodeAlertConfig(nodeId: string, chatId?: string): Promise<"ok" | "unsupported"> {
  const res = await fetchWithAuth(CLIENT_API_ALERT_ENDPOINTS.NODE_ALERTS.TEST(nodeId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(chatId ? { telegram_chat_id: chatId } : {}),
  });
  if (res.status === 404 || res.status === 405) return "unsupported";
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to send test message");
  }
  return "ok";
}
