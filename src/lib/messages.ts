import type { DataEntry, NewDataEntry } from "@/types";

export type RuntimeMessage =
  | { type: "ADD_ITEM"; payload: NewDataEntry }
  | { type: "GET_ITEMS"; limit?: number }
  | { type: "GET_ALL_ITEMS" }
  | { type: "REMOVE_ITEM"; payload: { id: string } }
  | { type: "CLEAR_ITEMS" }
  | { type: "FETCH_HTML"; url: string; cookieOrigin?: string };

export type RuntimeResponse<T extends RuntimeMessage["type"]> =
  T extends "ADD_ITEM"
    ? { ok: true; entry: DataEntry } | { ok: false; error: string }
    : T extends "GET_ITEMS"
      ?
          | { ok: true; entries: DataEntry[]; total: number }
          | { ok: false; error: string }
      : T extends "GET_ALL_ITEMS"
        ? { ok: true; entries: DataEntry[] } | { ok: false; error: string }
        : T extends "REMOVE_ITEM" | "CLEAR_ITEMS"
          ? { ok: true } | { ok: false; error: string }
          : T extends "FETCH_HTML"
            ?
                | { ok: true; status: number; html: string; finalUrl: string }
                | { ok: false; error: string; status?: number }
            : never;

export async function sendMessage<T extends RuntimeMessage>(
  msg: T,
): Promise<RuntimeResponse<T["type"]>> {
  const res = (await chrome.runtime.sendMessage(msg)) as RuntimeResponse<
    T["type"]
  >;
  return res;
}
