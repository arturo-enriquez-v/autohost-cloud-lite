// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import { backendFetch } from "@/lib/api";
import { API_FEATURES_ENDPOINT } from "./constants";

export async function getServerFeaturesBackend(accessToken: string) {
  return backendFetch(API_FEATURES_ENDPOINT, { method: "GET" }, accessToken);
}
