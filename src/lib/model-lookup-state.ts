export interface ModelLookupRow {
  url: string;
  modelCode: string;
  modelName: string;
  source: string;
  error: string;
}

export interface ModelJobState {
  urls: string[];
  rows: ModelLookupRow[];
  done: number;
  total: number;
  failed: number;
  running: boolean;
  status: string;
}

export const MODEL_STATE_KEY = "modelLookupState";

export const DEFAULT_MODEL_STATE: ModelJobState = {
  urls: [],
  rows: [],
  done: 0,
  total: 0,
  failed: 0,
  running: false,
  status: "",
};

export async function loadModelState(): Promise<ModelJobState> {
  if (typeof chrome === "undefined" || !chrome.storage?.session) {
    return { ...DEFAULT_MODEL_STATE };
  }
  const out = await chrome.storage.session.get(MODEL_STATE_KEY);
  const stored = out[MODEL_STATE_KEY] as ModelJobState | undefined;
  if (!stored) return { ...DEFAULT_MODEL_STATE };
  // SW that owned the loop is gone — running flag is stale.
  return { ...stored, running: false };
}

export async function saveModelState(state: ModelJobState): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.session) return;
  await chrome.storage.session.set({ [MODEL_STATE_KEY]: state });
}
