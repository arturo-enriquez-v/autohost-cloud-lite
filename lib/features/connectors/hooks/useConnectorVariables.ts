// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useCallback, useEffect, useState } from "react"
import { ConnectorsService } from "../services/connectors.service"
import type { ConnectorVariable, ConnectorVariableInput } from "../interfaces/connector"

/** Variables of one project (needs connectors:manage on it). Nothing is loaded without a project. */
export function useConnectorVariables(projectId?: string) {
  const [variables, setVariables] = useState<ConnectorVariable[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!projectId) {
      setVariables([])
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      setVariables(await ConnectorsService.variables(projectId))
    } catch (err) {
      setVariables([])
      setError(err instanceof Error ? err.message : "Failed to load variables")
    } finally {
      setIsLoading(false)
    }
  }, [projectId])

  useEffect(() => {
    reload()
  }, [reload])

  const byName = (list: ConnectorVariable[]) => [...list].sort((a, b) => a.name.localeCompare(b.name))

  // These throw on failure so the form can show the API's message.
  const create = useCallback(async (input: ConnectorVariableInput) => {
    const created = await ConnectorsService.createVariable(input)
    setVariables((prev) => byName([...prev, created]))
    return created
  }, [])

  const update = useCallback(async (id: string, input: ConnectorVariableInput) => {
    const updated = await ConnectorsService.updateVariable(id, input)
    setVariables((prev) => byName(prev.map((v) => (v.id === id ? updated : v))))
    return updated
  }, [])

  const remove = useCallback(async (id: string) => {
    await ConnectorsService.removeVariable(id)
    setVariables((prev) => prev.filter((v) => v.id !== id))
  }, [])

  return { variables, isLoading, error, reload, create, update, remove }
}
