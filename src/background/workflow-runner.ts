import {
  fetchFirstListItem,
  fetchWorkflowStatus,
  randBetween,
} from "@/lib/qa-api";
import { activeSleep } from "@/lib/sw-keepalive";
import type { WorkflowResponse } from "@/lib/workflow-messages";
import {
  DEFAULT_WORKFLOW_STATE,
  loadWorkflowState,
  saveWorkflowState,
  type WorkflowJobState,
  type WorkflowRow,
} from "@/lib/workflow-state";
import {
  RESULTS_STORAGE_KEY,
  type ResultEnvelope,
} from "@/types/meta-title";
import type { PimType } from "@/types/qa";

const BATCH_SIZE = 50;

let stateCache: WorkflowJobState | null = null;
let runPromise: Promise<void> | null = null;
let stopRequested = false;

async function getState(): Promise<WorkflowJobState> {
  if (!stateCache) stateCache = await loadWorkflowState();
  return stateCache;
}

async function commitState(next: WorkflowJobState) {
  stateCache = next;
  await saveWorkflowState(next);
  chrome.runtime
    .sendMessage({ type: "WORKFLOW_PROGRESS", state: next })
    .catch(() => {
      // No popup listener — fine.
    });
}

export async function handleGetState(): Promise<WorkflowResponse> {
  return { ok: true, state: await getState() };
}

export async function handleSetConfig(input: {
  siteCode?: string;
  pimType?: PimType;
  bulk?: string;
}): Promise<WorkflowResponse> {
  const state = await getState();
  const next: WorkflowJobState = {
    ...state,
    siteCode: input.siteCode ?? state.siteCode,
    pimType: input.pimType ?? state.pimType,
    bulk: input.bulk ?? state.bulk,
  };
  await commitState(next);
  return { ok: true, state: next };
}

export async function handleStop(): Promise<WorkflowResponse> {
  if (runPromise) stopRequested = true;
  return { ok: true, state: await getState() };
}

export async function handleReset(): Promise<WorkflowResponse> {
  if (runPromise) stopRequested = true;
  await commitState({ ...DEFAULT_WORKFLOW_STATE });
  return { ok: true, state: await getState() };
}

export async function handleStart(): Promise<WorkflowResponse> {
  if (runPromise) {
    return { ok: true, state: await getState() };
  }
  const state = await getState();
  const keywords = state.bulk
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (keywords.length === 0) {
    return { ok: false, error: "Add at least one model keyword." };
  }
  const initial: WorkflowJobState = {
    ...state,
    rows: [],
    done: 0,
    failed: 0,
    total: keywords.length,
    running: true,
    status: "Starting…",
  };
  await commitState(initial);
  stopRequested = false;
  runPromise = run(keywords, state.siteCode, state.pimType).finally(() => {
    runPromise = null;
    stopRequested = false;
  });
  return { ok: true, state: await getState() };
}

async function run(keywords: string[], siteCode: string, pimType: PimType) {
  const rows: WorkflowRow[] = [];
  let failed = 0;
  let stopped = false;

  for (let i = 0; i < keywords.length; i++) {
    if (stopRequested) {
      stopped = true;
      break;
    }
    const modelKeyword = keywords[i];
    const row = await fetchOne(modelKeyword, siteCode, pimType);
    rows.push(row);
    if (row.error) failed++;

    const cur = await getState();
    await commitState({
      ...cur,
      rows: [...rows],
      done: i + 1,
      failed,
      status: `Fetching… (${i + 1}/${keywords.length})`,
    });

    if (i < keywords.length - 1 && !stopRequested) {
      const isBatchEdge = (i + 1) % BATCH_SIZE === 0;
      const wait = isBatchEdge
        ? randBetween(5000, 10000)
        : randBetween(600, 900);
      if (isBatchEdge) {
        const c2 = await getState();
        await commitState({
          ...c2,
          status: `Batch rest… (${i + 1}/${keywords.length}, pausing ${(wait / 1000).toFixed(1)}s)`,
        });
      }
      await activeSleep(wait);
    }
  }

  const cur = await getState();
  const finalStatus = stopped
    ? `Stopped at ${cur.done}/${cur.total}.`
    : `Done. ${rows.length - failed} succeeded, ${failed} failed.`;
  await commitState({
    ...cur,
    rows: [...rows],
    running: false,
    status: finalStatus,
  });

  if (!stopped && rows.length > 0) {
    const envelope: ResultEnvelope = {
      kind: "workflow",
      siteCode,
      pimType,
      rows: rows.map((r) => ({ ...r })),
    };
    await openResults(envelope);
  }
}

async function fetchOne(
  modelKeyword: string,
  siteCode: string,
  pimType: PimType,
): Promise<WorkflowRow> {
  const empty = (overrides: Partial<WorkflowRow> = {}): WorkflowRow => ({
    modelKeyword,
    modelCode: "",
    marketingName: "",
    requestTitle: "",
    pageUrl: "",
    workflowTitle: "",
    status: "",
    startTime: "",
    error: "",
    rawResponse: "",
    ...overrides,
  });
  try {
    const item = await fetchFirstListItem(siteCode, modelKeyword, pimType);
    const pageUrl = item.pageUrl || "";
    const base: Partial<WorkflowRow> = {
      modelCode: item.modelCode || "",
      marketingName: item.marketingName || item.familyName || "",
      requestTitle: item.requestTitle || "",
      pageUrl,
    };
    if (!pageUrl) {
      return empty({
        ...base,
        error: "List item has no pageUrl.",
      });
    }
    const { entries, raw } = await fetchWorkflowStatus(pageUrl);
    if (entries.length === 0) {
      return empty({
        workflowTitle: item.requestTitle || "",
        status: "No active workflow",
        rawResponse: raw,
        ...base,
      });
    }
    const first = entries[0];
    return empty({
      ...base,
      // Runtime workflowTitle is empty when no workflow is in flight
      // (status: "AVAILABLE"). Fall back to the original request title.
      workflowTitle: first.workflowTitle || item.requestTitle || "",
      status: first.status,
      startTime: first.startTime,
      rawResponse: raw,
    });
  } catch (err) {
    return empty({
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

async function openResults(envelope: ResultEnvelope) {
  try {
    await chrome.storage.session.set({ [RESULTS_STORAGE_KEY]: envelope });
    await chrome.tabs.create({ url: chrome.runtime.getURL("results.html") });
  } catch {
    // best-effort
  }
}
