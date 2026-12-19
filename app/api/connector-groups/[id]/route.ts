// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import {
  deleteConnectorGroupBackend,
  getConnectorGroupBackend,
  proxyConnectorCall,
  readJSONBody,
  updateConnectorGroupBackend,
} from "@/lib/features/connectors/fetch/connectors.server";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return proxyConnectorCall((token) => getConnectorGroupBackend(id, token), "Failed to load group");
}

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = await readJSONBody(req);
  if (!body) return NextResponse.json({ error: "invalid json body" }, { status: 400 });
  return proxyConnectorCall((token) => updateConnectorGroupBackend(id, body, token), "Failed to update group");
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return proxyConnectorCall((token) => deleteConnectorGroupBackend(id, token), "Failed to delete group");
}
