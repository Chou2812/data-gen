import { openResultsTab, resultsPageUrl, resultsStorageKey } from "@/lib/open-results";
import type { DataEntry } from "@/types";
import type { ResultEnvelope } from "@/types/meta-title";
import { fetchFamilyModels, fetchModelFamilies } from "@/lib/qa-api";
import type { RuntimeMessage } from "@/lib/messages";
import type { JiraMessage } from "@/lib/jira-messages";
import type { MetaMessage } from "@/lib/meta-messages";
import type { ModelMessage } from "@/lib/model-messages";
import type { QaMessage } from "@/lib/qa-messages";
import type { WorkflowMessage } from "@/lib/workflow-messages";
import {
  handleGetState as handleJiraGetState,
  handleReset as handleJiraReset,
  handleStart as handleJiraStart,
  handleStop as handleJiraStop,
} from "./jira-runner";
import {
  addEntry,
  clearEntries,
  countEntries,
  getAllEntries,
  getRecentEntries,
  removeEntry,
} from "@/lib/db";
import {
  handleAddEntries,
  handleClearEntries,
  handleGetState,
  handleRemoveEntry,
  handleSelectSucceeded,
  handleSetConfig,
  handleStart,
  handleStop,
  handleToggleCheck,
} from "./qa-runner";
import {
  handleGetState as handleMetaGetState,
  handleReset as handleMetaReset,
  handleStartCompare as handleMetaStartCompare,
  handleStartFetch as handleMetaStartFetch,
  handleStop as handleMetaStop,
} from "./meta-title-runner";
import {
  handleGetState as handleModelGetState,
  handleReset as handleModelReset,
  handleStart as handleModelStart,
  handleStop as handleModelStop,
} from "./model-lookup-runner";
import {
  handleGetState as handleWorkflowGetState,
  handleReset as handleWorkflowReset,
  handleSetConfig as handleWorkflowSetConfig,
  handleStart as handleWorkflowStart,
  handleStop as handleWorkflowStop,
} from "./workflow-runner";

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function fetchHtml(
  rawUrl: string,
  cookieOrigin?: string,
): Promise<
  | { ok: true; status: number; html: string; finalUrl: string }
  | { ok: false; error: string; status?: number }
> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: "Invalid URL" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: `Unsupported protocol: ${parsed.protocol}` };
  }

  // When cookieOrigin is set, mirror QA Gen by sourcing cookies from that
  // origin (e.g. the Samsung author host) instead of the request's own host.
  const lookupOrigin = cookieOrigin || parsed.origin;
  let cookieHeader = "";
  try {
    const cookies = await chrome.cookies.getAll({ url: lookupOrigin });
    cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  } catch {
    // best-effort — continue without cookie header
  }

  try {
    const res = await fetch(rawUrl, {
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
        status: res.status,
        error: `HTTP ${res.status} — ${body.slice(0, 200) || res.statusText}`,
      };
    }
    const html = await res.text();
    return { ok: true, status: res.status, html, finalUrl: res.url };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

type AnyMessage =
  | RuntimeMessage
  | JiraMessage
  | QaMessage
  | MetaMessage
  | ModelMessage
  | WorkflowMessage
  | { type: "GET_TAB_RESULTS" };

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.storage.session.remove(resultsStorageKey(tabId)).catch(console.error);
});

