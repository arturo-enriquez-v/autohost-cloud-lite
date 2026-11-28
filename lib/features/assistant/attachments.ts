// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import type { ConnectorKind } from "@/lib/features/connectors/interfaces/connector"

/** Something the user points the assistant at from the "/" menu. */
export type AssistantAttachment =
  | { kind: "node"; nodeId: string; nodeName: string }
  | { kind: "container"; nodeId: string; nodeName: string; name: string }
  | { kind: "file"; nodeId: string; nodeName: string; path: string; isDir: boolean }
  | { kind: "connector"; id: string; name: string; connectorKind: ConnectorKind }

export function attachmentKey(a: AssistantAttachment): string {
  switch (a.kind) {
    case "node":
      return `node:${a.nodeId}`
    case "container":
      return `container:${a.nodeId}:${a.name}`
    case "file":
      return `file:${a.nodeId}:${a.path}`
    case "connector":
      return `connector:${a.id}`
  }
}

export function attachmentLabel(a: AssistantAttachment): string {
  switch (a.kind) {
    case "node":
      return a.nodeName
    case "container":
      return `${a.nodeName}/${a.name}`
    case "file":
      return `${a.nodeName}:${a.path}`
    case "connector":
      return a.name
  }
}

export function attachmentTitle(a: AssistantAttachment): string {
  switch (a.kind) {
    case "node":
      return `Node ${a.nodeName}`
    case "container":
      return `Container ${a.name} on ${a.nodeName}`
    case "file":
      return `${a.isDir ? "Folder" : "File"} ${a.path} on ${a.nodeName}`
    case "connector":
      return `Connector ${a.name} (${a.connectorKind})`
  }
}

function describe(a: AssistantAttachment): string {
  const node = (id: string, name: string) => `node ${JSON.stringify(name)} (node_id: ${id})`
  switch (a.kind) {
    case "node":
      return `- ${node(a.nodeId, a.nodeName)}`
    case "container":
      return `- container ${JSON.stringify(a.name)} on ${node(a.nodeId, a.nodeName)}; use list_containers, container_logs or container_action with this node_id and container name`
    case "file":
      return `- ${a.isDir ? "folder" : "file"} ${JSON.stringify(a.path)} on ${node(a.nodeId, a.nodeName)}; use ${a.isDir ? "list_files" : "read_file"}`
    case "connector":
      return `- connector ${JSON.stringify(a.name)} (connector_id: ${a.id}; kind ${a.connectorKind}); use ${a.connectorKind === "action" ? "run_action_connector" : "query_connector"}`
  }
}

/**
 * The message sent to the model: the user's text plus a list of what they attached, with the exact IDs
 * the assistant's tools take, so the model does not have to guess them.
 */
export function withAttachments(text: string, attachments: AssistantAttachment[]): string {
  if (attachments.length === 0) return text
  const body = text.trim() || "Look at what I attached."
  return `${body}\n\n[Attached by the user]\n${attachments.map(describe).join("\n")}`
}

// Recently attached items, shown first in the "/" menu. Kept per browser.
const RECENT_KEY = "autohost.assistant.recent-attachments"
const RECENT_MAX = 5

export function loadRecentAttachments(): AssistantAttachment[] {
  if (typeof window === "undefined") return []
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]")
    return Array.isArray(list) ? (list as AssistantAttachment[]).filter((a) => a && typeof a.kind === "string") : []
  } catch {
    return []
  }
}

export function rememberAttachment(a: AssistantAttachment): void {
  try {
    const key = attachmentKey(a)
    const list = [a, ...loadRecentAttachments().filter((r) => attachmentKey(r) !== key)].slice(0, RECENT_MAX)
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    // storage unavailable: no recents
  }
}
