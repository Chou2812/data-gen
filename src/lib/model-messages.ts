import type { ModelJobState } from "@/lib/model-lookup-state";

export type ModelMessage =
  | { type: "MODEL_GET_STATE" }
  | { type: "MODEL_START"; urls: string[] }
  | { type: "MODEL_STOP" }
  | { type: "MODEL_RESET" };

export type ModelResponse =
  | { ok: true; state: ModelJobState }
  | { ok: false; error: string };

export interface ModelBroadcast {
  type: "MODEL_PROGRESS";
  state: ModelJobState;
}

export async function sendModelMessage(
  msg: ModelMessage,
): Promise<ModelResponse> {
  if (typeof chrome === "undefined" || !chrome.runtime?.id) {
    return { ok: false, error: "Not running inside the extension." };
  }
  return (await chrome.runtime.sendMessage(msg)) as ModelResponse;
}

export function isModelProgress(msg: unknown): msg is ModelBroadcast {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { type?: unknown }).type === "MODEL_PROGRESS"
  );
}
