import {
  RESULTS_STORAGE_KEY,
  type ResultEnvelope,
} from "@/types/meta-title";

export async function openResultsTab(envelope: ResultEnvelope): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.runtime?.id) return;
  await chrome.storage.session.set({ [RESULTS_STORAGE_KEY]: envelope });
  await chrome.tabs.create({ url: chrome.runtime.getURL("results.html") });
}
