import type { MetaResponse } from "@/lib/meta-messages";
import {
  DEFAULT_META_STATE,
  loadMetaState,
  saveMetaState,
  type MetaJobKind,
  type MetaJobState,
} from "@/lib/meta-state";
import { SAMSUNG_BASE } from "@/lib/qa-api";
import {
  RESULTS_STORAGE_KEY,
  type CompareTitleRow,
  type MetaTitleRow,
  type ResultEnvelope,
} from "@/types/meta-title";

const OFFSCREEN_PATH = "offscreen.html";

let stateCache: MetaJobState | null = null;
let runPromise: Promise<void> | null = null;
let stopRequested = false;

async function getState(): Promise<MetaJobState> {
  if (!stateCache) stateCache = await loadMetaState();
  return stateCache;
}

async function commitState(next: MetaJobState) {
  stateCache = next;
  await saveMetaState(next);
  chrome.runtime
    .sendMessage({ type: "META_PROGRESS", state: next })
    .catch(() => {
      // No popup listener — fine.
    });
}

// ---------- Offscreen parser ----------
let offscreenReady: Promise<void> | null = null;

async function ensureOffscreen() {
  if (offscreenReady) return offscreenReady;
  offscreenReady = (async () => {
    const has = await chrome.offscreen
      .hasDocument()
      .catch(() => false);
    if (has) return;
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: [chrome.offscreen.Reason.DOM_PARSER],
      justification:
        "Parse fetched HTML to extract meta title and model code.",
    });
  })();
  return offscreenReady;
}

interface ParsedHtml {
  title: string;
  source: string;
  modelCode: string;
}

async function parseHtml(html: string, needModel: boolean): Promise<ParsedHtml> {
  await ensureOffscreen();
  const reply = (await chrome.runtime.sendMessage({
    type: "OFFSCREEN_PARSE_HTML",
    html,
    needModel,
  })) as ParsedHtml | undefined;
  if (!reply) throw new Error("Offscreen parser did not respond");
  return reply;
}

