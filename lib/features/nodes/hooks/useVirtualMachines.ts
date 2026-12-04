"use client";

import { useState, useEffect, useCallback } from "react";
import type { VirtualMachine, CreateVMRequest, HypervisorResponse, VMStatus } from "../types";
import { useVisibleInterval } from "@/lib/hooks/useVisibleInterval";
import { useAppEvents, useEventsConnected } from "@/lib/context/events-context";
import { fetchHypervisorInfo, fetchNodeVMs, createVM, actionVM, deleteVM } from "../api";

/** VM states that end on their own (the host or the guest reports back), so the list is worth reloading. */
const TRANSITIONAL: ReadonlySet<VMStatus> = new Set(["creating", "provisioning", "starting", "stopping"]);
const VM_POLL_MS = 8000;
/**
 * With the event stream connected, a VM's create/start/stop result arrives as a job event on its host and
 * its enrollment as the guest node connecting; the slow poll only catches what has no event (e.g. a
 * provisioning timeout).
 */
const VM_POLL_WITH_EVENTS_MS = 60_000;

export function useVirtualMachines(nodeId: string) {
  const [hypervisor, setHypervisor] = useState<HypervisorResponse | null>(null);
  const [vms, setVms] = useState<VirtualMachine[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /** Reloads the VMs, and the hypervisor info too when `withHypervisor` (it rarely changes). */
  const fetchAll = useCallback(async (isInitial = false, withHypervisor = isInitial) => {
    if (isInitial) setIsLoading(true);
    try {
      const [hypData, vmData] = await Promise.all([
        withHypervisor ? fetchHypervisorInfo(nodeId).catch(() => null) : Promise.resolve(null),
        fetchNodeVMs(nodeId).catch(() => []),
      ]);

      if (hypData) setHypervisor(hypData);
      setVms(vmData);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error fetching VMs");
    } finally {
      if (isInitial) setIsLoading(false);
    }
  }, [nodeId]);

  useEffect(() => {
    fetchAll(true);
  }, [fetchAll]);

  // Poll only while a VM is changing state; a stable list does not change by itself.
  const changing = vms.some((v) => TRANSITIONAL.has(v.status));
  const eventsConnected = useEventsConnected();
  useVisibleInterval(() => fetchAll(false), changing ? (eventsConnected ? VM_POLL_WITH_EVENTS_MS : VM_POLL_MS) : null);
  useAppEvents((e) => {
    const relevant =
      e.type === "resync" ||
      (e.type === "job.updated" && e.node_id === nodeId) ||
      // A guest VM enrolling is a new node connecting.
      (e.type === "node.status" && changing);
    if (relevant) fetchAll(false);
  });

  const handleCreate = useCallback(
    async (payload: CreateVMRequest) => {
      const created = await createVM(nodeId, payload);
      setVms((prev) => [created, ...prev]);
      // Trigger a rapid refresh after 2 seconds
      setTimeout(() => fetchAll(false), 2000);
      return created;
    },
    [nodeId, fetchAll]
  );

  const handleAction = useCallback(
    async (vmId: string, action: "start" | "stop" | "reboot" | "destroy") => {
      await actionVM(vmId, action);
      if (action === "destroy") {
        setVms((prev) => prev.filter((v) => v.id !== vmId));
      } else {
        // The API sets starting/stopping and the host's result sets the final status: reload it.
        await fetchAll(false);
      }
      setTimeout(() => fetchAll(false), 2000);
    },
    [fetchAll]
  );

  const handleDelete = useCallback(
    async (vmId: string) => {
      await deleteVM(vmId);
      setVms((prev) => prev.filter((v) => v.id !== vmId));
      setTimeout(() => fetchAll(false), 1500);
    },
    [fetchAll]
  );

  return {
    hypervisor,
    vms,
    isLoading,
    error,
    refresh: () => fetchAll(false, true),
    createVM: handleCreate,
    actionVM: handleAction,
    deleteVM: handleDelete,
  };
}
