import { API_ENDPOINTS } from "@/config/constants";
import { backendFetch } from "@/lib/api";
import type { NodeCommandBackendResponse, NodeCommand } from "@/lib/types";

export async function getNodeCommandsBackend(nodeId: string, accessToken: string) {
  return backendFetch(API_ENDPOINTS.NODE_COMMANDS.BY_NODE(nodeId), { method: "GET" }, accessToken);
}

export function mapNodeCommandFromBackend(cmd: NodeCommandBackendResponse): NodeCommand {
  return {
    id: cmd.id,
    nodeId: cmd.node_id,
    name: cmd.name,
    description: cmd.description,
    type: cmd.type,
    scriptPath: cmd.script_path,
    createdAt: cmd.created_at,
  };
}
