import { API_JOB_ENDPOINTS } from "./constants";
import { backendFetch } from "@/lib/api";
import type { JobBackendResponse, Job, JobCommandType } from "@/lib/types";

export async function dispatchJobBackend(
  nodeId: string,
  commandName: string,
  commandType: JobCommandType,
  accessToken: string
) {
  return backendFetch(
    API_JOB_ENDPOINTS.JOBS.CREATE,
    {
      method: "POST",
      body: JSON.stringify({
        node_id: nodeId,
        command_name: commandName,
        command_type: commandType,
      }),
    },
    accessToken
  );
}

export async function getJobBackend(jobId: string, accessToken: string) {
  return backendFetch(API_JOB_ENDPOINTS.JOBS.DETAIL(jobId), { method: "GET" }, accessToken);
}

export async function getJobsByNodeBackend(nodeId: string, accessToken: string) {
  return backendFetch(API_JOB_ENDPOINTS.JOBS.BY_NODE(nodeId), { method: "GET" }, accessToken);
}

export function mapJobFromBackend(j: JobBackendResponse): Job {
  return {
    id: j.id,
    nodeId: j.node_id,
    commandName: j.command_name,
    commandType: j.command_type,
    status: j.status,
    output: j.output,
    error: j.error,
    createdAt: j.created_at,
    startedAt: j.started_at ?? null,
    finishedAt: j.finished_at ?? null,
  };
}
