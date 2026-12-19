// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import {
  fetchConnectorGroups,
  fetchCreateConnectorGroup,
  fetchDeleteConnectorGroup,
  fetchUpdateConnectorGroup,
  fetchConnectorRuns,
  fetchConnectorVariables,
  fetchConnectors,
  fetchCreateConnectorVariable,
  fetchDeleteConnectorVariable,
  fetchUpdateConnectorVariable,
  fetchCreateConnector,
  fetchDeleteConnector,
  fetchRunConnector,
  fetchTestConnector,
  fetchUpdateConnector,
} from "../fetch/connectors.client";
import type {
  Connector,
  ConnectorGroup,
  ConnectorGroupInput,
  ConnectorInput,
  ConnectorParamValues,
  ConnectorResult,
  ConnectorRun,
  ConnectorTestInput,
  ConnectorVariable,
  ConnectorVariableInput,
} from "../interfaces/connector";

async function errorMessage(res: Response, fallback: string) {
  const err = await res.json().catch(() => ({}));
  return (err as { error?: string }).error || fallback;
}

async function expect<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) throw new Error(await errorMessage(res, fallback));
  return res.json() as Promise<T>;
}

export const ConnectorsService = {
  async list(): Promise<Connector[]> {
    return (await expect<Connector[] | null>(await fetchConnectors(), "Failed to load connectors")) ?? [];
  },

  async create(input: ConnectorInput): Promise<Connector> {
    return expect(await fetchCreateConnector(input), "Failed to create connector");
  },

  async update(id: string, input: ConnectorInput): Promise<Connector> {
    return expect(await fetchUpdateConnector(id, input), "Failed to update connector");
  },

  async remove(id: string): Promise<void> {
    const res = await fetchDeleteConnector(id);
    if (!res.ok) throw new Error(await errorMessage(res, "Failed to delete connector"));
  },

  async run(id: string, params: ConnectorParamValues = {}): Promise<ConnectorResult> {
    return expect(await fetchRunConnector(id, params), "Failed to run connector");
  },

  async test(input: ConnectorTestInput): Promise<ConnectorResult> {
    return expect(await fetchTestConnector(input), "Failed to test connector");
  },

  async runs(id: string): Promise<ConnectorRun[]> {
    return (await expect<ConnectorRun[] | null>(await fetchConnectorRuns(id), "Failed to load runs")) ?? [];
  },

  async variables(): Promise<ConnectorVariable[]> {
    return (await expect<ConnectorVariable[] | null>(await fetchConnectorVariables(), "Failed to load variables")) ?? [];
  },

  async createVariable(input: ConnectorVariableInput): Promise<ConnectorVariable> {
    return expect(await fetchCreateConnectorVariable(input), "Failed to create variable");
  },

  async updateVariable(id: string, input: ConnectorVariableInput): Promise<ConnectorVariable> {
    return expect(await fetchUpdateConnectorVariable(id, input), "Failed to update variable");
  },

  async removeVariable(id: string): Promise<void> {
    const res = await fetchDeleteConnectorVariable(id);
    if (!res.ok) throw new Error(await errorMessage(res, "Failed to delete variable"));
  },

  async groups(): Promise<ConnectorGroup[]> {
    return (await expect<ConnectorGroup[] | null>(await fetchConnectorGroups(), "Failed to load groups")) ?? [];
  },

  async createGroup(input: ConnectorGroupInput): Promise<ConnectorGroup> {
    return expect(await fetchCreateConnectorGroup(input), "Failed to create group");
  },

  async updateGroup(id: string, input: ConnectorGroupInput): Promise<ConnectorGroup> {
    return expect(await fetchUpdateConnectorGroup(id, input), "Failed to update group");
  },

  async removeGroup(id: string): Promise<void> {
    const res = await fetchDeleteConnectorGroup(id);
    if (!res.ok) throw new Error(await errorMessage(res, "Failed to delete group"));
  },
};
