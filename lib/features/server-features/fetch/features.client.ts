// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { fetchWithAuth } from "@/lib/api/fetch-client";
import { CLIENT_FEATURES_ENDPOINT } from "./constants";

export async function fetchServerFeatures(): Promise<Response> {
  return fetchWithAuth(CLIENT_FEATURES_ENDPOINT, { method: "GET" });
}
