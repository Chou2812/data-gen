import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Play,
  Square,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { dupKey, getDuplicateColorMap } from "@/lib/qa-utils";
import { isExtensionContext, isQaProgress, sendQaMessage } from "@/lib/qa-messages";
import type { QaState } from "@/lib/qa-state";
import {
  type EntryStatus,
  type PimType,
  type QaEntry,
  SITE_OPTIONS,
} from "@/types/qa";

const FIELD_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const STATUS_ICON: Record<EntryStatus, ReactNode> = {
  idle: null,
  running: <Loader2 className="size-3.5 animate-spin text-muted-foreground" />,
  succeeded: <CheckCircle2 className="size-3.5 text-emerald-600" />,
  failed: <XCircle className="size-3.5 text-destructive" />,
};

export function QaGenerationTab() {
  const [state, setState] = useState<QaState | null>(null);
  const [bulkDraft, setBulkDraft] = useState("");
  const [siteDraft, setSiteDraft] = useState<string>(SITE_OPTIONS[0].value);
  const [pimDraft, setPimDraft] = useState<PimType>("b2c");
  const initRef = useRef(false);

  useEffect(() => {
    if (!isExtensionContext()) {
      // Live-preview mode (regular browser tab) — render with defaults.
      setState({
        entries: [],
        siteCode: SITE_OPTIONS[0].value,
        pimType: "b2c",
        bulk: "",
        running: false,
        status: "Preview mode — load as extension to run.",
      });
      initRef.current = true;
      return;
    }

    let alive = true;

    void sendQaMessage({ type: "QA_GET_STATE" }).then((r) => {
      if (!alive || !r.ok) return;
      setState(r.state);
      if (!initRef.current) {
        setBulkDraft(r.state.bulk);
        setSiteDraft(r.state.siteCode);
        setPimDraft(r.state.pimType);
        initRef.current = true;
      }
    });

    const onMessage = (msg: unknown) => {
      if (isQaProgress(msg)) setState(msg.state);
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      alive = false;
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, []);

  // Persist input drafts back to the worker (debounced).
  useEffect(() => {
    if (!initRef.current) return;
    if (!isExtensionContext()) return;
    const t = setTimeout(() => {
      void sendQaMessage({
        type: "QA_SET_CONFIG",
        siteCode: siteDraft,
        pimType: pimDraft,
        bulk: bulkDraft,
      });
    }, 200);
    return () => clearTimeout(t);
  }, [siteDraft, pimDraft, bulkDraft]);

  const entries = state?.entries ?? [];
  const running = state?.running ?? false;
  const status = state?.status ?? "";

  const colorMap = useMemo(() => getDuplicateColorMap(entries), [entries]);
  const hasSucceeded = entries.some((e) => e.status === "succeeded");

  async function applyResponse(
    p: Promise<Awaited<ReturnType<typeof sendQaMessage>>>,
  ) {
    const r = await p;
    if (r.ok) setState(r.state);
  }

  async function onAdd() {
    if (!bulkDraft.trim()) return;
    // Flush draft to worker first so QA_ADD_ENTRIES sees the latest bulk text.
    await sendQaMessage({
      type: "QA_SET_CONFIG",
      siteCode: siteDraft,
      pimType: pimDraft,
      bulk: bulkDraft,
    });
    setBulkDraft("");
    await applyResponse(sendQaMessage({ type: "QA_ADD_ENTRIES" }));
  }

  async function onRemove(id: number) {
    await applyResponse(sendQaMessage({ type: "QA_REMOVE_ENTRY", id }));
  }

  async function onClearAll() {
    await applyResponse(sendQaMessage({ type: "QA_CLEAR_ENTRIES" }));
  }

  async function onSelectSucceeded() {
    await applyResponse(sendQaMessage({ type: "QA_SELECT_SUCCEEDED" }));
  }

  async function onToggle(id: number, checked: boolean) {
    await applyResponse(
      sendQaMessage({ type: "QA_TOGGLE_CHECK", id, checked }),
    );
  }

  async function onStart() {
    if (running || entries.length === 0) return;
    await applyResponse(sendQaMessage({ type: "QA_START" }));
  }

  async function onStop() {
    await applyResponse(sendQaMessage({ type: "QA_STOP" }));
  }

  const groupB2c = entries.filter((e) => e.pimType === "b2c");
  const groupB2b = entries.filter((e) => e.pimType === "b2b");

  return (
    <div className="flex flex-col gap-3 p-3">
      <Card>
        <CardHeader className="p-3 pb-2">
          <CardTitle className="text-sm">Add models</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 p-3 pt-0">
          <div className="flex gap-2">
            <div className="flex-1">
              <Label htmlFor="qa-site" className="sr-only">
                Site
              </Label>
              <select
                id="qa-site"
                value={siteDraft}
                onChange={(e) => setSiteDraft(e.target.value)}
                className={FIELD_CLASS}
              >
                {SITE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <Label htmlFor="qa-pim" className="sr-only">
                PIM type
              </Label>
              <select
                id="qa-pim"
                value={pimDraft}
                onChange={(e) => setPimDraft(e.target.value as PimType)}
                className={FIELD_CLASS}
              >
                <option value="b2c">B2C</option>
                <option value="b2b">B2B</option>
              </select>
            </div>
          </div>
          <Label htmlFor="qa-bulk" className="sr-only">
            Model keywords
          </Label>
          <textarea
            id="qa-bulk"
            value={bulkDraft}
            onChange={(e) => setBulkDraft(e.target.value)}
            placeholder={"UA85U8500HKXXT\nUA55U8500HKXXT\nUA43U8500HKXXT\n..."}
            className={cn(FIELD_CLASS, "h-24 resize-y py-2 font-mono text-xs leading-snug")}
          />
        </CardContent>
        <CardFooter className="flex items-center justify-between p-3 pt-0">
          <span className="text-[11px] text-muted-foreground">
            One model keyword per line
          </span>
          <Button size="sm" onClick={onAdd} disabled={!bulkDraft.trim()}>
            Add
          </Button>
        </CardFooter>
      </Card>

      <ProgressSummary entries={entries} running={running} />

      {groupB2c.length > 0 && (
        <EntryGroup
          label="B2C"
          entries={groupB2c}
          colorMap={colorMap}
          onRemove={onRemove}
          onToggle={onToggle}
        />
      )}
      {groupB2b.length > 0 && (
        <EntryGroup
          label="B2B"
          entries={groupB2b}
          colorMap={colorMap}
          onRemove={onRemove}
          onToggle={onToggle}
        />
      )}

      <div className="sticky bottom-0 -mx-3 -mb-3 flex flex-col gap-2 border-t border-border bg-background/95 p-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="flex gap-2">
          <Button
            className="flex-1"
            onClick={onStart}
            disabled={running || entries.length === 0}
          >
            {running ? <Loader2 className="animate-spin" /> : <Play />}
            {running ? "Running…" : "Start"}
          </Button>
          <Button
            variant="destructive"
            onClick={onStop}
            disabled={!running}
          >
            <Square />
            Stop
          </Button>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={onSelectSucceeded}
            disabled={!hasSucceeded}
            title="Re-check all entries that completed successfully"
          >
            <CheckCheck />
            Reselect successful
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={onClearAll}
            disabled={entries.length === 0}
          >
            <Trash2 />
            Clear all
          </Button>
        </div>
        {status && (
          <div className="flex items-start gap-1.5 rounded-md bg-muted px-2 py-1.5 text-[11px] text-muted-foreground">
            <AlertCircle className="mt-0.5 size-3 shrink-0" />
            <span className="break-words">{status}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function RowCheckbox({ checked }: { checked: boolean }) {
  return (
    <span
      role="checkbox"
      aria-checked={checked}
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
        checked
          ? "border-primary bg-primary text-primary-foreground"
          : "border-input bg-background",
      )}
    >
      {checked && <Check className="size-3" strokeWidth={3} />}
    </span>
  );
}

function ProgressSummary({
  entries,
  running,
}: {
  entries: QaEntry[];
  running: boolean;
}) {
  const total = entries.length;
  if (total === 0) return null;

  const succeeded = entries.filter((e) => e.status === "succeeded").length;
  const failed = entries.filter((e) => e.status === "failed").length;
  const inFlight = entries.filter((e) => e.status === "running").length;
  const completed = succeeded + failed;
  const pending = total - completed - inFlight;

  const showBar = running || completed > 0;
  const allDone = !running && completed === total;
  const succeededPct = (succeeded / total) * 100;
  const failedPct = (failed / total) * 100;
  const inFlightPct = (inFlight / total) * 100;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">
            {completed}/{total}
          </span>
          {succeeded > 0 && (
            <span className="text-emerald-600">{succeeded} done</span>
          )}
          {failed > 0 && (
            <span className="text-destructive">{failed} failed</span>
          )}
          {inFlight > 0 && (
            <span className="text-muted-foreground">{inFlight} running</span>
          )}
          {pending > 0 && !running && completed === 0 && (
            <span className="text-muted-foreground">{pending} pending</span>
          )}
        </div>
        {allDone && (
          <span
            className={cn(
              "font-medium",
              failed === 0 ? "text-emerald-600" : "text-destructive",
            )}
          >
            {failed === 0 ? "All complete" : "Finished with errors"}
          </span>
        )}
      </div>
      {showBar && (
        <div className="flex h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${succeededPct}%` }}
          />
          <div
            className="bg-destructive transition-[width] duration-300"
            style={{ width: `${failedPct}%` }}
          />
          <div
            className="animate-pulse bg-primary/60 transition-[width] duration-300"
            style={{ width: `${inFlightPct}%` }}
          />
        </div>
      )}
    </div>
  );
}

function EntryGroup({
  label,
  entries,
  colorMap,
  onRemove,
  onToggle,
}: {
  label: string;
  entries: QaEntry[];
  colorMap: Record<string, string>;
  onRemove: (id: number) => void;
  onToggle: (id: number, checked: boolean) => void;
}) {
  const badgeClass =
    label === "B2C"
      ? "bg-blue-100 text-blue-700"
      : "bg-amber-100 text-amber-800";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          {label}
        </div>
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
            badgeClass,
          )}
        >
          {entries.length}
        </span>
      </div>
      <div className="overflow-hidden rounded-md border border-border bg-card">
        {entries.map((entry) => {
          const dupColor = colorMap[dupKey(entry)] || "";
          const hasError = entry.status === "failed" && !!entry.error;
          return (
            <div
              key={entry.id}
              className="flex flex-col border-b border-border last:border-b-0"
              style={dupColor ? { background: dupColor } : undefined}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => onToggle(entry.id, !entry.checked)}
                onKeyDown={(e) => {
                  if (e.key === " " || e.key === "Enter") {
                    e.preventDefault();
                    onToggle(entry.id, !entry.checked);
                  }
                }}
                className={cn(
                  "flex cursor-pointer select-none items-center gap-2 px-2 py-1.5 text-xs transition-colors hover:bg-accent/50",
                  entry.checked && "bg-accent/30",
                )}
              >
                <RowCheckbox checked={entry.checked} />
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase",
                    badgeClass,
                  )}
                >
                  {entry.pimType}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {entry.siteCode}
                </span>
                <span
                  className="flex-1 overflow-hidden text-ellipsis whitespace-nowrap"
                  title={entry.modelKeyword}
                >
                  {entry.modelKeyword}
                </span>
                {dupColor && (
                  <span
                    className="text-xs text-muted-foreground"
                    title="Duplicate"
                  >
                    ⚠
                  </span>
                )}
                <span
                  className="min-w-4 text-center"
                  title={hasError ? entry.error : undefined}
                >
                  {STATUS_ICON[entry.status]}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(entry.id);
                  }}
                  className="rounded text-muted-foreground hover:text-destructive"
                  aria-label="Remove"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              {hasError && (
                <div
                  className="flex items-start gap-1 border-t border-destructive/20 bg-destructive/5 px-2 py-1 text-[11px] text-destructive"
                  title={entry.error}
                >
                  <AlertCircle className="mt-0.5 size-3 shrink-0" />
                  <span className="break-words">{entry.error}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
