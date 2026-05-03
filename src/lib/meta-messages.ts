import type { MetaJobState } from "@/lib/meta-state";

export type MetaMessage =
  | { type: "META_GET_STATE" }
  | { type: "META_START_FETCH"; flavor: "qa" | "live"; urls: string[] }
  | { type: "META_START_COMPARE"; qaUrls: string[]; liveUrls: string[] }
  | { type: "META_STOP" }
  | { type: "META_RESET" };

export type MetaResponse =
  | { ok: true; state: MetaJobState }
  | { ok: false; error: string };

export interface MetaBroadcast {
  type: "META_PROGRESS";
  state: MetaJobState;
}

export async function sendMetaMessage(msg: MetaMessage): Promise<MetaResponse> {
  if (typeof chrome === "undefined" || !chrome.runtime?.id) {
    return { ok: false, error: "Not running inside the extension." };
  }
  return (await chrome.runtime.sendMessage(msg)) as MetaResponse;
}

export function isMetaProgress(msg: unknown): msg is MetaBroadcast {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { type?: unknown }).type === "META_PROGRESS"
  );
}
