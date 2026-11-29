import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, RotateCcw, Search, Square } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/label";
import {
  isModelProgress,
  sendModelMessage,
} from "@/lib/model-messages";
import {
  DEFAULT_MODEL_STATE,
  type ModelJobState,
} from "@/lib/model-lookup-state";
import { openResultsTab } from "@/lib/open-results";
import { isExtensionContext } from "@/lib/qa-messages";

export function ModelLookupTab() {
  const [state, setState] = useState<ModelJobState>(DEFAULT_MODEL_STATE);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const initRef = useRef(false);

  useEffect(() => {
    if (!isExtensionContext()) return;
    let alive = true;

    void sendModelMessage({ type: "MODEL_GET_STATE" }).then((r) => {
      if (!alive || !r.ok) return;
      setState(r.state);
      if (!initRef.current) {
        if (r.state.urls.length > 0) setInput(r.state.urls.join("\n"));
        initRef.current = true;
      }
    });

    const onMessage = (msg: unknown) => {
      if (isModelProgress(msg)) setState(msg.state);
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      alive = false;
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, []);

  const running = state.running;
  const rows = state.rows;
  const pct = state.total ? (state.done / state.total) * 100 : 0;

  async function onExtract() {
    const urls = input
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!urls.length) return;
    if (!isExtensionContext()) {
      setError("Load as extension to fetch with cookies.");
      return;
    }
    setError("");
    const r = await sendModelMessage({ type: "MODEL_START", urls });
    if (!r.ok) setError(r.error);
  }

  async function onStop() {
    await sendModelMessage({ type: "MODEL_STOP" });
  }

  async function onReset() {
    await sendModelMessage({ type: "MODEL_RESET" });
    setInput("");
    setError("");
  }

  async function onOpenResults() {
    await openResultsTab({
      kind: "modelLookup",
      rows: rows.map((r) => ({
        url: r.url,
        modelCode: r.modelCode,
        modelName: r.modelName,
        source: r.source,
        error: r.error,
      })),
    });
  }

  const hasCompleted = !running && rows.length > 0;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="model-url" className="text-xs">
          Product page URLs (one per line)
        </Label>

        <textarea
          id="model-url"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={running}
          placeholder={`https://www.samsung.com/...\nhttps://www.samsung.com/...`}
          className="h-20 w-full resize-y rounded-md border border-input bg-transparent px-2 py-1 font-mono text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      <div className="flex gap-2">
        {running ? (
          <Button variant="destructive" onClick={onStop} className="flex-1">
            <Square />
            Stop
          </Button>
        ) : (
          <Button
            onClick={onExtract}
            disabled={!input.trim()}
            className="flex-1"
          >
            <Search />
            Extract model codes
          </Button>
        )}
        {!running && rows.length > 0 && (
          <Button variant="outline" onClick={onReset}>
            <RotateCcw />
            Reset
          </Button>
        )}
      </div>

      {hasCompleted && (
        <Button variant="secondary" size="sm" onClick={onOpenResults}>
          <ExternalLink />
          Open results in new tab
        </Button>
      )}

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

      {error && (
        <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
          {error}
        </p>
      )}

      {running && (
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Running in background — safe to close the popup.
        </div>
      )}

      {rows.length > 0 && (
        <div className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <div
              key={`${row.url}-${index}`}
              className="rounded-md border border-border bg-muted/40 p-2 text-xs"
            >
              <div className="break-all font-medium">{row.url}</div>

              {row.error ? (
                <div className="mt-1 text-destructive">{row.error}</div>
              ) : (
                <>
                  <div className="mt-1">
                    <span className="text-muted-foreground">Model code:</span>{" "}
                    <span className="font-mono font-semibold">
                      {row.modelCode || "—"}
                    </span>
                  </div>

                  {row.modelName && (
                    <div>
                      <span className="text-muted-foreground">
                        Model name:
                      </span>{" "}
                      <span className="font-mono">{row.modelName}</span>
                    </div>
                  )}

                  <div className="text-[11px] text-muted-foreground">
                    Source: {row.source || "—"}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
