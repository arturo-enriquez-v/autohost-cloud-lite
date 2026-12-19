// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { ArrowLeft, ArrowUp, Box, ChevronRight, Clock, File, Folder, FolderOpen, Layers, Loader2, Paperclip, Plug, Server } from "lucide-react"
import { cn } from "@/lib/utils"
import { useNodesContext } from "@/lib/context/nodes-context"
import { ConnectorsService } from "@/lib/features/connectors/services/connectors.service"
import type { Connector, ConnectorGroup } from "@/lib/features/connectors/interfaces/connector"
import { fetchContainers } from "@/lib/features/nodes/api"
import type { DockerContainer } from "@/lib/features/nodes/types"
import { attachmentLabel, loadRecentAttachments, type AssistantAttachment } from "@/lib/features/assistant/attachments"
import { joinPath, parentDir } from "@/lib/utils/file-paths"

/** The icon of an attachment, shared by the menu and the chips. */
export function AttachmentIcon({ a, className }: { a: AssistantAttachment; className?: string }) {
  const cls = cn("h-3.5 w-3.5 shrink-0", className)
  switch (a.kind) {
    case "node":
      return <Server className={cls} />
    case "container":
      return <Box className={cn(cls, "text-[#70AEFF]")} />
    case "file":
      return a.isDir ? <Folder className={cn(cls, "text-amber-500")} /> : <File className={cls} />
    case "connector":
      return <Plug className={cn(cls, a.connectorKind === "action" ? "text-amber-500" : "text-[#70AEFF]")} />
  }
}

interface FileEntry {
  name: string
  path: string
  is_dir: boolean
}

/** What choosing a node leads to. */
type NodePurpose = "node" | "containers" | "files"

type Step =
  | { step: "root" }
  | { step: "nodes"; purpose: NodePurpose }
  | { step: "containers"; nodeId: string; nodeName: string }
  | { step: "files"; nodeId: string; nodeName: string; dir: string }
  /** groupId "" lists the groups and the connectors without one. */
  | { step: "connectors"; groupId: string; groupName: string }

interface Item {
  key: string
  label: string
  icon: ReactNode
  hint?: string
  disabled?: boolean
  /** Filtered by the text typed after "/"; fixed items (back, attach this folder) always show. */
  fixed?: boolean
  /** Opens another list instead of attaching. */
  drills?: boolean
  select: () => void
}

export interface ContextPickerHandle {
  /** Handles a key pressed in the textarea; true when the picker used it. */
  handleKey: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean
}

interface ContextPickerProps {
  /** Text typed after "/": filters the current list. */
  query: string
  /** Clears the text after "/" (when moving to another list). */
  onClearQuery: () => void
  onPick: (a: AssistantAttachment) => void
  onClose: () => void
}

const NODE_STEP_TITLE: Record<NodePurpose, string> = {
  node: "Choose a node to attach",
  containers: "Choose the container's node",
  files: "Choose the node with the files",
}

const STATE_DOT: Record<string, string> = {
  running: "bg-emerald-500",
  restarting: "bg-amber-500",
  paused: "bg-amber-500",
}

/**
 * The menu opened by typing "/" in the assistant: pick a node, a container, a file or folder of a node,
 * or a connector, to point the assistant at. Arrows move, Enter picks or opens, Backspace on an empty
 * query goes back.
 */
