import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { QaResultRow } from "@/types/qa";

type ColumnId =
  | "type"
  | "site"
  | "model"
  | "qaLink"
  | "liveLink"
  | "note";

interface Column {
  id: ColumnId;
  label: string;
  optional?: boolean;
  text: (row: QaResultRow) => string;
  jira: (row: QaResultRow) => string;
  html: (row: QaResultRow) => string;
  cell: (row: QaResultRow) => ReactNode;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function qaUrl(r: QaResultRow): string {
  return r.modelUrl ? `https://p6-qa.samsung.com${r.modelUrl}` : "";
}

function liveUrl(r: QaResultRow): string {
  return r.modelUrl ? `https://www.samsung.com${r.modelUrl}` : "";
}

function linkCell(url: string): ReactNode {
  if (!url) return <span className="text-muted-foreground">Not found</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="text-[#1428A0] hover:underline"
    >
      {url}
    </a>
  );
}

function htmlLink(url: string): string {
  if (!url) return "Not found";
  const u = escapeHtml(url);
  return `<a href="${u}">${u}</a>`;
}

function jiraLink(url: string): string {
  if (!url) return "Not found";
  return `[${url}|${url}]`;
}

const COLUMNS: Column[] = [
  {
    id: "type",
    label: "Type",
    text: (r) => r.pimType,
    jira: (r) => r.pimType,
    html: (r) => escapeHtml(r.pimType),
    cell: (r) => (
      <span
        className={cn(
          "inline-block rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase",
          r.pimType === "b2c"
            ? "bg-blue-100 text-blue-700"
            : "bg-amber-100 text-amber-800",
        )}
      >
        {r.pimType}
      </span>
    ),
  },
  {
    id: "site",
    label: "Site",
    text: (r) => r.siteCode,
    jira: (r) => r.siteCode,
    html: (r) => escapeHtml(r.siteCode),
    cell: (r) => r.siteCode,
  },
  {
    id: "model",
    label: "Model",
    text: (r) => r.modelKeyword,
    jira: (r) => r.modelKeyword,
    html: (r) => escapeHtml(r.modelKeyword),
    cell: (r) => r.modelKeyword,
  },
  {
    id: "qaLink",
    label: "QA Link",
    text: (r) => qaUrl(r) || "Not found",
    jira: (r) => jiraLink(qaUrl(r)),
    html: (r) => htmlLink(qaUrl(r)),
    cell: (r) => linkCell(qaUrl(r)),
  },
  {
    id: "liveLink",
    label: "Live Link",
    text: (r) => liveUrl(r) || "Not found",
    jira: (r) => jiraLink(liveUrl(r)),
    html: (r) => htmlLink(liveUrl(r)),
    cell: (r) => linkCell(liveUrl(r)),
  },
  {
    id: "note",
    label: "Note",
    optional: true,
    text: (r) => (r.error ? r.error : r.dupColor ? "Duplicate" : ""),
    jira: (r) => (r.error ? r.error : r.dupColor ? "Duplicate" : ""),
    html: (r) =>
      r.error
        ? `<span style="color:#dc2626">${escapeHtml(r.error)}</span>`
        : r.dupColor
          ? "Duplicate"
          : "",
    cell: (r) =>
      r.error ? (
        <span className="text-destructive">{r.error}</span>
      ) : r.dupColor ? (
        <span className="text-muted-foreground">⚠ Duplicate</span>
      ) : (
        ""
      ),
  },
];

