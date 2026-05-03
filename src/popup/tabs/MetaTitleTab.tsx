import { useState } from "react";
import { Loader2, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, type TabItem } from "@/components/ui/tabs";
import { extractMetaTitle } from "@/lib/extract-meta";
import { extractModelCode } from "@/lib/extract-model";
import { sendMessage } from "@/lib/messages";
import { SAMSUNG_BASE } from "@/lib/qa-api";
import { isExtensionContext } from "@/lib/qa-messages";
import { cn } from "@/lib/utils";
import {
  RESULTS_STORAGE_KEY,
  type CompareTitleRow,
  type MetaTitleKind,
  type MetaTitleRow,
  type ResultEnvelope,
} from "@/types/meta-title";

const FIELD_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

const TEXTAREA_CLASS = cn(
  FIELD_CLASS,
  "h-28 resize-y py-2 font-mono text-xs leading-snug",
);

export function MetaTitleTab() {
  const [active, setActive] = useState("qa");

  const tabs: TabItem[] = [
    {
      id: "qa",
      label: "For QA",
      content: <FetchTitlesPanel kind="qa" />,
    },
    {
      id: "live",
      label: "For Live",
      content: <FetchTitlesPanel kind="live" />,
    },
    {
      id: "compare",
      label: "Compare Title",
      content: <CompareTitlesPanel />,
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

interface FetchProgress {
  done: number;
  total: number;
  failed: number;
}

function ProgressBlock({ progress }: { progress: FetchProgress | null }) {
  if (!progress) return null;
  const pct = progress.total ? (progress.done / progress.total) * 100 : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium">
          {progress.done}/{progress.total}
        </span>
        {progress.failed > 0 && (
          <span className="text-destructive">{progress.failed} failed</span>
        )}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-primary/70 transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function FetchTitlesPanel({ kind }: { kind: MetaTitleKind }) {
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<FetchProgress | null>(null);
  const [error, setError] = useState<string>("");

  const flavorLabel = kind === "qa" ? "QA" : "Live";

  async function onSubmit() {
    const urls = parseUrls(input);
    if (!urls.length) return;
    if (!isExtensionContext()) {
      setError("Load as extension to fetch.");
      return;
    }
    setError("");
    setRunning(true);
    setProgress({ done: 0, total: urls.length, failed: 0 });

    const rows: MetaTitleRow[] = [];
    let failed = 0;
    const cookieOrigin = kind === "qa" ? SAMSUNG_BASE : undefined;
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const r = await sendMessage({ type: "FETCH_HTML", url, cookieOrigin });
      if (!r.ok) {
        failed++;
        rows.push({ url, title: "", source: "", error: r.error });
      } else {
        const meta = extractMetaTitle(r.html);
        rows.push({
          url,
          title: meta.title ?? "",
          source: meta.source,
          error: "",
        });
      }
      setProgress({ done: i + 1, total: urls.length, failed });
    }

    await openResults({ kind: "metaTitle", flavor: kind, rows });
    setRunning(false);
  }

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
            disabled={running}
            placeholder={
              kind === "qa"
                ? "https://p6-qa.samsung.com/...\nhttps://p6-qa.samsung.com/..."
                : "https://www.samsung.com/...\nhttps://www.samsung.com/..."
            }
            className={TEXTAREA_CLASS}
          />
        </CardContent>
        <CardFooter className="flex items-center justify-between p-3 pt-0">
          <span className="text-[11px] text-muted-foreground">
            One URL per line
          </span>
          <Button
            size="sm"
            onClick={onSubmit}
            disabled={running || !input.trim()}
          >
            {running ? <Loader2 className="animate-spin" /> : <Play />}
            {running ? "Fetching…" : "Fetch titles"}
          </Button>
        </CardFooter>
      </Card>

      <ProgressBlock progress={progress} />

      {error && (
        <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function CompareTitlesPanel() {
  const [qaInput, setQaInput] = useState("");
  const [liveInput, setLiveInput] = useState("");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<FetchProgress | null>(null);
  const [error, setError] = useState("");

  async function onSubmit() {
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
    setRunning(true);
    const total = qaUrls.length + liveUrls.length;
    setProgress({ done: 0, total, failed: 0 });

    let done = 0;
    let failed = 0;
    const tick = () => setProgress({ done, total, failed });

    interface Fetched {
      url: string;
      title: string;
      key: string;
      error: string;
    }

    async function fetchOne(
      url: string,
      cookieOrigin?: string,
    ): Promise<Fetched> {
      const r = await sendMessage({ type: "FETCH_HTML", url, cookieOrigin });
      if (!r.ok) {
        failed++;
        return { url, title: "", key: "", error: r.error };
      }
      const meta = extractMetaTitle(r.html);
      const code = extractModelCode(r.html);
      return {
        url,
        title: meta.title ?? "",
        key: code.modelCode ?? code.modelName ?? "",
        error: "",
      };
    }

    const qaResults: Fetched[] = [];
    for (const u of qaUrls) {
      qaResults.push(await fetchOne(u, SAMSUNG_BASE));
      done++;
      tick();
    }
    const liveResults: Fetched[] = [];
    for (const u of liveUrls) {
      liveResults.push(await fetchOne(u));
      done++;
      tick();
    }

    const qaMap = new Map<string, Fetched>();
    for (const f of qaResults) {
      const k = f.key.toUpperCase();
      if (k) qaMap.set(k, f);
    }
    const liveMap = new Map<string, Fetched>();
    for (const f of liveResults) {
      const k = f.key.toUpperCase();
      if (k) liveMap.set(k, f);
    }

    const rows: CompareTitleRow[] = [];
    const seen = new Set<string>();

    for (const [key, qa] of qaMap) {
      seen.add(key);
      const live = liveMap.get(key);
      rows.push(buildCompareRow(key, qa, live));
    }
    for (const [key, live] of liveMap) {
      if (seen.has(key)) continue;
      rows.push(buildCompareRow(key, undefined, live));
    }
    // Surface URLs whose key extraction failed so users see the error.
    for (const f of [...qaResults, ...liveResults]) {
      if (f.key) continue;
      rows.push({
        modelKey: "",
        qaUrl: qaResults.includes(f) ? f.url : "",
        qaTitle: qaResults.includes(f) ? f.title : "",
        liveUrl: liveResults.includes(f) ? f.url : "",
        liveTitle: liveResults.includes(f) ? f.title : "",
        match: "missing",
        error: f.error || "Could not extract model code",
      });
    }

    await openResults({ kind: "compareTitle", rows });
    setRunning(false);
  }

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
            disabled={running}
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
            disabled={running}
            placeholder={"https://www.samsung.com/..."}
            className={TEXTAREA_CLASS}
          />
        </CardContent>
        <CardFooter className="flex items-center justify-between p-3 pt-0">
          <span className="text-[11px] text-muted-foreground">
            Pairs are matched by extracted model code
          </span>
          <Button
            size="sm"
            onClick={onSubmit}
            disabled={running || !qaInput.trim() || !liveInput.trim()}
          >
            {running ? <Loader2 className="animate-spin" /> : <Play />}
            {running ? "Comparing…" : "Compare titles"}
          </Button>
        </CardFooter>
      </Card>

      <ProgressBlock progress={progress} />

      {error && (
        <p className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function buildCompareRow(
  key: string,
  qa: { url: string; title: string; error: string } | undefined,
  live: { url: string; title: string; error: string } | undefined,
): CompareTitleRow {
  const errors = [qa?.error, live?.error].filter(Boolean).join(" | ");
  let match: CompareTitleRow["match"];
  if (!qa || !live) {
    match = "missing";
  } else if (qa.title && live.title && qa.title === live.title) {
    match = "match";
  } else {
    match = "diff";
  }
  return {
    modelKey: key,
    qaUrl: qa?.url ?? "",
    qaTitle: qa?.title ?? "",
    liveUrl: live?.url ?? "",
    liveTitle: live?.title ?? "",
    match,
    error: errors,
  };
}

async function openResults(envelope: ResultEnvelope) {
  if (!isExtensionContext()) return;
  await chrome.storage.session.set({ [RESULTS_STORAGE_KEY]: envelope });
  await chrome.tabs.create({ url: chrome.runtime.getURL("results.html") });
}
