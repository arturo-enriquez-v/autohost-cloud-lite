import { backendFetch } from "@/lib/api";
import { API_ALERT_ENDPOINTS } from "./constants";
import type { NodeAlertConfig, NodeAlertConfigBackendResponse } from "../interfaces/node-alert";

export async function getNodeAlertConfigBackend(nodeId: string, accessToken: string) {
  return backendFetch(
    API_ALERT_ENDPOINTS.NODE_ALERTS.BY_NODE(nodeId),
    { method: "GET" },
    accessToken
  );
}

export async function upsertNodeAlertConfigBackend(
  nodeId: string,
  data: Omit<NodeAlertConfig, "id" | "nodeId" | "createdAt" | "updatedAt">,
  accessToken: string
) {
  return backendFetch(
    API_ALERT_ENDPOINTS.NODE_ALERTS.BY_NODE(nodeId),
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        telegram_bot_id: data.telegramBotId,
        telegram_bot_token: data.telegramBotToken,
        telegram_chat_id: data.telegramChatId,
        cpu_threshold: data.cpuThreshold,
        ram_threshold: data.ramThreshold,
        disk_threshold: data.diskThreshold,
        alert_on_offline: data.alertOnOffline,
        alert_on_backup_failure: data.alertOnBackupFailure,
      }),
    },
    accessToken
  );
}

/** Sends a test message with the node's saved Telegram settings (optionally to another chat). */
export async function testNodeAlertConfigBackend(nodeId: string, chatId: string | undefined, accessToken: string) {
  return backendFetch(
    API_ALERT_ENDPOINTS.NODE_ALERTS.TEST(nodeId),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(chatId ? { telegram_chat_id: chatId } : {}),
    },
    accessToken
  );
}

export function mapNodeAlertFromBackend(r: NodeAlertConfigBackendResponse): NodeAlertConfig {
  return {
    id: r.id,
    nodeId: r.node_id,
    telegramBotId: r.telegram_bot_id ?? null,
    telegramBotToken: "", // form field for a new token: the API never returns the saved one
    telegramBotTokenHint: r.telegram_bot_token_hint ?? "",
    telegramChatId: r.telegram_chat_id ?? "",
    cpuThreshold: r.cpu_threshold ?? null,
    ramThreshold: r.ram_threshold ?? null,
    diskThreshold: r.disk_threshold ?? null,
    alertOnOffline: r.alert_on_offline ?? false,
    alertOnBackupFailure: r.alert_on_backup_failure,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