chrome.runtime.onMessage.addListener(
  (message: AnyMessage, sender, sendResponse) => {
    (async () => {
      try {
        switch (message.type) {
          case "LOOKUP_FAMILY_MODELS": {
            const result = await fetchFamilyModels(message.modelCode, message.siteCode, message.pimType);
            sendResponse({ ok: true, result });
            return;
          }
          case "OPEN_MODEL_FAMILY_RESULTS": {
            const result = await fetchModelFamilies(message.modelCodes, message.siteCode, message.pimType);
            await openResultsTab({ kind: "modelFamily", ...result });
            sendResponse({ ok: true });
            return;
          }
          case "GET_TAB_RESULTS": {
            const tabId = sender.tab?.id;
            if (
              tabId === undefined ||
              sender.url !== chrome.runtime.getURL("results.html")
            ) {
              sendResponse({ ok: false });
              return;
            }
            const key = resultsStorageKey(tabId);
            const stored = await chrome.storage.session.get(key);
            const envelope = stored[key] as ResultEnvelope | undefined;
            const matchesRoute = envelope && sender.tab?.url === resultsPageUrl(envelope.kind);
            sendResponse(matchesRoute ? { ok: true, envelope } : { ok: false });
            return;
          }
          case "ADD_ITEM": {
            const entry: DataEntry = {
              id: makeId(),
              createdAt: Date.now(),
              ...message.payload,
            };
            await addEntry(entry);
            sendResponse({ ok: true, entry });
            return;
          }
          case "GET_ITEMS": {
            const limit = message.limit ?? 500;
            const [entries, total] = await Promise.all([
              getRecentEntries(limit),
              countEntries(),
            ]);
            sendResponse({ ok: true, entries, total });
            return;
          }
          case "GET_ALL_ITEMS": {
            const entries = await getAllEntries();
            sendResponse({ ok: true, entries });
            return;
          }
          case "REMOVE_ITEM": {
            await removeEntry(message.payload.id);
            sendResponse({ ok: true });
            return;
          }
          case "CLEAR_ITEMS": {
            await clearEntries();
            sendResponse({ ok: true });
            return;
          }
          case "FETCH_HTML": {
            sendResponse(await fetchHtml(message.url, message.cookieOrigin));
            return;
          }
          case "JIRA_GET_STATE":
            sendResponse(await handleJiraGetState());
            return;
          case "JIRA_START":
            sendResponse(await handleJiraStart({ ticket: message.ticket }));
            return;
          case "JIRA_STOP":
            sendResponse(await handleJiraStop());
            return;
          case "JIRA_RESET":
            sendResponse(await handleJiraReset());
            return;
          case "QA_GET_STATE":
            sendResponse(await handleGetState());
            return;
          case "QA_SET_CONFIG":
            sendResponse(
              await handleSetConfig({
                siteCode: message.siteCode,
                pimType: message.pimType,
                bulk: message.bulk,
              }),
            );
            return;
          case "QA_ADD_ENTRIES":
            sendResponse(await handleAddEntries());
            return;
          case "QA_REMOVE_ENTRY":
            sendResponse(await handleRemoveEntry(message.id));
            return;
          case "QA_CLEAR_ENTRIES":
            sendResponse(await handleClearEntries());
            return;
          case "QA_TOGGLE_CHECK":
            sendResponse(
              await handleToggleCheck(message.id, message.checked),
            );
            return;
          case "QA_SELECT_SUCCEEDED":
            sendResponse(await handleSelectSucceeded());
            return;
          case "QA_START":
            sendResponse(await handleStart());
            return;
          case "QA_STOP":
            sendResponse(await handleStop());
            return;
          case "META_GET_STATE":
            sendResponse(await handleMetaGetState());
            return;
          case "META_START_FETCH":
            sendResponse(
              await handleMetaStartFetch({
                flavor: message.flavor,
                urls: message.urls,
              }),
            );
            return;
          case "META_START_COMPARE":
            sendResponse(
              await handleMetaStartCompare({
                qaUrls: message.qaUrls,
                liveUrls: message.liveUrls,
              }),
            );
            return;
          case "META_STOP":
            sendResponse(await handleMetaStop());
            return;
          case "META_RESET":
            sendResponse(await handleMetaReset());
            return;
          case "MODEL_GET_STATE":
            sendResponse(await handleModelGetState());
            return;
          case "MODEL_START":
            sendResponse(await handleModelStart({ urls: message.urls }));
            return;
          case "MODEL_STOP":
            sendResponse(await handleModelStop());
            return;
          case "MODEL_RESET":
            sendResponse(await handleModelReset());
            return;
          case "WORKFLOW_GET_STATE":
            sendResponse(await handleWorkflowGetState());
            return;
          case "WORKFLOW_SET_CONFIG":
            sendResponse(
              await handleWorkflowSetConfig({
                siteCode: message.siteCode,
                pimType: message.pimType,
                bulk: message.bulk,
              }),
            );
            return;
          case "WORKFLOW_START":
            sendResponse(await handleWorkflowStart());
            return;
          case "WORKFLOW_STOP":
            sendResponse(await handleWorkflowStop());
            return;
          case "WORKFLOW_RESET":
            sendResponse(await handleWorkflowReset());
            return;
        }
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  },
);
