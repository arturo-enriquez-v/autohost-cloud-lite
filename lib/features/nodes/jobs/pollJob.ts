// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Arturo (AutoHost)

import type { Job } from "./interfaces/job";
import { JobService } from "./services/job.service";
import { isEventsConnected, subscribeEvents } from "@/lib/events/bus";

interface PollJobOptions {
  /** Called with every fetched version of the job. Return true to stop polling. */
  onUpdate: (job: Job) => boolean | void;
  /** Called once if the job is still not done after `maxAttempts`. */
  onTimeout?: () => void;
  intervalMs?: number;
  maxAttempts?: number;
}

/** While the event stream is connected, only one tick in this many fetches the job: its result arrives as an event. */
const TICKS_PER_FETCH_WITH_EVENTS = 3;

/**
 * Polls a job until `onUpdate` returns true, the attempts run out, or the returned cancel function is
 * called. Each poll owns its timer, so overlapping polls can never leave one running forever. When the
 * event stream announces the job's result, it is fetched at once; while the stream is connected the timer
 * fetches less often, keeping the same overall timeout.
 */
export function pollJob(
  jobId: string,
  { onUpdate, onTimeout, intervalMs = 2000, maxAttempts = 15 }: PollJobOptions
): () => void {
  let attempts = 0;
  let stopped = false;
  let fetching = false;

  const fetchJob = async () => {
    if (stopped || fetching) return;
    fetching = true;
    try {
      const job = await JobService.getJob(jobId);
      if (!stopped && onUpdate(job) === true) stop();
    } catch {
      // ignore transient errors
    } finally {
      fetching = false;
    }
  };

  const unsubscribe = subscribeEvents((e) => {
    if (e.type === "job.updated" && e.data.job_id === jobId) void fetchJob();
  });

  const stop = () => {
    stopped = true;
    clearInterval(timer);
    unsubscribe();
  };

  const timer = setInterval(async () => {
    if (stopped) return;
    attempts++;
    if (!isEventsConnected() || attempts % TICKS_PER_FETCH_WITH_EVENTS === 0) await fetchJob();
    if (!stopped && attempts >= maxAttempts) {
      stop();
      onTimeout?.();
    }
  }, intervalMs);

  return stop;
}
