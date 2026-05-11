import type { WorkflowJobState } from "@/lib/workflow-state";
import type { PimType } from "@/types/qa";

export type WorkflowMessage =
  | { type: "WORKFLOW_GET_STATE" }
  | {
      type: "WORKFLOW_SET_CONFIG";
      siteCode?: string;
      pimType?: PimType;
      bulk?: string;
    }
  | { type: "WORKFLOW_START" }
  | { type: "WORKFLOW_STOP" }
  | { type: "WORKFLOW_RESET" };

export type WorkflowResponse =
  | { ok: true; state: WorkflowJobState }
  | { ok: false; error: string };

export interface WorkflowBroadcast {
  type: "WORKFLOW_PROGRESS";
  state: WorkflowJobState;
}

export async function sendWorkflowMessage(
  msg: WorkflowMessage,
): Promise<WorkflowResponse> {
  if (typeof chrome === "undefined" || !chrome.runtime?.id) {
    return { ok: false, error: "Not running inside the extension." };
  }
  return (await chrome.runtime.sendMessage(msg)) as WorkflowResponse;
}

export function isWorkflowProgress(msg: unknown): msg is WorkflowBroadcast {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { type?: unknown }).type === "WORKFLOW_PROGRESS"
  );
}
