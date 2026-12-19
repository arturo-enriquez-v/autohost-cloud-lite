// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronRight, FolderPlus, KeyRound, Layers, Loader2, Pencil, Plug, Plus, Search, Trash2, Variable } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/layout/PageHeader"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { useConnectors } from "@/lib/features/connectors/hooks/useConnectors"
import { useConnectorGroups } from "@/lib/features/connectors/hooks/useConnectorGroups"
import type { Connector, ConnectorGroup, ConnectorGroupInput, ConnectorInput } from "@/lib/features/connectors/interfaces/connector"
import { ConnectorCard } from "./ConnectorCard"
import { ConnectorEditorDialog } from "./ConnectorEditorDialog"
import { ConnectorGroupDialog } from "./ConnectorGroupDialog"
import { ConnectorVariablesDialog } from "./ConnectorVariablesDialog"

const COLLAPSED_KEY = "autohost.connectors.collapsed-groups"
// Collapse key of the connectors without a group.
const UNGROUPED = "__ungrouped__"

const byKindAndName = (a: Connector, b: Connector) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)

/**
 * The user's connectors, grouped by the API they talk to ("WhatsApp" and its methods). Queries work as
 * widgets and actions as buttons. Only the owner (and admins) see them.
 */
export function ConnectorsPanel() {
  const { connectors, isLoading, error, create, update, remove, forgetGroup } = useConnectors()
  const groupsState = useConnectorGroups()
  const { groups } = groupsState
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<Connector | null>(null)
  const [newInGroup, setNewInGroup] = useState<string | undefined>(undefined)
  const [deleting, setDeleting] = useState<Connector | null>(null)
  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const [editingGroup, setEditingGroup] = useState<ConnectorGroup | null>(null)
  const [deletingGroup, setDeletingGroup] = useState<ConnectorGroup | null>(null)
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

  const toggle = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]))
      return next
    })
  }

  const methodsOf = useMemo(() => {
    const m = new Map<string, Connector[]>()
    for (const c of connectors) {
      const key = c.group_id && groups.some((g) => g.id === c.group_id) ? c.group_id : UNGROUPED
      m.set(key, [...(m.get(key) ?? []), c])
    }
    for (const list of m.values()) list.sort(byKindAndName)
    return m
  }, [connectors, groups])

  const q = query.trim().toLowerCase()
  const matches = (...texts: (string | undefined)[]) => texts.some((t) => (t ?? "").toLowerCase().includes(q))
  // While searching, a group whose name matches shows all its methods; otherwise only the matching ones.
  const visible = (key: string, group?: ConnectorGroup) => {
    const list = methodsOf.get(key) ?? []
    if (!q || (group && matches(group.name, group.description, group.base_url))) return list
    return list.filter((c) => matches(c.name, c.description, c.url))
  }
  const shownGroups = groups.filter((g) => !q || visible(g.id, g).length > 0)
  const ungrouped = visible(UNGROUPED)
  const nothingYet = connectors.length === 0 && groups.length === 0

  const openNew = (groupId?: string) => {
    setEditing(null)
    setNewInGroup(groupId)
    setEditorOpen(true)
  }

  const openGroup = (g: ConnectorGroup | null) => {
    setEditingGroup(g)
    setGroupDialogOpen(true)
  }

  const save = async (input: ConnectorInput, id?: string) => {
    if (id) await update(id, input)
    else await create(input)
    toast.success(id ? "Connector saved" : "Connector created")
  }

  const saveGroup = async (input: ConnectorGroupInput, id?: string) => {
    if (id) await groupsState.update(id, input)
    else {
      const g = await groupsState.create(input)
      // A new group opens so its first method can be added.
      setCollapsed((prev) => {
        const next = new Set(prev)
        next.delete(g.id)
        return next
      })
    }
    toast.success(id ? "Group saved" : "Group created")
  }

  const confirmDelete = async () => {
    setDeleteBusy(true)
    try {
      if (deleting) {
        await remove(deleting.id)
        toast.success("Connector deleted")
        setDeleting(null)
      } else if (deletingGroup) {
        await groupsState.remove(deletingGroup.id)
        forgetGroup(deletingGroup.id)
        toast.success("Group deleted")
        setDeletingGroup(null)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to delete")
    } finally {
      setDeleteBusy(false)
    }
  }

  const card = (c: Connector, group?: ConnectorGroup) => (
    <ConnectorCard
      key={c.id}
      connector={c}
      group={group}
      onEdit={(conn) => {
        setEditing(conn)
        setEditorOpen(true)
      }}
      onDelete={setDeleting}
    />
  )

  const grid = (list: Connector[], group?: ConnectorGroup) => (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((c) => card(c, group))}</div>
  )

  const groupSection = (g: ConnectorGroup) => {
    const list = visible(g.id, g)
    const total = methodsOf.get(g.id)?.length ?? 0
    const open = !!q || !collapsed.has(g.id)
    return (
      <section key={g.id} className="rounded-lg border">
        <div className="flex items-center gap-2 px-3 py-2">
          <button type="button" onClick={() => toggle(g.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <ChevronRight className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`} />
            <Layers className="h-4 w-4 shrink-0 text-[#70AEFF]" />
            <span className="truncate font-medium">{g.name}</span>
            <span className="shrink-0 text-sm text-muted-foreground">({total})</span>
            {g.base_url && <span className="hidden truncate font-mono text-xs text-muted-foreground sm:inline">{g.base_url}</span>}
            {g.auth.type !== "none" && (
              <span title={g.has_secret ? `Credentials: ${g.auth.type}` : "Credentials not set"}>
                <KeyRound className={`h-3.5 w-3.5 shrink-0 ${g.has_secret ? "text-muted-foreground" : "text-amber-500"}`} />
              </span>
            )}
          </button>
          <Button size="sm" variant="ghost" className="h-7" onClick={() => openNew(g.id)}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Method
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" title="Edit group" onClick={() => openGroup(g)}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-destructive" title="Delete group" onClick={() => setDeletingGroup(g)}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
        {open && (
          <div className="space-y-3 border-t px-3 py-3">
            {g.description && <p className="text-sm text-muted-foreground">{g.description}</p>}
            {list.length > 0 ? (
              grid(list, g)
            ) : (
              <button
                type="button"
                onClick={() => openNew(g.id)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed py-6 text-sm text-muted-foreground hover:bg-accent/50"
              >
                <Plus className="h-4 w-4" /> Add the first method of {g.name}
              </button>
            )}
          </div>
        )}
      </section>
    )
  }

  const deletingGroupCount = deletingGroup ? methodsOf.get(deletingGroup.id)?.length ?? 0 : 0

  return (
    <div className="space-y-4">
      <PageHeader
        className="w-full"
        icon={Plug}
        title="Connectors"
        description="Requests to external APIs, grouped by service: widgets that show data and buttons that trigger actions."
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setVariablesOpen(true)}>
              <Variable className="mr-2 h-4 w-4" />
              Variables
            </Button>
            <Button size="sm" variant="outline" onClick={() => openGroup(null)}>
              <FolderPlus className="mr-2 h-4 w-4" />
              New group
            </Button>
            <Button size="sm" onClick={() => openNew()}>
              <Plus className="mr-2 h-4 w-4" />
              New connector
            </Button>
          </div>
        }
      />

      {!nothingYet && (
        <div className="relative max-w-sm">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search groups or methods" className="pl-8" />
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      {groupsState.error && <p className="text-sm text-destructive">{groupsState.error}</p>}

      {isLoading || groupsState.isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : nothingYet ? (
        <div className="rounded-lg border border-dashed py-12 text-center">
          <Layers className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            No connectors yet. Create a group for an API (e.g. WhatsApp) with its base URL and credentials, then add
            its methods.
          </p>
          <Button size="sm" className="mt-4" onClick={() => openGroup(null)}>
            <FolderPlus className="mr-2 h-4 w-4" /> New group
          </Button>
        </div>
      ) : shownGroups.length === 0 && ungrouped.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</p>
      ) : (
        <div className="space-y-3">
          {shownGroups.map(groupSection)}
          {ungrouped.length > 0 &&
            (groups.length === 0 ? (
              grid(ungrouped)
            ) : (
              <section className="space-y-3">
                <button
                  type="button"
                  onClick={() => toggle(UNGROUPED)}
                  className="flex items-center gap-2 px-1 text-sm font-medium text-muted-foreground"
                >
                  <ChevronRight className={`h-4 w-4 transition-transform ${q || !collapsed.has(UNGROUPED) ? "rotate-90" : ""}`} />
                  Without group ({ungrouped.length})
                </button>
                {(q || !collapsed.has(UNGROUPED)) && grid(ungrouped)}
              </section>
            ))}
        </div>
      )}

      <ConnectorEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        connector={editing}
        groups={groups}
        groupId={newInGroup}
        onSave={save}
      />
      <ConnectorGroupDialog
        open={groupDialogOpen}
        onOpenChange={setGroupDialogOpen}
        group={editingGroup}
        methodCount={editingGroup ? methodsOf.get(editingGroup.id)?.length ?? 0 : 0}
        onSave={saveGroup}
      />
      <ConnectorVariablesDialog open={variablesOpen} onOpenChange={setVariablesOpen} />
      <ConfirmDialog
        open={!!deleting || !!deletingGroup}
        onOpenChange={(o) => {
          if (!o) {
            setDeleting(null)
            setDeletingGroup(null)
          }
        }}
        title={deleting ? `Delete "${deleting.name}"?` : `Delete the group "${deletingGroup?.name}"?`}
        description={
          deleting
            ? "The connector, its stored credentials and its run history are deleted. This cannot be undone."
            : `The group, its credentials and ${
                deletingGroupCount === 1 ? "its method" : `its ${deletingGroupCount} methods`
              } (with their run history) are deleted. This cannot be undone.`
        }
        confirmLabel="Delete"
        destructive={!!deletingGroup}
        loading={deleteBusy}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
