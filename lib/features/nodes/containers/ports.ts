// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import type { ContainerPort, DockerContainer } from "@/lib/features/nodes/types";

/** Ports the container publishes on the host. */
export function containerPorts(c: DockerContainer): ContainerPort[] {
  return c.ports ?? [];
}

/** The first published host port, preferring TCP (the one a web UI or tunnel would use). */
export function firstPublicPort(c: DockerContainer): number | undefined {
  const ports = containerPorts(c);
  const port = ports.find((p) => p.protocol === "tcp") ?? ports[0];
  return port && port.public > 0 && port.public <= 65535 ? port.public : undefined;
}
