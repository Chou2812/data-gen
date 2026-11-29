import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Play, RotateCcw, Square } from "lucide-react";

import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { openResultsTab } from "@/lib/open-results";
import { isExtensionContext } from "@/lib/qa-messages";
import { cn } from "@/lib/utils";
import {
  isWorkflowProgress,
  sendWorkflowMessage,
} from "@/lib/workflow-messages";
import {
  DEFAULT_WORKFLOW_STATE,
  type WorkflowJobState,
} from "@/lib/workflow-state";
import { type PimType, SITE_OPTIONS } from "@/types/qa";

const FIELD_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

export function WorkflowInformationTab() {
  const [state, setState] = useState<WorkflowJobState>(DEFAULT_WORKFLOW_STATE);
  const [siteDraft, setSiteDraft] = useState<string>(SITE_OPTIONS[0].value);
  const [pimDraft, setPimDraft] = useState<PimType>("b2c");
  const [bulkDraft, setBulkDraft] = useState("");
  const [error, setError] = useState("");
  const initRef = useRef(false);

  useEffect(() => {
    if (!isExtensionContext()) return;
    let alive = true;

    void sendWorkflowMessage({ type: "WORKFLOW_GET_STATE" }).then((r) => {
      if (!alive || !r.ok) return;
      setState(r.state);
      if (!initRef.current) {
        setSiteDraft(r.state.siteCode);
        setPimDraft(r.state.pimType);
        setBulkDraft(r.state.bulk);
        initRef.current = true;
      }
    });

    const onMessage = (msg: unknown) => {
      if (isWorkflowProgress(msg)) setState(msg.state);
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
      void sendWorkflowMessage({
        type: "WORKFLOW_SET_CONFIG",
        siteCode: siteDraft,
        pimType: pimDraft,
        bulk: bulkDraft,
      });
    }, 200);
    return () => clearTimeout(t);
  }, [siteDraft, pimDraft, bulkDraft]);

  const running = state.running;
  const pct = state.total ? (state.done / state.total) * 100 : 0;
  const hasCompleted = !running && state.rows.length > 0;

  async function onStart() {
    if (!bulkDraft.trim()) return;
    if (!isExtensionContext()) {
      setError("Load as extension to fetch.");
      return;
    }
    setError("");
    // Flush draft before starting so the worker sees the latest bulk text.
    await sendWorkflowMessage({
      type: "WORKFLOW_SET_CONFIG",
      siteCode: siteDraft,
      pimType: pimDraft,
      bulk: bulkDraft,
    });
    const r = await sendWorkflowMessage({ type: "WORKFLOW_START" });
    if (!r.ok) setError(r.error);
  }

  async function onStop() {
    await sendWorkflowMessage({ type: "WORKFLOW_STOP" });
  }

  async function onReset() {
    await sendWorkflowMessage({ type: "WORKFLOW_RESET" });
    setBulkDraft("");
    setError("");
  }

  async function onOpenResults() {
    await openResultsTab({
      kind: "workflow",
      siteCode: state.siteCode,
      pimType: state.pimType,
      rows: state.rows.map((r) => ({ ...r })),
    });
  }

  return (
    <div className="flex flex-col gap-3 p-3">
      <Card>
        <CardHeader className="p-3 pb-2">
          <CardTitle className="text-sm">Lookup workflow</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 p-3 pt-0">
          <div className="flex gap-2">
            <div className="flex-1">
              <Label htmlFor="wf-site" className="sr-only">
                Site
              </Label>
              <select
                id="wf-site"
                value={siteDraft}
                onChange={(e) => setSiteDraft(e.target.value)}
                disabled={running}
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
              <Label htmlFor="wf-pim" className="sr-only">
                PIM type
              </Label>
              <select
                id="wf-pim"
                value={pimDraft}
                onChange={(e) => setPimDraft(e.target.value as PimType)}
                disabled={running}
                className={FIELD_CLASS}
              >
                <option value="b2c">B2C</option>
                <option value="b2b">B2B</option>
              </select>
            </div>
          </div>
          <Label htmlFor="wf-bulk" className="sr-only">
            Model keywords
          </Label>
          <textarea
            id="wf-bulk"
            value={bulkDraft}
            onChange={(e) => setBulkDraft(e.target.value)}
            disabled={running}
            placeholder={"UA85U8500HKXXT\nUA55U8500HKXXT\n..."}
            className={cn(
              FIELD_CLASS,
              "h-28 resize-y py-2 font-mono text-xs leading-snug",
            )}
          />
        </CardContent>
        <CardFooter className="flex items-center justify-between gap-2 p-3 pt-0">
          <span className="text-[11px] text-muted-foreground">
            One model keyword per line
          </span>
          <div className="flex gap-2">
            {running ? (
              <Button size="sm" variant="destructive" onClick={onStop}>
                <Square />
                Stop
              </Button>
            ) : (
              <Button size="sm" onClick={onStart} disabled={!bulkDraft.trim()}>
                <Play />
                Get workflow titles
              </Button>
            )}
            {!running && state.rows.length > 0 && (
              <Button size="sm" variant="outline" onClick={onReset}>
                <RotateCcw />
                Reset
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>

      {state.total > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium">
              {state.done}/{state.total}
            </span>
            {state.failed > 0 && (
              <span className="text-destructive">{state.failed} failed</span>
            )}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary/70 transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          {state.status && (
            <p className="text-[11px] text-muted-foreground">{state.status}</p>
          )}
        </div>
      )}

      {running && (
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Running in background — safe to close the popup.
        </div>
      )}

      {hasCompleted && (
        <Button variant="secondary" size="sm" onClick={onOpenResults}>
          <ExternalLink />
          Open results in new tab
        </Button>
      )}

      {error && (
        <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
