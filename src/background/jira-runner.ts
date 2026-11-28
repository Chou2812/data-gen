import {
  JIRA_BASE_URL,
  jiraIssueId,
  lookupJira,
} from "@/lib/jira";
import type { JiraResponse } from "@/lib/jira-messages";
import {
  DEFAULT_JIRA_STATE,
  loadJiraState,
  saveJiraState,
  type JiraJobState,
} from "@/lib/jira-state";
import { openResultsTab } from "@/lib/open-results";

let stateCache: JiraJobState | null = null;
let runPromise: Promise<void> | null = null;
let controller: AbortController | null = null;
let stopRequested = false;
let generation = 0;

async function getState(): Promise<JiraJobState> {
  if (!stateCache) stateCache = await loadJiraState();
  return stateCache;
}

async function commitState(next: JiraJobState): Promise<void> {
  stateCache = next;
  await saveJiraState(next);
  chrome.runtime
    .sendMessage({ type: "JIRA_PROGRESS", state: next })
    .catch(() => {
      // The popup is allowed to be closed while this job runs.
    });
}

export async function handleGetState(): Promise<JiraResponse> {
  return { ok: true, state: await getState() };
}

export async function handleStart(input: {
  ticket: string;
}): Promise<JiraResponse> {
  if (runPromise) return { ok: true, state: await getState() };

  let issueKey: string;
  try {
    issueKey = jiraIssueId(input.ticket);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Invalid Jira ticket.",
    };
  }

  const initial: JiraJobState = {
    ...DEFAULT_JIRA_STATE,
    input: input.ticket.trim(),
    issueKey,
    running: true,
    status: "Starting Jira lookup...",
  };
  await commitState(initial);

  const currentGeneration = ++generation;
  stopRequested = false;
  controller = new AbortController();
  runPromise = run(issueKey, currentGeneration, controller.signal).finally(() => {
    if (currentGeneration === generation) {
      runPromise = null;
      controller = null;
      stopRequested = false;
    }
  });
  return { ok: true, state: await getState() };
}

export async function handleStop(): Promise<JiraResponse> {
  if (runPromise) {
    stopRequested = true;
    controller?.abort();
    const state = await getState();
    await commitState({ ...state, status: "Stopping..." });
  }
  return { ok: true, state: await getState() };
}

export async function handleReset(): Promise<JiraResponse> {
  generation++;
  stopRequested = true;
  controller?.abort();
  runPromise = null;
  controller = null;
  await commitState({ ...DEFAULT_JIRA_STATE });
  return { ok: true, state: await getState() };
}

async function run(
  issueKey: string,
  currentGeneration: number,
  signal: AbortSignal,
): Promise<void> {
  try {
    const rows = await lookupJira(
      JIRA_BASE_URL,
      issueKey,
      signal,
      async (status, done, total) => {
        if (currentGeneration !== generation) return;
        const state = await getState();
        await commitState({ ...state, status, done, total });
      },
    );
    if (currentGeneration !== generation) return;

    const failed = rows.filter((row) => row.error).length;
    const finalState: JiraJobState = {
      ...(await getState()),
      rows,
      done: rows.length,
      total: rows.length,
      failed,
      running: false,
      status: `Done. ${rows.length} Issue Links loaded, ${failed} issue(s) with errors.`,
      error: "",
    };
    await commitState(finalState);
    try {
      await openResultsTab({ kind: "jira", issueKey, rows });
    } catch {
      await commitState({
        ...finalState,
        status: `${finalState.status} Open the results manually.`,
        error: "The result page could not be opened automatically.",
      });
    }
  } catch (error) {
    if (currentGeneration !== generation) return;
    const state = await getState();
    const stopped = signal.aborted && stopRequested;
    await commitState({
      ...state,
      running: false,
      status: stopped ? `Stopped at ${state.done}/${state.total}.` : "Jira lookup failed.",
      error: stopped
        ? ""
        : error instanceof Error
          ? error.message
          : "Unable to connect to Jira.",
    });
  }
}
