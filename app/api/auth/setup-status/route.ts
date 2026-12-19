// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { NextResponse } from "next/server";
import { setupStatusBackend } from "@/lib/features/auth/fech/api";
import { backendUnavailable } from "@/lib/features/auth/fech/session";

export async function GET() {
  let res: Response;
  try {
    res = await setupStatusBackend();
  } catch (err) {
    return backendUnavailable(err);
  }
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