export function Results() {
  const [rows, setRows] = useState<QaResultRow[] | null>(null);
  const [activeTab, setActiveTab] = useState("all");

  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.session) {
      setRows([]);
      return;
    }
    chrome.storage.session.get("pimResults", (out) => {
      setRows((out.pimResults as QaResultRow[] | undefined) ?? []);
    });
  }, []);

  const deduped = useMemo<QaResultRow[]>(() => {
    if (!rows) return [];
    const seen = new Set<string>();
    return rows
      .filter((r) => {
        const key = `${r.pimType}|${r.siteCode}|${r.modelKeyword.toUpperCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((r) => ({ ...r, dupColor: "" }));
  }, [rows]);

  if (rows === null) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  const tabs: TabItem[] = [
    {
      id: "all",
      label: "All results",
      content: (
        <ResultsTable
          rows={rows}
          includeNote
          emptyMessage="No results found."
        />
      ),
    },
    {
      id: "deduped",
      label: "Deduplicated",
      content: (
        <ResultsTable
          rows={deduped}
          includeNote={false}
          emptyMessage="No results found."
          countSuffix={
            rows.length - deduped.length > 0
              ? ` — ${rows.length - deduped.length} duplicate(s) removed`
              : ""
          }
        />
      ),
    },
  ];

  return (
    <div className="text-sm">
      <h1 className="mb-4 text-lg font-semibold">QA Generation — Results</h1>
      <Tabs items={tabs} value={activeTab} onChange={setActiveTab} />
    </div>
  );
}

function ResultsTable({
  rows,
  includeNote,
  emptyMessage,
  countSuffix = "",
}: {
  rows: QaResultRow[];
  includeNote: boolean;
  emptyMessage: string;
  countSuffix?: string;
}) {
  const availableColumns = useMemo(
    () => COLUMNS.filter((c) => includeNote || c.id !== "note"),
    [includeNote],
  );

  const [selected, setSelected] = useState<Set<ColumnId>>(
    () =>
      new Set(availableColumns.length > 0 ? [availableColumns[0].id] : []),
  );
  const [excelCopied, setExcelCopied] = useState(false);
  const [jiraCopied, setJiraCopied] = useState(false);

  const activeColumns = availableColumns.filter((c) => selected.has(c.id));

  function toggleColumn(id: ColumnId) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size === 1) return prev; // keep at least one column
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function flash(setter: (v: boolean) => void) {
    setter(true);
    setTimeout(() => setter(false), 2000);
  }

  async function copyExcel() {
    if (rows.length === 0 || activeColumns.length === 0) return;
    const headerHtml =
      "<tr>" +
      activeColumns
        .map((c) => `<th>${escapeHtml(c.label)}</th>`)
        .join("") +
      "</tr>";
    const bodyHtml = rows
      .map(
        (r) =>
          "<tr>" +
          activeColumns.map((c) => `<td>${c.html(r)}</td>`).join("") +
          "</tr>",
      )
      .join("");
    const html = `<table>${headerHtml}${bodyHtml}</table>`;

    const headers = activeColumns.map((c) => c.label).join("\t");
    const body = rows
      .map((r) => activeColumns.map((c) => c.text(r)).join("\t"))
      .join("\n");
    const tsv = `${headers}\n${body}`;

    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([tsv], { type: "text/plain" }),
        }),
      ]);
      flash(setExcelCopied);
    } catch {
      await navigator.clipboard.writeText(tsv);
      flash(setExcelCopied);
    }
  }

  function copyJira() {
    if (rows.length === 0 || activeColumns.length === 0) return;
    const headers = activeColumns.map((c) => c.label);
    const headerRow = "||" + headers.join("||") + "||";
    const lines = rows.map(
      (r) => "|" + activeColumns.map((c) => c.jira(r)).join("|") + "|",
    );
    void navigator.clipboard
      .writeText([headerRow, ...lines].join("\n"))
      .then(() => flash(setJiraCopied));
  }

  return (
    <div className="pt-4">
      <div className="mb-3 flex items-center gap-3">
        <Button
          onClick={copyExcel}
          disabled={rows.length === 0 || activeColumns.length === 0}
          className={cn(excelCopied && "bg-green-600 hover:bg-green-600")}
        >
          {excelCopied ? "Copied!" : "Copy for Excel"}
        </Button>
        <Button
          onClick={copyJira}
          disabled={rows.length === 0 || activeColumns.length === 0}
          className={cn(
            "bg-[#0052cc] hover:bg-[#0052cc]/90",
            jiraCopied && "bg-green-600 hover:bg-green-600",
          )}
        >
          {jiraCopied ? "Copied!" : "Copy for Jira"}
        </Button>
        <span className="text-xs text-muted-foreground">
          {rows.length} item(s){countSuffix} — click a column to include it in
          copy
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="py-5 text-muted-foreground">{emptyMessage}</p>
      ) : (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              {availableColumns.map((c) => {
                const isOn = selected.has(c.id);
                return (
                  <th
                    key={c.id}
                    onClick={() => toggleColumn(c.id)}
                    title={
                      isOn
                        ? "Click to exclude from copy"
                        : "Click to include in copy"
                    }
                    className={cn(
                      "cursor-pointer select-none whitespace-nowrap border border-border px-2.5 py-1.5 text-left transition-colors",
                      isOn
                        ? "bg-[#1428A0] text-white"
                        : "bg-muted text-muted-foreground hover:bg-muted/70",
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-block size-1.5 rounded-full",
                          isOn ? "bg-white" : "bg-muted-foreground/40",
                        )}
                      />
                      {c.label}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const cellStyle = row.dupColor
                ? { background: row.dupColor }
                : undefined;
              return (
                <tr
                  key={`${row.pimType}-${row.siteCode}-${row.modelKeyword}-${i}`}
                >
                  {availableColumns.map((c) => {
                    const isOn = selected.has(c.id);
                    return (
                      <td
                        key={c.id}
                        className={cn(
                          "break-all border border-border px-2.5 py-1.5",
                          isOn && !row.dupColor && "bg-[#1428A0]/5",
                        )}
                        style={cellStyle}
                      >
                        <div className={cn(!isOn && "opacity-40")}>
                          {c.cell(row)}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
