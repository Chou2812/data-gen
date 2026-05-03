// Extracts the page's `<meta name="title" content="...">` value. Falls back
// to `<meta property="og:title">` and finally `<title>` so we always return
// something reasonable when the explicit `name=title` tag is missing.

export interface MetaTitleResult {
  title?: string;
  source: "meta[name=title]" | "meta[property=og:title]" | "title" | "not found";
}

export function extractMetaTitle(html: string): MetaTitleResult {
  const doc = new DOMParser().parseFromString(html, "text/html");

  const named = doc.querySelector('meta[name="title"]');
  const namedContent = named?.getAttribute("content")?.trim();
  if (namedContent) return { title: namedContent, source: "meta[name=title]" };

  const og = doc.querySelector('meta[property="og:title"]');
  const ogContent = og?.getAttribute("content")?.trim();
  if (ogContent) return { title: ogContent, source: "meta[property=og:title]" };

  const titleText = doc.querySelector("title")?.textContent?.trim();
  if (titleText) return { title: titleText, source: "title" };

  return { source: "not found" };
}
