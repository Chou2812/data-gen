import type { QaResponse } from "@/lib/qa-messages";
import { fetchEntryInfo, randBetween } from "@/lib/qa-api";
import { dupKey, getDuplicateColorMap } from "@/lib/qa-utils";
import { loadQaState, saveQaState, type QaState } from "@/lib/qa-state";
import { RESULTS_STORAGE_KEY } from "@/types/meta-title";
import type { PimType, QaEntry, QaResultRow } from "@/types/qa";

const BATCH_SIZE = 50;

const DEFAULT_STATE: QaState = {
  entries: [],
  siteCode: "th",
  pimType: "b2c",
  bulk: "",
  running: false,
  status: "",
};

let stateCache: QaState | null = null;
let nextId = 0;
let stopRequested = false;
let runPromise: Promise<void> | null = null;

async function initState(): Promise<QaState> {
  const stored = await loadQaState();
  if (!stored) return { ...DEFAULT_STATE };
  // SW just booted: any persisted "running" flag is stale because the loop
  // didn't survive. Reset entries that were mid-flight back to idle.
  return {
    ...stored,
    running: false,
    entries: stored.entries.map((e) =>
      e.status === "running" ? { ...e, status: "idle" } : e,
    ),
  };
}

async function getState(): Promise<QaState> {
  if (!stateCache) {
    stateCache = await initState();
    nextId =
      stateCache.entries.reduce((m, e) => Math.max(m, e.id), -1) + 1;
    await saveQaState(stateCache);
  }
  return stateCache;
}

async function commitState(next: QaState) {
  stateCache = next;
  await saveQaState(next);
  chrome.runtime
    .sendMessage({ type: "QA_PROGRESS", state: next })
    .catch(() => {
      // No listeners (popup closed) — fine, state is persisted.
    });
}

// Keep the MV3 service worker alive across long pauses by periodically
// touching a chrome.* API (raw setTimeout doesn't extend SW lifetime).
async function activeSleep(ms: number) {
  const end = Date.now() + ms;
  while (true) {
    const remaining = end - Date.now();
    if (remaining <= 0) return;
    await new Promise<void>((r) =>
      setTimeout(r, Math.min(remaining, 20000)),
    );
    if (Date.now() < end) {
      try {
        await chrome.runtime.getPlatformInfo();
      } catch {
        // best-effort keepalive
      }
    }
  }
}

export async function handleGetState(): Promise<QaResponse> {
  return { ok: true, state: await getState() };
}

export async function handleSetConfig(input: {
  siteCode?: string;
  pimType?: PimType;
  bulk?: string;
}): Promise<QaResponse> {
  const state = await getState();
  const next: QaState = {
    ...state,
    siteCode: input.siteCode ?? state.siteCode,
    pimType: input.pimType ?? state.pimType,
    bulk: input.bulk ?? state.bulk,
  };
  await commitState(next);
  return { ok: true, state: next };
}

export async function handleAddEntries(): Promise<QaResponse> {
  const state = await getState();
  const lines = state.bulk
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { ok: true, state };
  const additions: QaEntry[] = lines.map((modelKeyword) => ({
    id: nextId++,
    siteCode: state.siteCode,
    modelKeyword,
    pimType: state.pimType,
    checked: false,
    status: "idle",
  }));
  const next: QaState = {
    ...state,
    entries: [...state.entries, ...additions],
    bulk: "",
    status: "",
  };
  await commitState(next);
  return { ok: true, state: next };
}

export async function handleRemoveEntry(id: number): Promise<QaResponse> {
  const state = await getState();
  const next: QaState = {
    ...state,
    entries: state.entries.filter((e) => e.id !== id),
  };
  await commitState(next);
  return { ok: true, state: next };
}

export async function handleClearEntries(): Promise<QaResponse> {
  const state = await getState();
  const next: QaState = { ...state, entries: [], status: "" };
  await commitState(next);
  return { ok: true, state: next };
}

export async function handleToggleCheck(
  id: number,
  checked: boolean,
): Promise<QaResponse> {
  const state = await getState();
  const next: QaState = {
    ...state,
    entries: state.entries.map((e) =>
      e.id === id ? { ...e, checked } : e,
    ),
  };
  await commitState(next);
  return { ok: true, state: next };
}

