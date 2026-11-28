import type { ResultEnvelope } from "@/types/meta-title";

export const RESULTS_PAGE_URL = "https://chou2812.github.io/data-gen/results/";

export function resultsPageUrl(kind: ResultEnvelope["kind"]): string {
  return kind === "brief"
    ? "https://chou2812.github.io/data-gen/brief-results/"
    : RESULTS_PAGE_URL;
}

export function resultsStorageKey(tabId: number): string {
  return `results:${tabId}`;
}

export async function openResultsTab(envelope: ResultEnvelope): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.runtime?.id) return;

  // Keep the popup open until the results are stored and ready to display.
  const { id } = await chrome.tabs.create({ url: "about:blank", active: false });
  if (id === undefined) throw new Error("Could not allocate a results tab.");

  const key = resultsStorageKey(id);
  try {
    await chrome.storage.session.set({ [key]: envelope });
    await chrome.tabs.update(id, { url: resultsPageUrl(envelope.kind), active: true });
  } catch (error) {
    await Promise.allSettled([chrome.storage.session.remove(key), chrome.tabs.remove(id)]);
    throw error;
  }
}
