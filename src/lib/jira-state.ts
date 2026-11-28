import type { JiraRow } from "@/lib/jira";

export interface JiraJobState {
  input: string;
  issueKey: string;
  rows: JiraRow[];
  done: number;
  total: number;
  failed: number;
  running: boolean;
  status: string;
  error: string;
}

export const JIRA_STATE_KEY = "jiraJobState";

export const DEFAULT_JIRA_STATE: JiraJobState = {
  input: "",
  issueKey: "",
  rows: [],
  done: 0,
  total: 0,
  failed: 0,
  running: false,
  status: "",
  error: "",
};

export async function loadJiraState(): Promise<JiraJobState> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return { ...DEFAULT_JIRA_STATE };
  }
  const out = await chrome.storage.local.get(JIRA_STATE_KEY);
  const stored = out[JIRA_STATE_KEY] as JiraJobState | undefined;
  if (!stored) return { ...DEFAULT_JIRA_STATE };
  if (!stored.running) return stored;
  return {
    ...stored,
    running: false,
    status: "The previous background job was interrupted.",
  };
}

export async function saveJiraState(state: JiraJobState): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return;
  await chrome.storage.local.set({ [JIRA_STATE_KEY]: state });
}