export async function handleSelectSucceeded(): Promise<QaResponse> {
  const state = await getState();
  const next: QaState = {
    ...state,
    entries: state.entries.map((e) =>
      e.status === "succeeded" ? { ...e, checked: true } : e,
    ),
  };
  await commitState(next);
  return { ok: true, state: next };
}

export async function handleStop(): Promise<QaResponse> {
  if (runPromise) stopRequested = true;
  return { ok: true, state: await getState() };
}

export async function handleStart(): Promise<QaResponse> {
  const current = await getState();
  if (runPromise || current.running) return { ok: true, state: current };
  if (current.entries.length === 0) return { ok: true, state: current };

  stopRequested = false;
  await commitState({ ...current, running: true, status: "Running…" });

  runPromise = runLoop().finally(() => {
    runPromise = null;
    stopRequested = false;
  });

  return { ok: true, state: await getState() };
}

async function runLoop() {
  const start = await getState();
  const ids = start.entries.map((e) => e.id);
  let succeeded = 0;
  let failed = 0;
  let stopped = false;

  for (let i = 0; i < ids.length; i++) {
    if (stopRequested) {
      stopped = true;
      break;
    }
    const id = ids[i];
    let cur = await getState();
    const entry = cur.entries.find((e) => e.id === id);
    if (!entry) continue;

    await commitState({
      ...cur,
      entries: cur.entries.map((e) =>
        e.id === id ? { ...e, status: "running" } : e,
      ),
      status: `Running… (${i + 1}/${ids.length})`,
    });

    try {
      const info = await fetchEntryInfo(entry);
      cur = await getState();
      await commitState({
        ...cur,
        entries: cur.entries.map((e) =>
          e.id === id
            ? {
                ...e,
                status: "succeeded",
                result: info,
                checked: true,
                error: undefined,
              }
            : e,
        ),
      });
      succeeded++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      cur = await getState();
      await commitState({
        ...cur,
        entries: cur.entries.map((e) =>
          e.id === id ? { ...e, status: "failed", error: message } : e,
        ),
      });
      failed++;
    }

    if (i < ids.length - 1 && !stopRequested) {
      if ((i + 1) % BATCH_SIZE === 0) {
        const rest = randBetween(5000, 10000);
        cur = await getState();
        await commitState({
          ...cur,
          status: `Batch rest… (${i + 1}/${ids.length}, pausing ${(rest / 1000).toFixed(1)}s)`,
        });
        await activeSleep(rest);
      } else {
        await activeSleep(randBetween(600, 900));
      }
    }
  }

  let finalStatus: string;
  if (stopped) {
    finalStatus = `Stopped. ${succeeded} succeeded, ${failed} failed so far.`;
  } else if (failed) {
    finalStatus = `Done. ${succeeded} succeeded, ${failed} failed.`;
  } else {
    finalStatus = `All ${succeeded} item(s) completed.`;
  }

  let cur = await getState();
  const fullySucceeded =
    !stopped && failed === 0 && succeeded === ids.length;

  if (succeeded > 0) {
    const rows = buildResultRows(cur.entries);
    try {
      await chrome.storage.session.set({
        [RESULTS_STORAGE_KEY]: { kind: "qa", rows },
      });
      await chrome.tabs.create({
        url: chrome.runtime.getURL("results.html"),
      });
    } catch (err) {
      finalStatus = `Failed to open results: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  if (fullySucceeded) {
    await commitState({
      ...cur,
      entries: [],
      bulk: "",
      running: false,
      status: finalStatus,
    });
  } else {
    await commitState({ ...cur, running: false, status: finalStatus });
  }
}

function buildResultRows(entries: QaEntry[]): QaResultRow[] {
  const colorMap = getDuplicateColorMap(entries);
  const done = entries.filter((e) => e.result || e.error);
  return done.map((e) => {
    const dupColor = colorMap[dupKey(e)] || "";
    if (e.error) {
      return {
        siteCode: e.siteCode,
        modelKeyword: e.modelKeyword,
        pimType: e.pimType,
        modelUrl: "",
        error: e.error,
        dupColor,
      };
    }
    const list = e.result?.data?.modelUrlList || [];
    const match = list.find(
      (m) => m.modelCode?.toUpperCase() === e.modelKeyword.toUpperCase(),
    );
    return {
      siteCode: e.siteCode,
      modelKeyword: e.modelKeyword,
      pimType: e.pimType,
      modelUrl: match?.modelUrl || "",
      error: "",
      dupColor,
    };
  });
}
