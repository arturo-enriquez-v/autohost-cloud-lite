// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client"

import { useCallback, useEffect, useState } from "react"
import { ConnectorsService } from "../services/connectors.service"
import type { ConnectorGroup, ConnectorGroupInput } from "../interfaces/connector"

const byName = (list: ConnectorGroup[]) => [...list].sort((a, b) => a.name.localeCompare(b.name))

/** The caller's connector groups ("WhatsApp", "Cloudflare"...), by name. */
export function useConnectorGroups() {
  const [groups, setGroups] = useState<ConnectorGroup[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setError(null)
    try {
      setGroups(byName(await ConnectorsService.groups()))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load groups")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  // These throw on failure so the form can show the API's message.
  const create = useCallback(async (input: ConnectorGroupInput) => {
    const created = await ConnectorsService.createGroup(input)
    setGroups((prev) => byName([...prev, created]))
    return created
  }, [])

  const update = useCallback(async (id: string, input: ConnectorGroupInput) => {
    const updated = await ConnectorsService.updateGroup(id, input)
    setGroups((prev) => byName(prev.map((g) => (g.id === id ? updated : g))))
    return updated
  }, [])

  const remove = useCallback(async (id: string) => {
    await ConnectorsService.removeGroup(id)
    setGroups((prev) => prev.filter((g) => g.id !== id))
  }, [])

  return { groups, isLoading, error, reload, create, update, remove }
}
