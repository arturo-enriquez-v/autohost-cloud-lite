// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

/** The fields of an access point request, checked before they reach the API. */
export interface EndpointBody {
  node_id?: string;
  alias?: string;
  networks: string[];
  publish_port: string;
}

const MAX_NETWORKS = 16;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const PORT_RE = /^[0-9]{1,5}$/;

/** Reads the body of an access point request, or returns the reason it is not valid. */
export function parseEndpointBody(raw: unknown, withNode: boolean): EndpointBody | string {
  if (!raw || typeof raw !== "object") return "invalid request body";
  const b = raw as Record<string, unknown>;
  const networks = b.networks ?? [];
  if (!Array.isArray(networks) || networks.length > MAX_NETWORKS) return "invalid networks";
  if (!networks.every((n) => typeof n === "string" && NAME_RE.test(n))) return "invalid networks";
  const port = b.publish_port ?? "";
  if (typeof port !== "string" || (port !== "" && !PORT_RE.test(port))) return "invalid publish_port";
  const out: EndpointBody = { networks: networks as string[], publish_port: port };
  if (withNode) {
    if (typeof b.node_id !== "string") return "invalid node_id";
    out.node_id = b.node_id;
    if (b.alias !== undefined && b.alias !== "") {
      if (typeof b.alias !== "string" || !NAME_RE.test(b.alias)) return "invalid alias";
      out.alias = b.alias;
    }
  }
  return out;
}
