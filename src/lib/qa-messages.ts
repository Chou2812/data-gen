import type { QaState } from "@/lib/qa-state";
import type { PimType } from "@/types/qa";

export type QaMessage =
  | { type: "QA_GET_STATE" }
  | {
      type: "QA_SET_CONFIG";
      siteCode?: string;
      pimType?: PimType;
      bulk?: string;
    }
  | { type: "QA_ADD_ENTRIES" }
  | { type: "QA_REMOVE_ENTRY"; id: number }
  | { type: "QA_CLEAR_ENTRIES" }
  | { type: "QA_TOGGLE_CHECK"; id: number; checked: boolean }
  | { type: "QA_SELECT_SUCCEEDED" }
  | { type: "QA_START" }
  | { type: "QA_STOP" };

export type QaResponse =
  | { ok: true; state: QaState }
  | { ok: false; error: string };

export interface QaBroadcast {
  type: "QA_PROGRESS";
  state: QaState;
}

export function isExtensionContext(): boolean {
  return (
    typeof chrome !== "undefined" &&
    !!chrome.runtime &&
    !!chrome.runtime.id
  );
}

export async function sendQaMessage(msg: QaMessage): Promise<QaResponse> {
  if (!isExtensionContext()) {
    return { ok: false, error: "Not running inside the extension." };
  }
  return (await chrome.runtime.sendMessage(msg)) as QaResponse;
}

export function isQaProgress(msg: unknown): msg is QaBroadcast {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { type?: unknown }).type === "QA_PROGRESS"
  );
}