export const ContextPicker = forwardRef<ContextPickerHandle, ContextPickerProps>(function ContextPicker(
  { query, onClearQuery, onPick, onClose },
  ref
) {
  const { allNodes } = useNodesContext()
  const [step, setStep] = useState<Step>({ step: "root" })
  const [recent] = useState<AssistantAttachment[]>(() => loadRecentAttachments())
  const [entries, setEntries] = useState<FileEntry[]>([])
  const [containers, setContainers] = useState<DockerContainer[]>([])
  const [connectors, setConnectors] = useState<Connector[] | null>(null)
  const [groups, setGroups] = useState<ConnectorGroup[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)

  const go = useCallback(
    (next: Step) => {
      setStep(next)
      setError(null)
      onClearQuery()
    },
    [onClearQuery]
  )

  // Load the folder, the containers or the connectors when entering their step.
  const loadKey =
    step.step === "files" ? `files:${step.nodeId}:${step.dir}` : step.step === "containers" ? `containers:${step.nodeId}` : step.step
  useEffect(() => {
    let cancelled = false
    const run = async (load: () => Promise<void>, fallback: string) => {
      setLoading(true)
      try {
        await load()
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : fallback)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    if (step.step === "files") {
      setEntries([])
      run(async () => {
        const res = await fetch(`/api/nodes/${step.nodeId}/files?path=${encodeURIComponent(step.dir)}`, { credentials: "include" })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || `Could not list ${step.dir}`)
        const list: FileEntry[] = Array.isArray(data.entries) ? data.entries : []
        // Folders first, then files, each alphabetically.
        if (!cancelled) setEntries([...list].sort((a, b) => Number(b.is_dir) - Number(a.is_dir) || a.name.localeCompare(b.name)))
      }, "Could not list the folder")
    } else if (step.step === "containers") {
      setContainers([])
      run(async () => {
        const list = await fetchContainers(step.nodeId)
        // Running ones first.
        if (!cancelled) {
          setContainers([...list].sort((a, b) => Number(b.state === "running") - Number(a.state === "running") || a.name.localeCompare(b.name)))
        }
      }, "Could not list the containers")
    } else if (step.step === "connectors" && !connectors) {
      run(async () => {
        // Without groups (an older API) the connectors are still listed.
        const [list, groupList] = await Promise.all([ConnectorsService.list(), ConnectorsService.groups().catch(() => [])])
        if (!cancelled) {
          setConnectors(list)
          setGroups([...groupList].sort((a, b) => a.name.localeCompare(b.name)))
        }
      }, "Could not load the connectors")
    }
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey])

  const back = useCallback(() => {
    if (step.step === "files" && step.dir !== "/") go({ ...step, dir: parentDir(step.dir) })
    else if (step.step === "files") go({ step: "nodes", purpose: "files" })
    else if (step.step === "containers") go({ step: "nodes", purpose: "containers" })
    else if (step.step === "connectors" && step.groupId) go({ step: "connectors", groupId: "", groupName: "" })
    else go({ step: "root" })
  }, [step, go])

  const items: Item[] = useMemo(() => {
    const backItem: Item = { key: "..", label: "Back", icon: <ArrowLeft className="h-3.5 w-3.5" />, fixed: true, select: back }
    let all: Item[] = []
    switch (step.step) {
      case "root":
        all = [
          ...recent.map<Item>((a) => ({
            key: `recent:${JSON.stringify(a)}`,
            label: attachmentLabel(a),
            hint: "recent",
            icon: (
              <span className="relative">
                <AttachmentIcon a={a} />
                <Clock className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-popover text-muted-foreground" />
              </span>
            ),
            select: () => onPick(a),
          })),
          {
            key: "files",
            label: "File or folder",
            hint: "of a node",
            icon: <Folder className="h-3.5 w-3.5 text-amber-500" />,
            drills: true,
            select: () => go({ step: "nodes", purpose: "files" }),
          },
          {
            key: "containers",
            label: "Container",
            hint: "of a node",
            icon: <Box className="h-3.5 w-3.5 text-[#70AEFF]" />,
            drills: true,
            select: () => go({ step: "nodes", purpose: "containers" }),
          },
          {
            key: "nodes",
            label: "Node",
            icon: <Server className="h-3.5 w-3.5 text-[#70AEFF]" />,
            drills: true,
            select: () => go({ step: "nodes", purpose: "node" }),
          },
          {
            key: "connectors",
            label: "Connector",
            hint: "external API",
            icon: <Plug className="h-3.5 w-3.5 text-[#70AEFF]" />,
            drills: true,
            select: () => go({ step: "connectors", groupId: "", groupName: "" }),
          },
        ]
        break
      case "nodes": {
        const { purpose } = step
        all = [
          backItem,
          ...[...allNodes]
            .sort((a, b) => Number(b.status === "online") - Number(a.status === "online") || a.name.localeCompare(b.name))
            .map<Item>((n) => {
              const online = n.status === "online"
              // Files and containers are read from the node itself; a node is attached even when offline.
              const disabled = purpose !== "node" && !online
              return {
                key: n.id,
                label: n.name,
                hint: online ? undefined : "offline",
                disabled,
                drills: purpose !== "node",
                icon: (
                  <span className="relative">
                    <Server className="h-3.5 w-3.5" />
                    <span
                      className={cn(
                        "absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full",
                        online ? "bg-emerald-500" : "bg-muted-foreground"
                      )}
                    />
                  </span>
                ),
                select: () => {
                  if (purpose === "node") onPick({ kind: "node", nodeId: n.id, nodeName: n.name })
                  else if (purpose === "containers") go({ step: "containers", nodeId: n.id, nodeName: n.name })
                  else go({ step: "files", nodeId: n.id, nodeName: n.name, dir: "/" })
                },
              }
            }),
        ]
        break
      }
      case "containers": {
        const { nodeId, nodeName } = step
        all = [
          backItem,
          ...containers.map<Item>((c) => ({
            key: c.id || c.name,
            label: c.name,
            hint: c.state,
            icon: (
              <span className="relative">
                <Box className="h-3.5 w-3.5" />
                <span
                  className={cn("absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full", STATE_DOT[c.state] ?? "bg-muted-foreground")}
                />
              </span>
            ),
            select: () => onPick({ kind: "container", nodeId, nodeName, name: c.name }),
          })),
        ]
        break
      }
      case "files": {
        const { nodeId, nodeName, dir } = step
        all = [
          dir === "/" ? backItem : { ...backItem, label: "Parent folder", icon: <ArrowUp className="h-3.5 w-3.5" /> },
          {
            key: "attach-dir",
            label: dir === "/" ? "Attach the whole shared folder" : "Attach this folder",
            hint: dir,
            fixed: true,
            icon: <Paperclip className="h-3.5 w-3.5 text-[#70AEFF]" />,
            select: () => onPick({ kind: "file", nodeId, nodeName, path: dir, isDir: true }),
          },
          ...entries.map<Item>((e) => {
            const path = e.path || joinPath(dir, e.name)
            return e.is_dir
              ? {
                  key: path,
                  label: e.name,
                  icon: <Folder className="h-3.5 w-3.5 text-amber-500" />,
                  drills: true,
                  select: () => go({ ...step, dir: path }),
                }
              : {
                  key: path,
                  label: e.name,
                  icon: <File className="h-3.5 w-3.5" />,
                  select: () => onPick({ kind: "file", nodeId, nodeName, path, isDir: false }),
                }
          }),
        ]
        break
      }
      case "connectors": {
        const groupName = new Map(groups.map((g) => [g.id, g.name]))
        const connectorItem = (c: Connector, showGroup: boolean): Item => ({
          key: c.id,
          label: c.name,
          hint: showGroup && groupName.has(c.group_id) ? `${groupName.get(c.group_id)} · ${c.kind}` : c.kind,
          icon: <AttachmentIcon a={{ kind: "connector", id: c.id, name: c.name, connectorKind: c.kind }} />,
          select: () => onPick({ kind: "connector", id: c.id, name: c.name, connectorKind: c.kind }),
        })
        const list = connectors ?? []
        if (query.trim()) {
          // Searching looks in every group.
          all = [backItem, ...list.map((c) => connectorItem(c, true))]
          break
        }
        if (step.groupId) {
          all = [backItem, ...list.filter((c) => c.group_id === step.groupId).map((c) => connectorItem(c, false))]
          break
        }
        all = [
          backItem,
          ...groups.map<Item>((g) => ({
            key: `group:${g.id}`,
            label: g.name,
            icon: <Layers className="h-3.5 w-3.5 text-[#70AEFF]" />,
            drills: true,
            select: () => go({ step: "connectors", groupId: g.id, groupName: g.name }),
          })),
          ...list.filter((c) => !groupName.has(c.group_id)).map((c) => connectorItem(c, false)),
        ]
        break
      }
    }
    const q = query.trim().toLowerCase()
    if (!q) return all
    return all.filter((i) => i.fixed || i.label.toLowerCase().includes(q))
  }, [step, recent, allNodes, containers, entries, connectors, groups, query, back, go, onPick])

  const selectable = items.filter((i) => !i.disabled)
  // Highlight the first real choice rather than "Back".
  useEffect(() => {
    const first = selectable.findIndex((i) => !i.fixed)
    setActive(first >= 0 ? first : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, query, entries, containers, connectors])

  useEffect(() => {
    listRef.current?.querySelector(`[data-active="true"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  // At the first level, a "/" followed by text that matches nothing is just text: no menu.
  const hidden = step.step === "root" && selectable.length === 0

  useImperativeHandle(
    ref,
    () => ({
      handleKey: (e) => {
        if (e.key === "Escape") {
          e.preventDefault()
          onClose()
          return true
        }
        if (hidden) return false
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault()
          if (selectable.length) {
            const d = e.key === "ArrowDown" ? 1 : -1
            setActive((a) => (a + d + selectable.length) % selectable.length)
          }
          return true
        }
        if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
          e.preventDefault()
          selectable[active]?.select()
          return true
        }
        if (e.key === "Backspace" && query === "" && step.step !== "root") {
          e.preventDefault()
          back()
          return true
        }
        return false
      },
    }),
    [hidden, selectable, active, query, step.step, back, onClose]
  )

  if (hidden) return null

  let title: string
  switch (step.step) {
    case "root":
      title = "Attach"
      break
    case "nodes":
      title = NODE_STEP_TITLE[step.purpose]
      break
    case "containers":
      title = `Containers of ${step.nodeName}`
      break
    case "files":
      title = `${step.nodeName}:${step.dir}`
      break
    case "connectors":
      title = step.groupId ? `Connectors / ${step.groupName}` : "Choose a connector"
      break
  }

  const emptyText: Record<Exclude<Step["step"], "root">, string> = {
    nodes: "No nodes",
    containers: "No containers",
    files: "Empty folder",
    connectors: "No connectors",
  }

  return (
    <div className="absolute inset-x-2 bottom-full z-20 mb-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg">
      <div className="flex items-center gap-1.5 border-b px-2 py-1 text-[11px] text-muted-foreground">
        {step.step === "files" ? <FolderOpen className="h-3 w-3" /> : <Paperclip className="h-3 w-3" />}
        <span className="min-w-0 flex-1 truncate font-mono">{title}</span>
        {query && <span className="truncate font-mono">filter: {query}</span>}
      </div>
      <div ref={listRef} className="max-h-64 overflow-y-auto py-1">
        {items.map((item, i) => {
          const idx = selectable.indexOf(item)
          const isActive = idx === active && !item.disabled
          // A line between the recent items and the categories.
          const divider = step.step === "root" && i > 0 && items[i - 1].hint === "recent" && item.hint !== "recent"
          return (
            <div key={item.key}>
              {divider && <div className="my-1 border-t" />}
              <button
                type="button"
                disabled={item.disabled}
                data-active={isActive}
                // Keep the focus in the textarea.
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => idx >= 0 && setActive(idx)}
                onClick={item.select}
                className={cn(
                  "flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs",
                  isActive && "bg-accent text-accent-foreground",
                  item.disabled && "cursor-not-allowed opacity-50"
                )}
              >
                <span className="flex w-4 shrink-0 justify-center">{item.icon}</span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.hint && <span className="shrink-0 truncate font-mono text-[10px] text-muted-foreground">{item.hint}</span>}
                {item.drills && <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />}
              </button>
            </div>
          )
        })}
        {loading && (
          <p className="flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading…
          </p>
        )}
        {error && <p className="px-2 py-1.5 text-xs text-destructive">{error}</p>}
        {!loading && !error && step.step !== "root" && items.every((i) => i.fixed) && (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">{query ? "No matches" : emptyText[step.step]}</p>
        )}
      </div>
      <div className="border-t px-2 py-1 text-[10px] text-muted-foreground">↑↓ move · Enter pick · ⌫ back · Esc close</div>
    </div>
  )
})
