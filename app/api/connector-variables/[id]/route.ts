// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import {
  deleteConnectorVariableBackend,
  proxyConnectorCall,
  readJSONBody,
  updateConnectorVariableBackend,
} from "@/lib/features/connectors/fetch/connectors.server";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = await readJSONBody(req);
  if (!body) return NextResponse.json({ error: "invalid json body" }, { status: 400 });
  return proxyConnectorCall((token) => updateConnectorVariableBackend(id, body, token), "Failed to update variable");
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return proxyConnectorCall((token) => deleteConnectorVariableBackend(id, token), "Failed to delete variable");
}