// ---------- Fetch ----------
async function fetchHtmlWithCookies(
  url: string,
  cookieOrigin?: string,
): Promise<{ ok: true; html: string } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "Invalid URL" };
  }
  const lookupOrigin = cookieOrigin || parsed.origin;
  let cookieHeader = "";
  try {
    const cookies = await chrome.cookies.getAll({ url: lookupOrigin });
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

// ---------- Handlers ----------
export async function handleGetState(): Promise<MetaResponse> {
  return { ok: true, state: await getState() };
}

export async function handleStartFetch(input: {
  flavor: "qa" | "live";
  urls: string[];
}): Promise<MetaResponse> {
  if (runPromise) {
    return { ok: true, state: await getState() };
  }
  if (input.urls.length === 0) {
    return { ok: false, error: "No URLs provided." };
  }
  const initial: MetaJobState = {
    ...DEFAULT_META_STATE,
    kind: input.flavor,
    qaUrls: input.urls,
    total: input.urls.length,
    running: true,
    status: "Starting…",
  };
  await commitState(initial);
  stopRequested = false;
  runPromise = runFetch(input.flavor, input.urls).finally(() => {
    runPromise = null;
    stopRequested = false;
  });
  return { ok: true, state: await getState() };
}

export async function handleStartCompare(input: {
  qaUrls: string[];
  liveUrls: string[];
}): Promise<MetaResponse> {
  if (runPromise) {
    return { ok: true, state: await getState() };
  }
  if (input.qaUrls.length === 0 || input.liveUrls.length === 0) {
    return { ok: false, error: "Provide URLs in both lists." };
  }
  const initial: MetaJobState = {
    ...DEFAULT_META_STATE,
    kind: "compare",
    qaUrls: input.qaUrls,
    liveUrls: input.liveUrls,
    total: input.qaUrls.length + input.liveUrls.length,
    running: true,
    status: "Starting…",
  };
  await commitState(initial);
  stopRequested = false;
  runPromise = runCompare(input.qaUrls, input.liveUrls).finally(() => {
    runPromise = null;
    stopRequested = false;
  });
  return { ok: true, state: await getState() };
}

export async function handleStop(): Promise<MetaResponse> {
  if (runPromise) stopRequested = true;
  return { ok: true, state: await getState() };
}

export async function handleReset(): Promise<MetaResponse> {
  if (runPromise) stopRequested = true;
  await commitState({ ...DEFAULT_META_STATE });
  return { ok: true, state: await getState() };
}

// ---------- Run loops ----------
async function runFetch(flavor: "qa" | "live", urls: string[]) {
  const cookieOrigin = flavor === "qa" ? SAMSUNG_BASE : undefined;
  const rows: MetaTitleRow[] = [];
  let failed = 0;
  let stopped = false;

  for (let i = 0; i < urls.length; i++) {
    if (stopRequested) {
      stopped = true;
      break;
    }
    const url = urls[i];
    const fetchRes = await fetchHtmlWithCookies(url, cookieOrigin);
    if (!fetchRes.ok) {
      failed++;
      rows.push({ url, title: "", source: "", error: fetchRes.error });
    } else {
      try {
        const parsed = await parseHtml(fetchRes.html, false);
        rows.push({
          url,
          title: parsed.title,
          source: parsed.source,
          error: "",
        });
      } catch (err) {
        failed++;
        rows.push({
          url,
          title: "",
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
      metaRows: [...rows],
      status: `Fetching… (${i + 1}/${urls.length})`,
    });
  }

  const cur = await getState();
  const finalStatus = stopped
    ? `Stopped at ${cur.done}/${cur.total}.`
    : `Done. ${rows.length - failed} succeeded, ${failed} failed.`;
  await commitState({
    ...cur,
    running: false,
    status: finalStatus,
    metaRows: [...rows],
  });

  if (!stopped && rows.length > 0) {
    const envelope: ResultEnvelope = {
      kind: "metaTitle",
      flavor,
      rows,
    };
    await openResults(envelope);
  }
}

interface CompareFetched {
  url: string;
  title: string;
  modelKey: string;
  error: string;
}

async function fetchAndParseForCompare(
  url: string,
  cookieOrigin?: string,
): Promise<CompareFetched> {
  const fetchRes = await fetchHtmlWithCookies(url, cookieOrigin);
  if (!fetchRes.ok) {
    return { url, title: "", modelKey: "", error: fetchRes.error };
  }
  try {
    const parsed = await parseHtml(fetchRes.html, true);
    return {
      url,
      title: parsed.title,
      modelKey: parsed.modelCode,
      error: "",
    };
  } catch (err) {
    return {
      url,
      title: "",
      modelKey: "",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function runCompare(qaUrls: string[], liveUrls: string[]) {
  const total = qaUrls.length + liveUrls.length;
  let done = 0;
  let failed = 0;
  let stopped = false;

  const qaResults: CompareFetched[] = [];
  for (const url of qaUrls) {
    if (stopRequested) {
      stopped = true;
      break;
    }
    const r = await fetchAndParseForCompare(url, SAMSUNG_BASE);
    qaResults.push(r);
    if (r.error) failed++;
    done++;
    const cur = await getState();
    await commitState({
      ...cur,
      done,
      failed,
      status: `Fetching QA… (${done}/${total})`,
    });
  }

  const liveResults: CompareFetched[] = [];
  if (!stopped) {
    for (const url of liveUrls) {
      if (stopRequested) {
        stopped = true;
        break;
      }
      const r = await fetchAndParseForCompare(url);
      liveResults.push(r);
      if (r.error) failed++;
      done++;
      const cur = await getState();
      await commitState({
        ...cur,
        done,
        failed,
        status: `Fetching Live… (${done}/${total})`,
      });
    }
  }

  const compareRows = buildCompareRows(qaResults, liveResults);
  const cur = await getState();
  const finalStatus = stopped
    ? `Stopped at ${done}/${total}.`
    : `Compared. ${compareRows.length} row(s), ${failed} fetch error(s).`;
  await commitState({
    ...cur,
    running: false,
    status: finalStatus,
    compareRows,
  });

  if (!stopped && compareRows.length > 0) {
    const envelope: ResultEnvelope = {
      kind: "compareTitle",
      rows: compareRows,
    };
    await openResults(envelope);
  }
}

function buildCompareRows(
  qaResults: CompareFetched[],
  liveResults: CompareFetched[],
): CompareTitleRow[] {
  const qaMap = new Map<string, CompareFetched>();
  for (const f of qaResults) {
    if (f.modelKey) qaMap.set(f.modelKey.toUpperCase(), f);
  }
  const liveMap = new Map<string, CompareFetched>();
  for (const f of liveResults) {
    if (f.modelKey) liveMap.set(f.modelKey.toUpperCase(), f);
  }

  const rows: CompareTitleRow[] = [];
  const seen = new Set<string>();

  for (const [key, qa] of qaMap) {
    seen.add(key);
    const live = liveMap.get(key);
    rows.push(makeCompareRow(key, qa, live));
  }
  for (const [key, live] of liveMap) {
    if (seen.has(key)) continue;
    rows.push(makeCompareRow(key, undefined, live));
  }
  for (const f of [...qaResults, ...liveResults]) {
    if (f.modelKey) continue;
    rows.push({
      modelKey: "",
      qaUrl: qaResults.includes(f) ? f.url : "",
      qaTitle: qaResults.includes(f) ? f.title : "",
      liveUrl: liveResults.includes(f) ? f.url : "",
      liveTitle: liveResults.includes(f) ? f.title : "",
      match: "missing",
      error: f.error || "Could not extract model code",
    });
  }
  return rows;
}

function makeCompareRow(
  key: string,
  qa: CompareFetched | undefined,
  live: CompareFetched | undefined,
): CompareTitleRow {
  const errors = [qa?.error, live?.error].filter(Boolean).join(" | ");
  let match: CompareTitleRow["match"];
  if (!qa || !live) match = "missing";
  else if (qa.title && live.title && qa.title === live.title) match = "match";
  else match = "diff";
  return {
    modelKey: key,
    qaUrl: qa?.url ?? "",
    qaTitle: qa?.title ?? "",
    liveUrl: live?.url ?? "",
    liveTitle: live?.title ?? "",
    match,
    error: errors,
  };
}

async function openResults(envelope: ResultEnvelope) {
  try {
    await chrome.storage.session.set({ [RESULTS_STORAGE_KEY]: envelope });
    await chrome.tabs.create({ url: chrome.runtime.getURL("results.html") });
  } catch {
    // Best-effort — state still has the rows; user can manually open.
  }
}

// Re-exports used by the message router.
export type { MetaJobKind };
