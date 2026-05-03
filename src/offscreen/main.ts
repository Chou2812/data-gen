import { extractMetaTitle } from "@/lib/extract-meta";
import { extractModelCode } from "@/lib/extract-model";

interface OffscreenParseRequest {
  type: "OFFSCREEN_PARSE_HTML";
  html: string;
  needModel: boolean;
}

interface OffscreenParseResponse {
  ok: true;
  title: string;
  source: string;
  modelCode: string;
}

function isParseRequest(msg: unknown): msg is OffscreenParseRequest {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { type?: unknown }).type === "OFFSCREEN_PARSE_HTML" &&
    typeof (msg as { html?: unknown }).html === "string"
  );
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!isParseRequest(msg)) return false;
  const meta = extractMetaTitle(msg.html);
  const result: OffscreenParseResponse = {
    ok: true,
    title: meta.title ?? "",
    source: meta.source,
    modelCode: "",
  };
  if (msg.needModel) {
    const m = extractModelCode(msg.html);
    result.modelCode = m.modelCode ?? m.modelName ?? "";
  }
  sendResponse(result);
  return true;
});
