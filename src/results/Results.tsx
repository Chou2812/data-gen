import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";

import { BriefResults } from "./BriefResults";
import { Button } from "@/components/ui/button";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import type { JiraRow } from "@/lib/jira";
import type { ModelFamilyResultRow, QaResultRow } from "@/types/qa";
import type {
  CompareTitleRow,
  MetaTitleRow,
  ModelLookupResultRow,
  ResultEnvelope,
  WorkflowResultRow,
} from "@/types/meta-title";

interface Column<Row> {
  id: string;
  label: string;
  text: (row: Row) => string;
  jira: (row: Row) => string;
  html: (row: Row) => string;
  cell: (row: Row) => ReactNode;
  rowBg?: (row: Row) => string | undefined;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function externalLink(url: string): ReactNode {
  if (!url) return <span className="text-muted-foreground">Not found</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="text-primary hover:underline"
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

// ---------- QA columns ----------
function qaUrl(r: QaResultRow): string {
  return r.modelUrl ? `https://p6-qa.samsung.com${r.modelUrl}` : "";
}
function liveUrl(r: QaResultRow): string {
  return r.modelUrl ? `https://www.samsung.com${r.modelUrl}` : "";
}

const QA_COLUMNS: Column<QaResultRow>[] = [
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
    rowBg: (r) => r.dupColor || undefined,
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
    cell: (r) => externalLink(qaUrl(r)),
  },
  {
    id: "liveLink",
    label: "Live Link",
    text: (r) => liveUrl(r) || "Not found",
    jira: (r) => jiraLink(liveUrl(r)),
    html: (r) => htmlLink(liveUrl(r)),
    cell: (r) => externalLink(liveUrl(r)),
  },
  {
    id: "note",
    label: "Note",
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

// ---------- Meta Title columns ----------
const META_COLUMNS: Column<MetaTitleRow>[] = [
  {
    id: "url",
    label: "URL",
    text: (r) => r.url,
    jira: (r) => jiraLink(r.url),
    html: (r) => htmlLink(r.url),
    cell: (r) => externalLink(r.url),
  },
  {
    id: "title",
    label: "Meta Title",
    text: (r) => r.title || (r.error ? "" : "Not found"),
    jira: (r) => r.title || (r.error ? "" : "Not found"),
    html: (r) => escapeHtml(r.title || (r.error ? "" : "Not found")),
    cell: (r) =>
      r.title ? (
        r.title
      ) : (
        <span className="text-muted-foreground">Not found</span>
      ),
  },
  {
    id: "source",
    label: "Source",
    text: (r) => r.source,
    jira: (r) => r.source,
    html: (r) => escapeHtml(r.source),
    cell: (r) => (
      <span className="text-[11px] text-muted-foreground">{r.source}</span>
    ),
  },
  {
    id: "note",
    label: "Note",
    text: (r) => r.error,
    jira: (r) => r.error,
    html: (r) =>
      r.error ? `<span style="color:#dc2626">${escapeHtml(r.error)}</span>` : "",
    cell: (r) =>
      r.error ? <span className="text-destructive">{r.error}</span> : "",
  },
];

const FAMILY_GROUP_COLORS = [
  "#e5efff", "#e1f5e9", "#fff0d8", "#f0e7ff", "#fce6eb", "#ddf3f4",
];

const MODEL_FAMILY_COLUMNS: Column<ModelFamilyResultRow>[] = [
  {
    id: "modelCode",
    label: "Model Code",
    text: (row) => row.modelCode,
    jira: (row) => row.modelCode,
    html: (row) => escapeHtml(row.modelCode),
    cell: (row) => <span className="font-mono font-semibold">{row.modelCode}</span>,
  },
  {
    id: "familyName",
    label: "Family Name",
    text: (row) => row.familyName,
    jira: (row) => row.familyName,
    html: (row) => escapeHtml(row.familyName),
    cell: (row) => row.familyName,
  },
];

// ---------- Model Lookup columns ----------
const MODEL_COLUMNS: Column<ModelLookupResultRow>[] = [
  {
    id: "url",
    label: "URL",
    text: (r) => r.url,
    jira: (r) => jiraLink(r.url),
    html: (r) => htmlLink(r.url),
    cell: (r) => externalLink(r.url),
  },
  {
    id: "modelCode",
    label: "Model Code",
    text: (r) => r.modelCode || (r.error ? "" : "Not found"),
    jira: (r) => r.modelCode || (r.error ? "" : "Not found"),
    html: (r) => escapeHtml(r.modelCode || (r.error ? "" : "Not found")),
    cell: (r) =>
      r.modelCode ? (
        <span className="font-mono font-semibold">{r.modelCode}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "modelName",
    label: "Model Name",
    text: (r) => r.modelName,
    jira: (r) => r.modelName,
    html: (r) => escapeHtml(r.modelName),
    cell: (r) =>
      r.modelName ? (
        <span className="font-mono">{r.modelName}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "source",
    label: "Source",
    text: (r) => r.source,
    jira: (r) => r.source,
    html: (r) => escapeHtml(r.source),
    cell: (r) => (
      <span className="text-[11px] text-muted-foreground">{r.source}</span>
    ),
  },
  {
    id: "note",
    label: "Note",
    text: (r) => r.error,
    jira: (r) => r.error,
    html: (r) =>
      r.error ? `<span style="color:#dc2626">${escapeHtml(r.error)}</span>` : "",
    cell: (r) =>
      r.error ? <span className="text-destructive">{r.error}</span> : "",
  },
];

// ---------- Jira columns ----------
const JIRA_COLUMNS: Column<JiraRow>[] = [
  {
    id: "relationship",
    label: "Issue Link",
    text: (r) => r.relationship,
    jira: (r) => r.relationship,
    html: (r) => escapeHtml(r.relationship),
    cell: (r) => r.relationship,
  },
  {
    id: "key",
    label: "Jira ID",
    text: (r) => r.key,
    jira: (r) => `[${r.key}|${r.issueUrl}]`,
    html: (r) => `<a href="${escapeHtml(r.issueUrl)}">${escapeHtml(r.key)}</a>`,
    cell: (r) => (
      <a
        href={r.issueUrl}
        target="_blank"
        rel="noreferrer"
        className="font-mono font-semibold text-primary hover:underline"
      >
        {r.key}
      </a>
    ),
  },
  {
    id: "title",
    label: "Jira Title",
    text: (r) => r.title,
    jira: (r) => r.title,
    html: (r) => escapeHtml(r.title),
    cell: (r) => r.title,
  },
  {
    id: "result",
    label: "Result",
    text: (r) => r.url || "Not found",
    jira: (r) => jiraLink(r.url),
    html: (r) => htmlLink(r.url),
    cell: (r) => externalLink(r.url),
  },
  {
    id: "commentUrls",
    label: "Comment URL",
    text: (r) => r.urls.join("\n") || "Not found",
    jira: (r) => r.urls.map(jiraLink).join("\n") || "Not found",
    html: (r) => r.urls.map(htmlLink).join("<br>") || "Not found",
    cell: (r) =>
      r.urls.length ? (
        <div className="space-y-1">
          {r.urls.map((url) => (
            <div key={url}>{externalLink(url)}</div>
          ))}
        </div>
      ) : (
        <span className="text-muted-foreground">Not found</span>
      ),
  },
  {
    id: "commentDate",
    label: "Comment Date",
    text: (r) => r.commentDate,
    jira: (r) => r.commentDate,
    html: (r) => escapeHtml(r.commentDate),
    cell: (r) =>
      r.commentDate || <span className="text-muted-foreground">—</span>,
  },
  {
    id: "note",
    label: "Status",
    text: (r) =>
      r.error || (r.url ? "OK" : "No URL from SAMSUNGDOTCOM"),
    jira: (r) =>
      r.error || (r.url ? "OK" : "No URL from SAMSUNGDOTCOM"),
    html: (r) =>
      escapeHtml(r.error || (r.url ? "OK" : "No URL from SAMSUNGDOTCOM")),
    cell: (r) =>
      r.error ? (
        <span className="text-destructive">{r.error}</span>
      ) : (
        <span className={r.url ? "text-emerald-700" : "text-muted-foreground"}>
          {r.url ? "OK" : "No URL from SAMSUNGDOTCOM"}
        </span>
      ),
  },
];

// ---------- Workflow columns ----------
function workflowStatusBadge(status: string): ReactNode {
  if (!status) return <span className="text-muted-foreground">—</span>;
  const upper = status.toUpperCase();
  let cls = "bg-muted text-muted-foreground";
  if (upper === "RUNNING") cls = "bg-blue-100 text-blue-700";
  else if (upper === "SUSPENDED") cls = "bg-amber-100 text-amber-800";
  else if (upper === "COMPLETED") cls = "bg-emerald-100 text-emerald-700";
  else if (upper === "ABORTED") cls = "bg-red-100 text-red-700";
  else if (upper.startsWith("NO ACTIVE"))
    cls = "bg-slate-100 text-slate-600";
  return (
    <span
      className={cn(
        "inline-block rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase",
        cls,
      )}
    >
      {status}
    </span>
  );
}

const WORKFLOW_COLUMNS: Column<WorkflowResultRow>[] = [
  {
    id: "model",
    label: "Model",
    text: (r) => r.modelKeyword,
    jira: (r) => r.modelKeyword,
    html: (r) => escapeHtml(r.modelKeyword),
    cell: (r) => <span className="font-mono">{r.modelKeyword}</span>,
  },
  {
    id: "modelCode",
    label: "Found Code",
    text: (r) => r.modelCode,
    jira: (r) => r.modelCode,
    html: (r) => escapeHtml(r.modelCode),
    cell: (r) =>
      r.modelCode ? (
        <span className="font-mono text-[11px]">{r.modelCode}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "marketingName",
    label: "Family",
    text: (r) => r.marketingName,
    jira: (r) => r.marketingName,
    html: (r) => escapeHtml(r.marketingName),
    cell: (r) =>
      r.marketingName ? (
        r.marketingName
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "pageUrl",
    label: "Page URL",
    text: (r) => r.pageUrl || (r.error ? "" : "Not found"),
    jira: (r) => r.pageUrl || (r.error ? "" : "Not found"),
    html: (r) => escapeHtml(r.pageUrl || (r.error ? "" : "Not found")),
    cell: (r) =>
      r.pageUrl ? (
        <span className="font-mono text-[11px]">{r.pageUrl}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "title",
    label: "Workflow Title",
    text: (r) => r.workflowTitle,
    jira: (r) => r.workflowTitle,
    html: (r) => escapeHtml(r.workflowTitle),
    cell: (r) =>
      r.workflowTitle ? (
        r.workflowTitle
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "status",
    label: "Status",
    text: (r) => r.status,
    jira: (r) => r.status,
    html: (r) => escapeHtml(r.status),
    cell: (r) => workflowStatusBadge(r.status),
  },
  {
    id: "startTime",
    label: "Start Time",
    text: (r) => r.startTime,
    jira: (r) => r.startTime,
    html: (r) => escapeHtml(r.startTime),
    cell: (r) =>
      r.startTime ? (
        <span className="text-[11px]">{r.startTime}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "requestTitle",
    label: "Request Title",
    text: (r) => r.requestTitle,
    jira: (r) => r.requestTitle,
    html: (r) => escapeHtml(r.requestTitle),
    cell: (r) =>
      r.requestTitle ? (
        <span className="text-[11px]">{r.requestTitle}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    id: "note",
    label: "Note",
    text: (r) => r.error,
    jira: (r) => r.error,
    html: (r) =>
      r.error ? `<span style="color:#dc2626">${escapeHtml(r.error)}</span>` : "",
    cell: (r) =>
      r.error ? <span className="text-destructive">{r.error}</span> : "",
  },
];

// ---------- Compare Title columns ----------
function matchBadge(m: CompareTitleRow["match"]): ReactNode {
  if (m === "match")
    return (
      <span className="inline-block rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
        match
      </span>
    );
  if (m === "diff")
    return (
      <span className="inline-block rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700">
        diff
      </span>
    );
  return (
    <span className="inline-block rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-700">
      missing
    </span>
  );
}

const COMPARE_COLUMNS: Column<CompareTitleRow>[] = [
  {
    id: "key",
    label: "Model Key",
    text: (r) => r.modelKey,
    jira: (r) => r.modelKey,
    html: (r) => escapeHtml(r.modelKey),
    cell: (r) => <span className="font-mono">{r.modelKey || "—"}</span>,
    rowBg: (r) =>
      r.match === "diff"
        ? "rgba(254, 226, 226, 0.55)"
        : r.match === "missing"
          ? "rgba(254, 243, 199, 0.55)"
          : undefined,
  },
  {
    id: "match",
    label: "Match",
    text: (r) => r.match,
    jira: (r) => r.match,
    html: (r) => escapeHtml(r.match),
    cell: (r) => matchBadge(r.match),
  },
  {
    id: "qaUrl",
    label: "QA URL",
    text: (r) => r.qaUrl,
    jira: (r) => jiraLink(r.qaUrl),
    html: (r) => htmlLink(r.qaUrl),
    cell: (r) => externalLink(r.qaUrl),
  },
  {
    id: "qaTitle",
    label: "QA Title",
    text: (r) => r.qaTitle,
    jira: (r) => r.qaTitle,
    html: (r) => escapeHtml(r.qaTitle),
    cell: (r) => r.qaTitle || <span className="text-muted-foreground">—</span>,
  },
  {
    id: "liveUrl",
    label: "Live URL",
    text: (r) => r.liveUrl,
    jira: (r) => jiraLink(r.liveUrl),
    html: (r) => htmlLink(r.liveUrl),
    cell: (r) => externalLink(r.liveUrl),
  },
  {
    id: "liveTitle",
    label: "Live Title",
    text: (r) => r.liveTitle,
    jira: (r) => r.liveTitle,
    html: (r) => escapeHtml(r.liveTitle),
    cell: (r) => r.liveTitle || <span className="text-muted-foreground">—</span>,
  },
  {
    id: "note",
    label: "Note",
    text: (r) => r.error,
    jira: (r) => r.error,
    html: (r) =>
      r.error ? `<span style="color:#dc2626">${escapeHtml(r.error)}</span>` : "",
    cell: (r) =>
      r.error ? <span className="text-destructive">{r.error}</span> : "",
  },
];

// ---------- Top-level page ----------
export function Results() {
  const [envelope, setEnvelope] = useState<ResultEnvelope | null>();
  const [activeTab, setActiveTab] = useState("all");

  useEffect(() => {
    async function loadResults() {
      try {
        const response: { ok: boolean; envelope?: ResultEnvelope } | undefined =
          await chrome.runtime.sendMessage({ type: "GET_TAB_RESULTS" });
        setEnvelope(response?.ok ? response.envelope ?? null : null);
      } catch {
        setEnvelope(null);
      }
    }

    void loadResults();
  }, []);

  if (envelope === undefined) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (envelope === null) {
    return (
      <p className="text-sm text-muted-foreground">
        Open a result from the Data Gen extension to view it here.
      </p>
    );
  }

  if (envelope.kind === "brief") {
    return <BriefResults filename={envelope.filename} rows={envelope.rows} />;
  }
  if (envelope.kind === "qa") {
    return <QaResultsView rows={envelope.rows} active={activeTab} setActive={setActiveTab} />;
  }
  if (envelope.kind === "metaTitle") {
    const flavorLabel = envelope.flavor === "qa" ? "QA" : "Live";
    return (
      <div className="text-sm">
        <PageHeader
          eyebrow="Meta title"
          title={`Meta Title — ${flavorLabel}`}
          subtitle={`${envelope.rows.length} URL(s) processed`}
        />
        <ResultsTable
          rows={envelope.rows}
          columns={META_COLUMNS}
          emptyMessage="No URLs were processed."
          jsonFilename={`meta-title-${envelope.flavor}`}
        />
      </div>
    );
  }
  if (envelope.kind === "modelFamily") {
    const { rows, missing, failed } = envelope;
    const total = rows.length + missing.length + failed.length;
    return (
      <div className="text-sm">
        <PageHeader
          eyebrow="Model family"
          title="Model Family Results"
          subtitle={`${rows.length} of ${total} model codes matched`}
        />
        {(missing.length > 0 || failed.length > 0) && (
          <details className="mb-3 rounded-md border border-border p-3 text-xs">
            <summary className="cursor-pointer font-medium">
              {missing.length} not found, {failed.length} lookup errors
            </summary>
            {missing.length > 0 && <p className="mt-2 break-words">Not found: {missing.join(", ")}</p>}
            {failed.length > 0 && <p className="mt-2 break-words">Lookup errors: {failed.join(", ")}</p>}
          </details>
        )}
        <ResultsTable
          rows={rows}
          columns={MODEL_FAMILY_COLUMNS}
          grouping={{ columnId: "familyName", key: (row) => row.familyId }}
          emptyMessage="No input model codes matched a PIM family."
          jsonFilename="model-family"
        />
      </div>
    );
  }
  if (envelope.kind === "modelLookup") {
    return (
      <div className="text-sm">
        <PageHeader
          eyebrow="Model lookup"
          title="Model Lookup — Results"
          subtitle={`${envelope.rows.length} URL(s) processed`}
        />
        <ResultsTable
          rows={envelope.rows}
          columns={MODEL_COLUMNS}
          emptyMessage="No URLs were processed."
          jsonFilename="model-lookup"
        />
      </div>
    );
  }
  if (envelope.kind === "jira") {
    return (
      <div className="text-sm">
        <PageHeader
          eyebrow="Jira"
          title={`${envelope.issueKey} — Issue Links`}
          subtitle={`${envelope.rows.length} linked issue(s) processed`}
        />
        <ResultsTable
          rows={envelope.rows}
          columns={JIRA_COLUMNS}
          emptyMessage="No Jira issues were processed."
          jsonFilename={`jira-${envelope.issueKey}`}
        />
      </div>
    );
  }
  if (envelope.kind === "workflow") {
    return (
      <div className="text-sm">
        <PageHeader
          eyebrow="Workflow information"
          title="Workflow Status"
          subtitle={`${envelope.siteCode.toUpperCase()} · ${envelope.pimType.toUpperCase()} · ${envelope.rows.length} model(s)`}
        />
        <ResultsTable
          rows={envelope.rows}
          columns={WORKFLOW_COLUMNS}
          emptyMessage="No models were processed."
          jsonFilename={`workflow-${envelope.siteCode}-${envelope.pimType}`}
        />
      </div>
    );
  }
  // compareTitle
  return (
    <div className="text-sm">
      <PageHeader
        eyebrow="Meta title"
        title="Compare QA vs Live"
        subtitle={`${envelope.rows.length} pair(s) compared`}
      />
      <ResultsTable
        rows={envelope.rows}
        columns={COMPARE_COLUMNS}
        emptyMessage="No URL pairs were compared."
        jsonFilename="meta-title-compare"
      />
    </div>
  );
}

function PageHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  const iconUrl =
    typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL("icons/icon.png")
      : "/icons/icon.png";
  return (
    <div className="mb-5 flex items-center gap-3 rounded-xl border border-border bg-gradient-to-br from-brand-purple-soft via-card to-brand-cream/50 px-4 py-3 shadow-soft">
      <img src={iconUrl} alt="" className="size-9 rounded-md shadow-soft" />
      <div className="flex flex-col leading-tight">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
          {eyebrow}
        </span>
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {subtitle && (
          <span className="text-[11px] text-muted-foreground">{subtitle}</span>
        )}
      </div>
    </div>
  );
}

function QaResultsView({
  rows,
  active,
  setActive,
}: {
  rows: QaResultRow[];
  active: string;
  setActive: (id: string) => void;
}) {
  const deduped = useMemo<QaResultRow[]>(() => {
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

  const dedupedColumns = useMemo(
    () => QA_COLUMNS.filter((c) => c.id !== "note"),
    [],
  );

  const tabs: TabItem[] = [
    {
      id: "all",
      label: "All results",
      content: (
        <ResultsTable
          rows={rows}
          columns={QA_COLUMNS}
          emptyMessage="No results found."
          jsonFilename="qa-results"
        />
      ),
    },
    {
      id: "deduped",
      label: "Deduplicated",
      content: (
        <ResultsTable
          rows={deduped}
          columns={dedupedColumns}
          emptyMessage="No results found."
          countSuffix={
            rows.length - deduped.length > 0
              ? ` — ${rows.length - deduped.length} duplicate(s) removed`
              : ""
          }
          jsonFilename="qa-results-deduped"
        />
      ),
    },
  ];

  return (
    <div className="text-sm">
      <PageHeader
        eyebrow="QA generation"
        title="QA Generation — Results"
        subtitle={`${rows.length} item(s) · ${rows.length - deduped.length} duplicate(s)`}
      />
      <Tabs items={tabs} value={active} onChange={setActive} />
    </div>
  );
}

function ResultsTable<Row>({
  rows,
  columns,
  emptyMessage,
  countSuffix = "",
  jsonFilename = "results",
  grouping,
}: {
  rows: Row[];
  columns: Column<Row>[];
  emptyMessage: string;
  countSuffix?: string;
  jsonFilename?: string;
  grouping?: { columnId: string; key: (row: Row) => string };
}) {
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(columns.length > 0 ? [columns[0].id] : []),
  );
  const [excelCopied, setExcelCopied] = useState(false);
  const [jiraCopied, setJiraCopied] = useState(false);
  const [jiraCopyError, setJiraCopyError] = useState(false);
  const [jsonDownloaded, setJsonDownloaded] = useState(false);

  const activeColumns = columns.filter((c) => selected.has(c.id));

  function toggleColumn(id: string) {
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

  async function copyJira() {
    if (rows.length === 0 || activeColumns.length === 0) return;
    setJiraCopyError(false);
    setJiraCopied(false);
    const headers = activeColumns.map((c) => c.label);
    const headerRow = "||" + headers.join("||") + "||";
    const lines = rows.map(
      (r) => "|" + activeColumns.map((c) => c.jira(r)).join("|") + "|",
    );
    try {
      await navigator.clipboard.writeText([headerRow, ...lines].join("\n"));
      flash(setJiraCopied);
    } catch {
      setJiraCopyError(true);
    }
  }

  function downloadJson() {
    if (rows.length === 0) return;
    const blob = new Blob([JSON.stringify(rows, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    a.download = `${jsonFilename}-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flash(setJsonDownloaded);
  }

  const rowGroups = new Map<string, Row[]>();
  if (grouping) {
    for (const row of rows) {
      const key = grouping.key(row);
      const group = rowGroups.get(key);
      if (group) group.push(row);
      else rowGroups.set(key, [row]);
    }
  } else {
    rowGroups.set("", rows);
  }

  function rowBg(row: Row): string | undefined {
    for (const c of columns) {
      const bg = c.rowBg?.(row);
      if (bg) return bg;
    }
    return undefined;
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
        <Button
          variant="outline"
          onClick={downloadJson}
          disabled={rows.length === 0}
          className={cn(jsonDownloaded && "border-green-600 text-green-700")}
        >
          {jsonDownloaded ? "Downloaded!" : "Download JSON"}
        </Button>
        <span className="text-xs text-muted-foreground">
          {rows.length} item(s){countSuffix} — click a column to include it in
          copy
        </span>
      </div>

      {jiraCopyError && (
        <p role="alert" className="mb-3 text-sm text-red-600">
          Could not copy to the clipboard. Check browser and organization
          clipboard permissions, then try again.
        </p>
      )}

      {rows.length === 0 ? (
        <p className="py-5 text-muted-foreground">{emptyMessage}</p>
      ) : (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              {columns.map((c) => {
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
                        ? "bg-primary text-primary-foreground"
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
          {Array.from(rowGroups, ([key, group], groupIndex) => (
            <tbody key={key}>
              {group.map((row, rowIndex) => {
                const groupColor = grouping && FAMILY_GROUP_COLORS[groupIndex % FAMILY_GROUP_COLORS.length];
                const bg = groupColor || rowBg(row);
                const cellStyle = bg ? { background: bg } : undefined;
                return (
                  <tr key={rowIndex} className={cn(grouping && "text-slate-900")}>
                    {columns.map((column) => {
                      if (column.id === grouping?.columnId) {
                        return rowIndex === 0 && (
                          <th
                            key={column.id}
                            scope="rowgroup"
                            rowSpan={group.length}
                            className="break-words border border-border px-2.5 py-1.5 text-left align-middle font-semibold"
                            style={cellStyle}
                          >
                            {column.cell(row)}
                          </th>
                        );
                      }
                      const isOn = selected.has(column.id);
                      return (
                        <td
                          key={column.id}
                          className={cn(
                            "break-all border border-border px-2.5 py-1.5 align-top",
                            isOn && !bg && "bg-primary/5",
                          )}
                          style={cellStyle}
                        >
                          <div className={cn(!grouping && !isOn && "opacity-40")}>
                            {column.cell(row)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      )}
    </div>
  );
}
