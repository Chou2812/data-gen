import type { ModelResponse } from "@/lib/model-messages";
import {
  DEFAULT_MODEL_STATE,
  loadModelState,
  saveModelState,
  type ModelJobState,
  type ModelLookupRow,
} from "@/lib/model-lookup-state";
import { sendToOffscreen } from "@/lib/offscreen-parser";
import { activeSleep } from "@/lib/sw-keepalive";
import {
  RESULTS_STORAGE_KEY,
  type ResultEnvelope,
} from "@/types/meta-title";

let stateCache: ModelJobState | null = null;
let runPromise: Promise<void> | null = null;
let stopRequested = false;

async function getState(): Promise<ModelJobState> {
  if (!stateCache) stateCache = await loadModelState();
  return stateCache;
}

async function commitState(next: ModelJobState) {
  stateCache = next;
  await saveModelState(next);
  chrome.runtime
    .sendMessage({ type: "MODEL_PROGRESS", state: next })
    .catch(() => {
      // No popup listener — fine.
    });
}

interface ParsedModel {
  modelCode: string;
  modelName: string;
  source: string;
}

async function parseModel(html: string): Promise<ParsedModel> {
  return sendToOffscreen<ParsedModel>({
    type: "OFFSCREEN_PARSE_MODEL",
    html,
  });
}

async function fetchHtmlWithCookies(
  url: string,
): Promise<{ ok: true; html: string } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "Invalid URL" };
  }
  let cookieHeader = "";
  try {
    const cookies = await chrome.cookies.getAll({ url: parsed.origin });
    cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  } catch {
    // best-effort
  }
  try {
    const res = await fetch(url, {
      credentials: "include",
      headers: {
        ...(cookieHeader && { cookie: cookieHeader }),
        accept: "text/html,application/xhtml+xml,*/*;q=0.8",
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        ok: false,
        error: `HTTP ${res.status} — ${body.slice(0, 200) || res.statusText}`,
      };
    }
    return { ok: true, html: await res.text() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function handleGetState(): Promise<ModelResponse> {
  return { ok: true, state: await getState() };
}

export async function handleStart(input: {
  urls: string[];
}): Promise<ModelResponse> {
  if (runPromise) {
    return { ok: true, state: await getState() };
  }
  if (input.urls.length === 0) {
    return { ok: false, error: "No URLs provided." };
  }
  const initial: ModelJobState = {
    ...DEFAULT_MODEL_STATE,
    urls: input.urls,
    total: input.urls.length,
    running: true,
    status: "Starting…",
  };
  await commitState(initial);
  stopRequested = false;
  runPromise = run(input.urls).finally(() => {
    runPromise = null;
    stopRequested = false;
  });
  return { ok: true, state: await getState() };
}

export async function handleStop(): Promise<ModelResponse> {
  if (runPromise) stopRequested = true;
  return { ok: true, state: await getState() };
}

export async function handleReset(): Promise<ModelResponse> {
  if (runPromise) stopRequested = true;
  await commitState({ ...DEFAULT_MODEL_STATE });
  return { ok: true, state: await getState() };
}

async function run(urls: string[]) {
  const rows: ModelLookupRow[] = [];
  let failed = 0;
  let stopped = false;

  for (let i = 0; i < urls.length; i++) {
    if (stopRequested) {
      stopped = true;
      break;
    }
    const url = urls[i];
    const fetchRes = await fetchHtmlWithCookies(url);
    if (!fetchRes.ok) {
      failed++;
      rows.push({
        url,
        modelCode: "",
        modelName: "",
        source: "",
        error: fetchRes.error,
      });
    } else {
      try {
        const parsed = await parseModel(fetchRes.html);
        rows.push({
          url,
          modelCode: parsed.modelCode,
          modelName: parsed.modelName,
          source: parsed.source,
          error: "",
        });
      } catch (err) {
        failed++;
        rows.push({
          url,
          modelCode: "",
          modelName: "",
          source: "",
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    const cur = await getState();
    await commitState({
      ...cur,
      done: i + 1,
      failed,
      rows: [...rows],
      status: `Fetching… (${i + 1}/${urls.length})`,
    });
    if (i < urls.length - 1 && !stopRequested) {
      await activeSleep(200);
    }
  }

  const cur = await getState();
  const finalStatus = stopped
    ? `Stopped at ${cur.done}/${cur.total}.`
    : `Done. ${rows.length - failed} succeeded, ${failed} failed.`;
  await commitState({
    ...cur,
    running: false,
    status: finalStatus,
    rows: [...rows],
  });

  if (!stopped && rows.length > 0) {
    const envelope: ResultEnvelope = {
      kind: "modelLookup",
      rows: rows.map((r) => ({
        url: r.url,
        modelCode: r.modelCode,
        modelName: r.modelName,
        source: r.source,
        error: r.error,
      })),
    };
    await openResults(envelope);
  }
}

async function openResults(envelope: ResultEnvelope) {
  try {
    await chrome.storage.session.set({ [RESULTS_STORAGE_KEY]: envelope });
    await chrome.tabs.create({ url: chrome.runtime.getURL("results.html") });
  } catch {
    // Best-effort — state still has the rows; user can manually open.
  }
}
