import * as XLSX from "xlsx";

import type { BriefResultRow } from "@/types/brief";

interface RichRun {
  text: string;
  bold?: boolean;
  blue?: boolean;
}

const BLUE = "#006bea";
const BANNER_HEADER = "copybuypagebanner";
const BRIEF_HEADERS = new Set(["briefasis", "briefinput", "brief"]);
const MODEL_HEADERS = new Set(["modelcode", "modelcodes", "sku"]);
const LINK_HEADERS = new Set(["tnc", "tncurl", "tnclink", "termsandconditionsurl"]);
const normalizeHeader = (value: unknown) => String(value ?? "").toLowerCase().replace(/[^a-z]/g, "");

export function escapeBriefHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function briefLink(value: string): string | undefined {
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    // Only an absolute web URL can be used as the link.
  }
}

function isBlue(color: string): boolean {
  if (!/^[a-f0-9]{6,8}$/i.test(color)) return false;
  const rgb = color.slice(-6);
  const red = parseInt(rgb.slice(0, 2), 16);
  const green = parseInt(rgb.slice(2, 4), 16);
  const blue = parseInt(rgb.slice(4, 6), 16);
  return blue > green + 10 && blue > red + 45;
}

function getRuns(cell: XLSX.CellObject, theme: readonly { rgb?: string }[]): RichRun[] {
  if (typeof cell.r === "string") {
    const xml = new DOMParser().parseFromString(`<runs>${cell.r}</runs>`, "application/xml");
    const runs = Array.from(xml.documentElement.children)
      .filter((node) => node.localName === "r")
      .map((node) => {
        const properties = node.querySelector("rPr");
        const bold = properties?.querySelector("b");
        const color = properties?.querySelector("color");
        const themeIndex = color?.getAttribute("theme");
        return {
          text: (node.querySelector("t")?.textContent ?? "").replace(/\r\n?/g, "\n"),
          bold: Boolean(bold && !["0", "false"].includes(bold.getAttribute("val") ?? "")),
          blue: isBlue(color?.getAttribute("rgb") ?? theme[Number(themeIndex ?? -1)]?.rgb ?? ""),
        };
      });
    if (runs.length) return runs;
  }
  return [{ text: String(cell.v ?? "").replace(/\r\n?/g, "\n") }];
}

