import { extractMetaTitle } from "@/lib/extract-meta";
import { extractModelCode } from "@/lib/extract-model";

interface OffscreenParseHtmlRequest {
  type: "OFFSCREEN_PARSE_HTML";
  html: string;
  needModel: boolean;
}

interface OffscreenParseModelRequest {
  type: "OFFSCREEN_PARSE_MODEL";
  html: string;
}

function isParseHtmlRequest(msg: unknown): msg is OffscreenParseHtmlRequest {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { type?: unknown }).type === "OFFSCREEN_PARSE_HTML" &&
    typeof (msg as { html?: unknown }).html === "string"
  );
}

function isParseModelRequest(msg: unknown): msg is OffscreenParseModelRequest {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { type?: unknown }).type === "OFFSCREEN_PARSE_MODEL" &&
    typeof (msg as { html?: unknown }).html === "string"
  );
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (isParseHtmlRequest(msg)) {
    const meta = extractMetaTitle(msg.html);
    const reply = {
      ok: true,
      title: meta.title ?? "",
      source: meta.source,
      modelCode: "",
    };
    if (msg.needModel) {
      const m = extractModelCode(msg.html);
      reply.modelCode = m.modelCode ?? m.modelName ?? "";
    }
    sendResponse(reply);
    return true;
  }
  if (isParseModelRequest(msg)) {
    const m = extractModelCode(msg.html);
    sendResponse({
      modelCode: m.modelCode ?? "",
      modelName: m.modelName ?? "",
      source: m.source,
    });
    return true;
  }
  return false;
});
