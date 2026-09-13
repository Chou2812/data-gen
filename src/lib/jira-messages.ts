import type { JiraJobState } from "@/lib/jira-state";

export type JiraMessage =
  | { type: "JIRA_GET_STATE" }
  | { type: "JIRA_START"; ticket: string }
  | { type: "JIRA_STOP" }
  | { type: "JIRA_RESET" };

export type JiraResponse =
  | { ok: true; state: JiraJobState }
  | { ok: false; error: string };

export interface JiraBroadcast {
  type: "JIRA_PROGRESS";
  state: JiraJobState;
}

export async function sendJiraMessage(
  message: JiraMessage,
): Promise<JiraResponse> {
  if (typeof chrome === "undefined" || !chrome.runtime?.id) {
    return { ok: false, error: "Not running inside the extension." };
  }
  return (await chrome.runtime.sendMessage(message)) as JiraResponse;
}

export function isJiraProgress(message: unknown): message is JiraBroadcast {
  return (
    !!message &&
    typeof message === "object" &&
    (message as { type?: unknown }).type === "JIRA_PROGRESS"
  );
}