function convertBrief(runs: RichRun[], url?: string) {
  let offset = 0;
  const indexed = runs.map((run) => {
    const start = offset;
    offset += run.text.length;
    return { ...run, start, end: offset };
  });
  const text = runs.map((run) => run.text).join("");
  const sub = /^[ \t]*sub[ -]?headline[ \t]*:[ \t]*/im.exec(text);
  const head = /^[ \t]*headline[ \t]*:[ \t]*/im.exec(text);
  const headline = head
    ? text.slice(head.index + head[0].length, sub?.index ?? undefined)
      .split(/\n|<br\s*\/?>/i)[0].trim()
    : "";
  const start = sub ? sub.index + sub[0].length : head ? text.length : 0;
  const subText = text.slice(start).replace(/\n[ \t]*\n\s*"\s*$/, "");
  const content = subText.replace(/^(?:\s|<br\s*\/?>)+|(?:\s|<br\s*\/?>)+$/gi, "");
  const contentStart = start + subText.indexOf(content);
  const termsPattern = /\b(?:T\s*&\s*Cs?|TnC|Terms and Conditions)(?:\s+apply)?\b/gi;

  function styled(from: number, to: number): string {
    return indexed.map((run) => {
      const left = Math.max(contentStart + from, run.start);
      const right = Math.min(contentStart + to, run.end);
      if (right <= left) return "";
      const plain = text.slice(left, right);
      let html = escapeBriefHtml(plain);
      if (!plain.trim()) return html;
      if (run.bold) html = `<b>${html}</b>`;
      if (run.blue) html = `<span style="color:${BLUE};">${html}</span>`;
      return html;
    }).join("");
  }

  function renderText(from: number, to: number): string {
    if (!url) return styled(from, to);
    let cursor = from;
    let html = "";
    for (const term of content.slice(from, to).matchAll(termsPattern)) {
      const left = from + term.index;
      const right = left + term[0].length;
      html += styled(cursor, left) + `<a href="${escapeBriefHtml(url)}">${styled(left, right)}</a>`;
      cursor = right;
    }
    return html + styled(cursor, to);
  }

  let html = "";
  let cursor = 0;
  for (const separator of content.matchAll(/[ \t]*(?:(?:<br\s*\/?>|\n)[ \t]*)+/gi)) {
    const explicit = separator[0].match(/<br\s*\/?>/gi)?.length ?? 0;
    const breaks = explicit || (separator[0].match(/\n/g)?.length ?? 0);
    html += renderText(cursor, separator.index) + "<br>".repeat(breaks) + "\n";
    cursor = separator.index + separator[0].length;
  }
  return {
    headline,
    subheadline: html + renderText(cursor, content.length),
    needsLink: !url && new RegExp(termsPattern.source, "i").test(content),
  };
}

export function readBriefWorkbook(buffer: ArrayBuffer, defaultLink: string): BriefResultRow[] {
  const fallback = briefLink(defaultLink);
  if (defaultLink.trim() && !fallback) throw new Error("Enter a valid HTTP or HTTPS TnC URL.");
  const workbook = XLSX.read(buffer, { cellHTML: false, cellStyles: true }) as XLSX.WorkBook & {
    Themes?: { themeElements?: { clrScheme?: { rgb?: string }[] } };
  };
  const theme = workbook.Themes?.themeElements?.clrScheme ?? [];
  const results: BriefResultRow[] = [];
  let foundHeader = false;

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const cells = Object.keys(sheet).filter((key) => /^[A-Z]+\d+$/.test(key))
      .map((key) => ({ ...XLSX.utils.decode_cell(key), cell: sheet[key] }))
      .sort((a, b) => a.r - b.r || a.c - b.c);
    const header = cells.find(({ cell }) => normalizeHeader(cell.v) === BANNER_HEADER)
      ?? cells.find(({ cell }) => BRIEF_HEADERS.has(normalizeHeader(cell.v)));
    if (!header) continue;
    foundHeader = true;
    const headers = cells.filter(({ r }) => r === header.r);
    const linkColumn = headers.find(({ cell }) => LINK_HEADERS.has(normalizeHeader(cell.v)))?.c;
    const modelColumn = headers.find(({ cell }) => MODEL_HEADERS.has(normalizeHeader(cell.v)))?.c
      ?? headers.find(({ cell }) => normalizeHeader(cell.v) === "item")?.c;
    const mergedBannerEnds = new Map(
      (sheet["!merges"] ?? []).filter(({ s }) => s.c === header.c).map(({ s, e }) => [s.r, e.r]),
    );

    for (const { r, c, cell } of cells) {
      if (r <= header.r || c !== header.c || !String(cell.v ?? "").trim()) continue;
      const linkCell = linkColumn === undefined ? undefined : sheet[XLSX.utils.encode_cell({ r, c: linkColumn })];
      const linkInput = String(linkCell?.l?.Target ?? linkCell?.v ?? "").trim();
      const link = linkInput ? briefLink(linkInput) : fallback;
      const modelCodes = new Set<string>();
      if (modelColumn !== undefined) {
        const lastRow = mergedBannerEnds.get(r) ?? r;
        for (let row = r; row <= lastRow; row++) {
          const modelCell = sheet[XLSX.utils.encode_cell({ r: row, c: modelColumn })];
          const code = String(modelCell?.w ?? modelCell?.v ?? "").trim();
          if (code) modelCodes.add(code);
        }
      }
      const runs = getRuns(cell, theme);
      const { headline, subheadline, needsLink } = convertBrief(runs, link);
      results.push({
        id: `${name}:${r + 1}`,
        source: `${name}, row ${r + 1}`,
        modelCodes: [...modelCodes],
        briefInput: runs.map((run) => run.text).join(""),
        headline,
        subheadline,
        warning: linkInput && !link ? "Invalid TnC URL in this row." : needsLink ? "No TnC URL provided." : undefined,
      });
    }
  }

  if (!foundHeader) throw new Error('The workbook needs a "Copy Buy Page Banner", "Brief as is", or "Brief input" column.');
  if (!results.length) throw new Error("No briefs were found below the column header.");
  return results;
}
