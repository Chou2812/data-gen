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
import { Tabs, type TabItem } from "@/components/ui/tabs";
import {
  isMetaProgress,
  sendMetaMessage,
} from "@/lib/meta-messages";
import {
  DEFAULT_META_STATE,
  type MetaJobKind,
  type MetaJobState,
} from "@/lib/meta-state";
import { openResultsTab } from "@/lib/open-results";
import { isExtensionContext } from "@/lib/qa-messages";
import { cn } from "@/lib/utils";
import type { MetaTitleKind } from "@/types/meta-title";

const FIELD_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const TEXTAREA_CLASS = cn(
  FIELD_CLASS,
  "h-28 resize-y py-2 font-mono text-xs leading-snug",
);

function useMetaState(): MetaJobState {
  const [state, setState] = useState<MetaJobState>(DEFAULT_META_STATE);

  useEffect(() => {
    if (!isExtensionContext()) return;
    let alive = true;

    void sendMetaMessage({ type: "META_GET_STATE" }).then((r) => {
      if (alive && r.ok) setState(r.state);
    });

    const onMessage = (msg: unknown) => {
      if (isMetaProgress(msg)) setState(msg.state);
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      alive = false;
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, []);

  return state;
}

export function MetaTitleTab() {
  const [active, setActive] = useState("qa");
  const state = useMetaState();

  const tabs: TabItem[] = [
    {
      id: "qa",
      label: "For QA",
      content: <FetchTitlesPanel kind="qa" state={state} />,
    },
    {
      id: "live",
      label: "For Live",
      content: <FetchTitlesPanel kind="live" state={state} />,
    },
    {
      id: "compare",
      label: "Compare Title",
      content: <CompareTitlesPanel state={state} />,
    },
  ];

  return (
    <div className="flex flex-col">
      <Tabs items={tabs} value={active} onChange={setActive} />
    </div>
  );
}

function parseUrls(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

function ProgressBlock({ state }: { state: MetaJobState }) {
  if (state.total === 0) return null;
  const pct = state.total ? (state.done / state.total) * 100 : 0;
  return (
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
  );
}

function OtherJobNotice({ runningKind }: { runningKind: MetaJobKind }) {
  const label =
    runningKind === "qa"
      ? "For QA"
      : runningKind === "live"
        ? "For Live"
        : "Compare Title";
  return (
    <p className="rounded-md bg-amber-100 px-2 py-1.5 text-[11px] text-amber-900">
      Another Meta Title job is running on the “{label}” sub-tab. Switch
      there to see progress, or stop it before starting a new one.
    </p>
  );
}

function FetchTitlesPanel({
  kind,
  state,
}: {
  kind: MetaTitleKind;
  state: MetaJobState;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const initRef = useRef(false);

  // Restore textarea when this sub-tab owns the in-memory job.
  useEffect(() => {
    if (initRef.current) return;
    if (state.kind === kind && state.qaUrls.length > 0) {
      setInput(state.qaUrls.join("\n"));
    }
    initRef.current = true;
  }, [kind, state.kind, state.qaUrls]);

  const isOurs = state.kind === kind;
  const otherRunning = state.running && !isOurs;
  const ourRunning = state.running && isOurs;
  const ourRows = isOurs ? state.metaRows : [];
  const flavorLabel = kind === "qa" ? "QA" : "Live";

  async function onStart() {
    const urls = parseUrls(input);
    if (!urls.length) return;
    if (!isExtensionContext()) {
      setError("Load as extension to fetch.");
      return;
    }
    setError("");
    const r = await sendMetaMessage({
      type: "META_START_FETCH",
      flavor: kind,
      urls,
    });
    if (!r.ok) setError(r.error);
  }

  async function onStop() {
    await sendMetaMessage({ type: "META_STOP" });
  }

  async function onReset() {
    await sendMetaMessage({ type: "META_RESET" });
    setInput("");
    setError("");
  }

  async function onOpenResults() {
    await openResultsTab({
      kind: "metaTitle",
      flavor: kind,
      rows: ourRows,
    });
  }

  const hasCompleted = !ourRunning && ourRows.length > 0;

  return (
    <div className="flex flex-col gap-3 p-3">
      <Card>
        <CardHeader className="p-3 pb-2">
          <CardTitle className="text-sm">{flavorLabel} URLs</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 p-3 pt-0">
          <Label htmlFor={`meta-${kind}`} className="sr-only">
            URLs
          </Label>
          <textarea
            id={`meta-${kind}`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={ourRunning}
            placeholder={
              kind === "qa"
                ? "https://p6-qa.samsung.com/...\nhttps://p6-qa.samsung.com/..."
                : "https://www.samsung.com/...\nhttps://www.samsung.com/..."
            }
            className={TEXTAREA_CLASS}
          />
        </CardContent>
        <CardFooter className="flex items-center justify-between gap-2 p-3 pt-0">
          <span className="text-[11px] text-muted-foreground">
            One URL per line
          </span>
          <div className="flex gap-2">
            {ourRunning ? (
              <Button size="sm" variant="destructive" onClick={onStop}>
                <Square />
                Stop
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={onStart}
                disabled={otherRunning || !input.trim()}
              >
                {ourRunning ? <Loader2 className="animate-spin" /> : <Play />}
                Fetch titles
              </Button>
            )}
            {!ourRunning && ourRows.length > 0 && (
              <Button size="sm" variant="outline" onClick={onReset}>
                <RotateCcw />
                Reset
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>

      {otherRunning && state.kind && <OtherJobNotice runningKind={state.kind} />}
      {isOurs && <ProgressBlock state={state} />}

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

      {ourRows.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Last results
          </div>
          <div className="overflow-hidden rounded-md border border-border bg-card">
            {ourRows.slice(-25).map((row, i) => (
              <div
                key={`${row.url}-${i}`}
                className="border-b border-border p-2 text-xs last:border-b-0"
              >
                <div className="break-all font-medium">{row.url}</div>
                {row.error ? (
                  <div className="mt-1 text-destructive">{row.error}</div>
                ) : (
                  <div className="mt-1">
                    <span className="text-muted-foreground">Title:</span>{" "}
                    <span className="font-mono">{row.title || "—"}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CompareTitlesPanel({ state }: { state: MetaJobState }) {
  const [qaInput, setQaInput] = useState("");
  const [liveInput, setLiveInput] = useState("");
  const [error, setError] = useState("");
  const initRef = useRef(false);

  useEffect(() => {
    if (initRef.current) return;
    if (state.kind === "compare") {
      if (state.qaUrls.length > 0) setQaInput(state.qaUrls.join("\n"));
      if (state.liveUrls.length > 0) setLiveInput(state.liveUrls.join("\n"));
    }
    initRef.current = true;
  }, [state.kind, state.qaUrls, state.liveUrls]);

  const isOurs = state.kind === "compare";
  const otherRunning = state.running && !isOurs;
  const ourRunning = state.running && isOurs;
  const ourRows = isOurs ? state.compareRows : [];

  async function onStart() {
    const qaUrls = parseUrls(qaInput);
    const liveUrls = parseUrls(liveInput);
    if (!qaUrls.length || !liveUrls.length) {
      setError("Provide at least one URL in each list.");
      return;
    }
    if (!isExtensionContext()) {
      setError("Load as extension to fetch.");
      return;
    }
    setError("");
    const r = await sendMetaMessage({
      type: "META_START_COMPARE",
      qaUrls,
      liveUrls,
    });
    if (!r.ok) setError(r.error);
  }

  async function onStop() {
    await sendMetaMessage({ type: "META_STOP" });
  }

  async function onReset() {
    await sendMetaMessage({ type: "META_RESET" });
    setQaInput("");
    setLiveInput("");
    setError("");
  }

  async function onOpenResults() {
    await openResultsTab({
      kind: "compareTitle",
      rows: ourRows,
    });
  }

  const hasCompleted = !ourRunning && ourRows.length > 0;

  return (
    <div className="flex flex-col gap-3 p-3">
      <Card>
        <CardHeader className="p-3 pb-2">
          <CardTitle className="text-sm">QA URLs</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 p-3 pt-0">
          <Label htmlFor="compare-qa" className="sr-only">
            QA URLs
          </Label>
          <textarea
            id="compare-qa"
            value={qaInput}
            onChange={(e) => setQaInput(e.target.value)}
            disabled={ourRunning}
            placeholder={"https://p6-qa.samsung.com/..."}
            className={TEXTAREA_CLASS}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3 pb-2">
          <CardTitle className="text-sm">Live URLs</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 p-3 pt-0">
          <Label htmlFor="compare-live" className="sr-only">
            Live URLs
          </Label>
          <textarea
            id="compare-live"
            value={liveInput}
            onChange={(e) => setLiveInput(e.target.value)}
            disabled={ourRunning}
            placeholder={"https://www.samsung.com/..."}
            className={TEXTAREA_CLASS}
          />
        </CardContent>
        <CardFooter className="flex items-center justify-between gap-2 p-3 pt-0">
          <span className="text-[11px] text-muted-foreground">
            Pairs are matched by extracted model code
          </span>
          <div className="flex gap-2">
            {ourRunning ? (
              <Button size="sm" variant="destructive" onClick={onStop}>
                <Square />
                Stop
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={onStart}
                disabled={
                  otherRunning || !qaInput.trim() || !liveInput.trim()
                }
              >
                <Play />
                Compare titles
              </Button>
            )}
            {!ourRunning && ourRows.length > 0 && (
              <Button size="sm" variant="outline" onClick={onReset}>
                <RotateCcw />
                Reset
              </Button>
            )}
          </div>
        </CardFooter>
      </Card>

      {otherRunning && state.kind && <OtherJobNotice runningKind={state.kind} />}
      {isOurs && <ProgressBlock state={state} />}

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

      {ourRows.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Last results
          </div>
          <div className="overflow-hidden rounded-md border border-border bg-card">
            {ourRows.slice(0, 25).map((row, i) => (
              <div
                key={`${row.modelKey}-${i}`}
                className="border-b border-border p-2 text-xs last:border-b-0"
              >
                <div className="font-mono text-[11px] font-semibold">
                  {row.modelKey || "(no model)"}
                </div>
                {row.error && (
                  <div className="mt-1 text-destructive">{row.error}</div>
                )}
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Status:{" "}
                  <span
                    className={cn(
                      "font-medium",
                      row.match === "match" && "text-emerald-600",
                      row.match === "diff" && "text-amber-700",
                      row.match === "missing" && "text-destructive",
                    )}
                  >
                    {row.match}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
