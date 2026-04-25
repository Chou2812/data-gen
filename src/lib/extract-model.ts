// Mirrors the on-page Samsung "buy CTA" lookup logic, but applied to a fetched
// HTML document. The original chooses ONE selector based on the global
// `digitalData` state; here we just try each selector in priority order and
// fall back to scraping `digitalData.product.model_code` / `model_name` from
// inline scripts.

const CTA_SELECTORS = [
  '*:not(.inner-cta) > [an-ca="ecommerce"][an-la^="top sticky bar"]',
  '[an-ca="buy cta"][an-la^="secondary"]',
  '[an-ca="buy cta"][an-la^="anchor"]',
  '[an-ca="buy cta"][an-la^="buy"]',
  '[an-ca="ecommerce"][an-la^="anchor"]',
];

const ATTRS = ["data-modelcode", "data-sku-code"] as const;

export interface ModelExtractResult {
  modelCode?: string;
  modelName?: string;
  source: string;
}

function isVal(v: string | null | undefined): v is string {
  return v != null && v !== "" && v !== "undefined";
}

function decodeEscaped(str: string): string {
  return str
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}
export function extractModelCode(html: string): ModelExtractResult {
  const doc = new DOMParser().parseFromString(html, "text/html");

  for (const sel of CTA_SELECTORS) {
    let el: Element | null = null;
    try {
      el = doc.querySelector(sel);
    } catch {
      continue;
    }
    if (!el) continue;
    for (const attr of ATTRS) {
      const v = el.getAttribute(attr);
      if (isVal(v)) return { modelCode: v, source: `${sel} [${attr}]` };
    }
  }

  const code = matchInScripts(doc, [
    /digitalData\.product\.model_code\s*=\s*["']([^"']+)["']/,
    /\bmodel_code\s*[:=]\s*["']([^"']+)["']/,
  ]);
  if (code) return { modelCode: decodeEscaped(code), source: "digitalData.product.model_code" };

  const name = matchInScripts(doc, [
    /digitalData\.product\.model_name\s*=\s*["']([^"']+)["']/,
    /\bmodel_name\s*[:=]\s*["']([^"']+)["']/,
  ]);
  if (name) return { modelName: name, source: "digitalData.product.model_name" };

  return { source: "not found" };
}

function matchInScripts(
  doc: Document,
  patterns: RegExp[],
): string | undefined {
  const scripts = Array.from(doc.querySelectorAll("script:not([src])"));
  for (const s of scripts) {
    const text = s.textContent;
    if (!text || !text.includes("digitalData")) continue;
    for (const p of patterns) {
      const m = text.match(p);
      if (m && isVal(m[1])) return m[1];
    }
  }
  return undefined;
}
