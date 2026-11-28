// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronRight, Folder, FolderOpen, Loader2, Plug, Plus, Search, Variable } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/layout/PageHeader"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { useConnectors } from "@/lib/features/connectors/hooks/useConnectors"
import { useProjects } from "@/lib/features/projects/hooks/useProjects"
import type { Connector, ConnectorInput } from "@/lib/features/connectors/interfaces/connector"
import { ConnectorCard } from "./ConnectorCard"
import { ConnectorEditorDialog } from "./ConnectorEditorDialog"
import { ConnectorVariablesDialog } from "./ConnectorVariablesDialog"

const COLLAPSED_KEY = "autohost.connectors.collapsed-folders"

interface FolderNode {
  name: string
  path: string
  connectors: Connector[]
  children: FolderNode[]
}

/** Builds the folder tree; connectors keep the order they come in. */
function buildTree(list: Connector[]): FolderNode {
  const root: FolderNode = { name: "", path: "", connectors: [], children: [] }
  for (const c of list) {
    let node = root
    for (const part of (c.folder ?? "").split("/").filter(Boolean)) {
      const path = node.path ? `${node.path}/${part}` : part
      let child = node.children.find((n) => n.name === part)
      if (!child) {
        child = { name: part, path, connectors: [], children: [] }
        node.children.push(child)
      }
      node = child
    }
    node.connectors.push(c)
  }
  const sort = (n: FolderNode) => {
    n.children.sort((a, b) => a.name.localeCompare(b.name))
    n.children.forEach(sort)
  }
  sort(root)
  return root
}

function countIn(n: FolderNode): number {
  return n.connectors.length + n.children.reduce((sum, c) => sum + countIn(c), 0)
}

interface ConnectorsPanelProps {
  /** Only this project's connectors, and new ones go to it. */
  projectId?: string
  /** Compact header for embedding in another page. */
  embedded?: boolean
}

/**
 * Connectors as a grid of widgets and action buttons. Who can create or edit is decided by the API
 * (connectors:manage on the project); the "New" button is always shown and the API's answer explains a
 * refusal.
 */
export function ConnectorsPanel({ projectId, embedded = false }: ConnectorsPanelProps) {
  const { connectors, isLoading, error, create, update, remove } = useConnectors(projectId)
  const { projects } = useProjects()
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<Connector | null>(null)
  const [deleting, setDeleting] = useState<Connector | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [variablesOpen, setVariablesOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  useEffect(() => {
    try {
      setCollapsed(new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) || "[]") as string[]))
    } catch {
      // ignore
    }
  }, [])

  const toggleFolder = (path: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]))
      return next
    })
  }

  const projectName = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects])
  const sorted = useMemo(
    () =>
      [...connectors].sort(
        (a, b) =>
          (projectName.get(a.project_id) ?? "").localeCompare(projectName.get(b.project_id) ?? "") ||
          a.kind.localeCompare(b.kind) ||
          a.name.localeCompare(b.name)
      ),
    [connectors, projectName]
  )
  const folders = useMemo(
    () => [...new Set(connectors.map((c) => c.folder ?? "").filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [connectors]
  )
  const q = query.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      q
        ? sorted.filter((c) => [c.name, c.description, c.folder ?? "", projectName.get(c.project_id) ?? ""].some((t) => t.toLowerCase().includes(q)))
        : sorted,
    [sorted, q, projectName]
  )
  const tree = useMemo(() => buildTree(filtered), [filtered])

  const card = (c: Connector) => (
    <ConnectorCard
      key={c.id}
      connector={c}
      projectName={projectId ? undefined : projectName.get(c.project_id)}
      onEdit={(conn) => {
        setEditing(conn)
        setEditorOpen(true)
      }}
      onDelete={setDeleting}
    />
  )

  const renderFolder = (n: FolderNode, depth: number) => {
    // While searching every folder is open, so matches are not hidden.
    const open = !!q || !collapsed.has(n.path)
    return (
      <div key={n.path} className={depth > 1 ? "ml-3 border-l pl-3" : undefined}>
        <button
          type="button"
          onClick={() => toggleFolder(n.path)}
          className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left text-sm font-medium hover:bg-accent/50"
        >
          <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
          {open ? <FolderOpen className="h-4 w-4 text-amber-500" /> : <Folder className="h-4 w-4 text-amber-500" />}
          {n.name}
          <span className="font-normal text-muted-foreground">({countIn(n)})</span>
        </button>
        {open && (
          <div className="space-y-3 pb-2 pt-1">
            {n.connectors.length > 0 && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{n.connectors.map(card)}</div>}
            {n.children.map((child) => renderFolder(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  const openNew = () => {
    setEditing(null)
    setEditorOpen(true)
  }

  const save = async (input: ConnectorInput, id?: string) => {
    if (id) await update(id, input)
    else await create(input)
    toast.success(id ? "Connector saved" : "Connector created")
  }

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await remove(deleting.id)
      toast.success("Connector deleted")
      setDeleting(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete connector")
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        {embedded ? (
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <Plug className="h-5 w-5 text-muted-foreground" />
            Connectors <span className="font-normal text-muted-foreground">({connectors.length})</span>
          </h3>
        ) : (
          <PageHeader
            className="w-full"
            icon={Plug}
            title="Connectors"
            description="Requests to external APIs, shared with your projects: widgets that show data and buttons that trigger actions."
            actions={
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setVariablesOpen(true)}>
                  <Variable className="mr-2 h-4 w-4" />
                  Variables
                </Button>
                <Button size="sm" onClick={openNew}>
                  <Plus className="mr-2 h-4 w-4" />
                  New connector
                </Button>
              </div>
            }
          />
        )}
        {embedded && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setVariablesOpen(true)}>
              <Variable className="mr-2 h-4 w-4" />
              Variables
            </Button>
            <Button size="sm" onClick={openNew}>
              <Plus className="mr-2 h-4 w-4" />
              New connector
            </Button>
          </div>
        )}
      </div>

      {connectors.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search connectors or folders" className="pl-8" />
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : sorted.length === 0 ? (
        <div className="rounded-lg border border-dashed py-12 text-center">
          <Plug className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No connectors yet. Create one to show data from an API or to trigger actions from here.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No connector matches “{query}”.</p>
      ) : (
        <div className="space-y-3">
          {tree.connectors.length > 0 && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{tree.connectors.map(card)}</div>}
          {tree.children.map((n) => renderFolder(n, 1))}
        </div>
      )}

      <ConnectorEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        connector={editing}
        projects={projects}
        projectId={projectId}
        folders={folders}
        onSave={save}
      />
      <ConnectorVariablesDialog open={variablesOpen} onOpenChange={setVariablesOpen} projects={projects} projectId={projectId} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.name}"?`}
        description="The connector, its stored credentials and its run history are deleted. This cannot be undone."
        confirmLabel="Delete"
        loading={deleteBusy}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
