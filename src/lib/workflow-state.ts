import type { PimType } from "@/types/qa";

export interface WorkflowRow {
  modelKeyword: string;
  modelCode: string;
  marketingName: string;
  requestTitle: string;
  pageUrl: string;
  workflowTitle: string;
  status: string;
  startTime: string;
  error: string;
  rawResponse: string;
}

export interface WorkflowJobState {
  siteCode: string;
  pimType: PimType;
  bulk: string;
  rows: WorkflowRow[];
  done: number;
  total: number;
  failed: number;
  running: boolean;
  status: string;
}

export const WORKFLOW_STATE_KEY = "workflowJobState";

export const DEFAULT_WORKFLOW_STATE: WorkflowJobState = {
  siteCode: "th",
  pimType: "b2c",
  bulk: "",
  rows: [],
  done: 0,
  total: 0,
  failed: 0,
  running: false,
  status: "",
};

export async function loadWorkflowState(): Promise<WorkflowJobState> {
  if (typeof chrome === "undefined" || !chrome.storage?.session) {
    return { ...DEFAULT_WORKFLOW_STATE };
  }
  const out = await chrome.storage.session.get(WORKFLOW_STATE_KEY);
  const stored = out[WORKFLOW_STATE_KEY] as WorkflowJobState | undefined;
  if (!stored) return { ...DEFAULT_WORKFLOW_STATE };
  return { ...stored, running: false };
}

export async function saveWorkflowState(state: WorkflowJobState): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.session) return;
  await chrome.storage.session.set({ [WORKFLOW_STATE_KEY]: state });
}
