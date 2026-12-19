// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

"use client";

import { useEffect, useState } from "react";
import type { SetupStatus } from "@/lib/types";

/** The server's sign-up and sign-in options; null until loaded, or if they could not be read. */
export function useSetupStatus() {
  const [status, setStatus] = useState<SetupStatus | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/setup-status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SetupStatus | null) => {
        if (active) setStatus(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return status;
}
