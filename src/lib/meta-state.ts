import type {
  CompareTitleRow,
  MetaTitleKind,
  MetaTitleRow,
} from "@/types/meta-title";

export type MetaJobKind = "qa" | "live" | "compare";

// Single-job model: only one Meta Title task can run at a time. Switching
// sub-tabs in the popup never interrupts an in-flight job; users can monitor
// or stop it from any sub-tab.
export interface MetaJobState {
  kind: MetaJobKind | null;
  qaUrls: string[];
  liveUrls: string[]; // populated only when kind === "compare"
  done: number;
  total: number;
  failed: number;
  running: boolean;
  status: string;
  // Partial rows accumulate as URLs complete. They are also written into the
  // results envelope when the job finishes so the results tab shows them.
  metaRows: MetaTitleRow[];
  compareRows: CompareTitleRow[];
}

export const META_STATE_KEY = "metaJobState";

export const DEFAULT_META_STATE: MetaJobState = {
  kind: null,
  qaUrls: [],
  liveUrls: [],
  done: 0,
  total: 0,
  failed: 0,
  running: false,
  status: "",
  metaRows: [],
  compareRows: [],
};

export async function loadMetaState(): Promise<MetaJobState> {
  if (typeof chrome === "undefined" || !chrome.storage?.session) {
    return { ...DEFAULT_META_STATE };
  }
  const out = await chrome.storage.session.get(META_STATE_KEY);
  const stored = out[META_STATE_KEY] as MetaJobState | undefined;
  if (!stored) return { ...DEFAULT_META_STATE };
  // Anything marked running on load is stale — the SW that owned the loop
  // didn't survive. Clear the flag.
  return { ...stored, running: false };
}

export async function saveMetaState(state: MetaJobState): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.session) return;
  await chrome.storage.session.set({ [META_STATE_KEY]: state });
}

export function flavorForKind(kind: MetaJobKind): MetaTitleKind | null {
  if (kind === "qa") return "qa";
  if (kind === "live") return "live";
  return null;
}
