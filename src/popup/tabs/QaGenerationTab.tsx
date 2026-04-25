import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCheck,
  Loader2,
  Play,
  Square,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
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

const STATUS_ICON: Record<EntryStatus, string> = {
  idle: "",
  running: "⏳",
  succeeded: "✅",
  failed: "❌",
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
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <select
            value={siteDraft}
            onChange={(e) => setSiteDraft(e.target.value)}
            className="flex h-8 flex-1 rounded-md border border-input bg-transparent px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            {SITE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            value={pimDraft}
            onChange={(e) => setPimDraft(e.target.value as PimType)}
            className="flex h-8 w-20 rounded-md border border-input bg-transparent px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="b2c">B2C</option>
            <option value="b2b">B2B</option>
          </select>
        </div>
        <Label htmlFor="qa-bulk" className="sr-only">
          Model keywords
        </Label>
        <textarea
          id="qa-bulk"
          value={bulkDraft}
          onChange={(e) => setBulkDraft(e.target.value)}
          placeholder={"UA85U8500HKXXT\nUA55U8500HKXXT\nUA43U8500HKXXT\n..."}
          className="h-20 w-full resize-y rounded-md border border-input bg-transparent px-2 py-1 font-mono text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">
            One model keyword per line
          </span>
          <Button size="sm" onClick={onAdd} disabled={!bulkDraft.trim()}>
            Add
          </Button>
        </div>
      </div>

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

      <div className="flex flex-wrap gap-2">
        <Button
          className="flex-1"
          onClick={onStart}
          disabled={running || entries.length === 0}
        >
          {running ? <Loader2 className="animate-spin" /> : <Play />}
          Start
        </Button>
        <Button variant="destructive" onClick={onStop} disabled={!running}>
          <Square />
          Stop
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onSelectSucceeded}
          disabled={!hasSucceeded}
          title="Re-select all entries that completed successfully"
        >
          <CheckCheck />
          Select all ✅
        </Button>
        <Button variant="outline" size="sm" onClick={onClearAll}>
          <Trash2 />
          Clear
        </Button>
      </div>

      {status && (
        <p className="text-xs text-muted-foreground">{status}</p>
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
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div className="overflow-hidden rounded-md border border-border">
        {entries.map((entry) => {
          const dupColor = colorMap[dupKey(entry)] || "";
          const hasError = entry.status === "failed" && !!entry.error;
          return (
            <div
              key={entry.id}
              className="flex flex-col border-b border-border last:border-b-0"
              style={dupColor ? { background: dupColor } : undefined}
            >
              <div className="flex items-center gap-2 px-2 py-1 text-xs">
                <input
                  type="checkbox"
                  checked={entry.checked}
                  onChange={(e) => onToggle(entry.id, e.target.checked)}
                  className="cursor-pointer"
                />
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
                  onClick={() => onRemove(entry.id)}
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
