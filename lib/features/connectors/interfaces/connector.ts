// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

// Shapes from autohost-cloud-api/api/openapi.yaml (Connector, ConnectorRequest, ConnectorGroup,
// ConnectorResult, ConnectorRun). Connectors, groups and variables belong to the user who creates them.

export type ConnectorKind = "query" | "action";
export type ConnectorMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";
export type ConnectorBodyType = "none" | "json" | "form" | "text";
export type ConnectorParamType = "string" | "number" | "boolean";
export type ConnectorAuthType = "none" | "bearer" | "api_key" | "basic";
export type ConnectorView = "json" | "table" | "value" | "list";

export interface ConnectorHeader {
  name: string;
  value: string;
}

export interface ConnectorParam {
  name: string;
  label?: string;
  description?: string;
  type: ConnectorParamType;
  required?: boolean;
  default?: string;
  sensitive?: boolean;
}

export interface ConnectorAuth {
  type: ConnectorAuthType;
  name?: string;
  in?: "header" | "query";
  username?: string;
}

export interface ConnectorFieldMapping {
  label: string;
  path: string;
}

export interface ConnectorResponseMapping {
  root?: string;
  fields?: ConnectorFieldMapping[];
  view?: ConnectorView;
}

export interface ConnectorDefinition {
  /**
   * Group the connector is a method of; "" for a standalone one. In a group with a base_url, url is a path
   * relative to it ("/chats?limit={{n}}") and the group's credentials are used.
   */
  group_id: string;
  name: string;
  description: string;
  kind: ConnectorKind;
  method: ConnectorMethod;
  url: string;
  headers: ConnectorHeader[];
  body_type: ConnectorBodyType;
  body: string;
  params: ConnectorParam[];
  auth: ConnectorAuth;
  response: ConnectorResponseMapping;
  cache_ttl_seconds: number;
  timeout_seconds: number;
}

/** Request body for create/update. secret: omitted keeps the stored one, "" clears it. */
export interface ConnectorInput extends ConnectorDefinition {
  secret?: string;
}

export interface Connector extends ConnectorDefinition {
  id: string;
  owner_id: string;
  has_secret: boolean;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export type ConnectorParamValues = Record<string, string | number | boolean>;

/** Body of POST /connectors/test: the unsaved definition, plus values for its params. */
export interface ConnectorTestInput {
  connector: ConnectorInput;
  /** Connector being edited: the API uses its stored secret when none is sent. */
  connector_id?: string;
  params?: ConnectorParamValues;
}

export interface ConnectorMapped {
  columns: string[];
  rows: unknown[][];
  truncated?: boolean;
}

export interface ConnectorResult {
  ok: boolean;
  status_code: number;
  duration_ms: number;
  content_type?: string;
  body?: unknown;
  truncated?: boolean;
  mapped?: ConnectorMapped;
  mapping_error?: string;
  cached: boolean;
  fetched_at: string;
}

export interface ConnectorRun {
  id: string;
  connector_id: string;
  user_id?: string;
  params: Record<string, string>;
  status_code: number;
  ok: boolean;
  error?: string;
  duration_ms: number;
  created_at: string;
}

/** Methods that change data: their action connectors ask for confirmation before running. */
export function isDestructiveMethod(m: ConnectorMethod): boolean {
  return m === "DELETE" || m === "PUT" || m === "PATCH" || m === "POST";
}

/** A value shared by the user's connectors and groups, used as {{vars.NAME}} (GET /v1/connector-variables). */
export interface ConnectorVariable {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  /** Secret: stored encrypted, never returned (value is ""), only sent to allowed_origins. */
  secret: boolean;
  value: string;
  has_value: boolean;
  allowed_origins: string[];
  created_by?: string;
  created_at: string;
  updated_at: string;
}

/** Body of create/update. value: omitted keeps the stored one (update). */
export interface ConnectorVariableInput {
  name: string;
  description: string;
  secret: boolean;
  value?: string;
  allowed_origins: string[];
}

/** Editable part of a group: the API its methods talk to (GET /v1/connector-groups). */
export interface ConnectorGroupDefinition {
  name: string;
  description: string;
  /** Where the methods are sent; "" = methods keep full URLs and the group cannot hold credentials. */
  base_url: string;
  /** Sent by every method before its own headers; only {{vars.NAME}} placeholders. */
  headers: ConnectorHeader[];
  /** Used by every method when there is a base_url; the secret only goes to it. */
  auth: ConnectorAuth;
}

/** Body of create/update. secret: omitted keeps the stored one, "" clears it. */
export interface ConnectorGroupInput extends ConnectorGroupDefinition {
  secret?: string;
}

export interface ConnectorGroup extends ConnectorGroupDefinition {
  id: string;
  owner_id: string;
  has_secret: boolean;
  created_at: string;
  updated_at: string;
}

/** The full URL a method is sent to (for display): the group's base before its path. */
export function effectiveURL(c: Pick<Connector, "url">, group?: ConnectorGroup | null): string {
  return group?.base_url ? group.base_url + c.url : c.url;
}
