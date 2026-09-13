import { useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  Loader2,
  RotateCcw,
  Search,
  Square,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  isJiraProgress,
  sendJiraMessage,
} from "@/lib/jira-messages";
import {
  DEFAULT_JIRA_STATE,
  type JiraJobState,
} from "@/lib/jira-state";
import { openResultsTab } from "@/lib/open-results";
import { isExtensionContext } from "@/lib/qa-messages";

const JIRA_BASE_URL = "https://jira.secext.samsung.net";

export function JiraTab() {
  const [ticket, setTicket] = useState("");
  const [state, setState] = useState<JiraJobState>(DEFAULT_JIRA_STATE);
  const [error, setError] = useState("");
  const initialized = useRef(false);

  useEffect(() => {
    if (!isExtensionContext()) return;
    let alive = true;

    void sendJiraMessage({ type: "JIRA_GET_STATE" }).then((response) => {
      if (!alive || !response.ok) return;
      setState(response.state);
      if (!initialized.current) {
        setTicket(response.state.input);
        initialized.current = true;
      }
    });

    const onMessage = (message: unknown) => {
      if (isJiraProgress(message)) setState(message.state);
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      alive = false;
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, []);

  async function run(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const response = await sendJiraMessage({
      type: "JIRA_START",
      ticket,
    });
    if (!response.ok) {
      setError(response.error);
      return;
    }
    setState(response.state);
  }

  async function stop() {
    const response = await sendJiraMessage({ type: "JIRA_STOP" });
    if (response.ok) setState(response.state);
  }

  async function reset() {
    const response = await sendJiraMessage({ type: "JIRA_RESET" });
    if (response.ok) setState(response.state);
    setTicket("");
    setError("");
  }

  async function openResults() {
    await openResultsTab({
      kind: "jira",
      issueKey: state.issueKey,
      rows: state.rows,
    });
  }

  const pct = state.total ? (state.done / state.total) * 100 : 0;
  const hasCompleted = !state.running && state.rows.length > 0;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="rounded-md border border-border bg-card p-3 text-xs text-muted-foreground">
        Uses the signed-in Jira session from this Chrome profile. Open{" "}
        {JIRA_BASE_URL} and sign in before running.
      </div>

      <form onSubmit={run} className="flex flex-col gap-3">
        <div className="space-y-1">
          <Label htmlFor="jira-ticket">Jira ticket ID or URL</Label>
          <Input
            id="jira-ticket"
            placeholder="WSC20200018-30690"
            value={ticket}
            onChange={(event) => setTicket(event.target.value)}
            required
            disabled={state.running}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Reads the root ticket and all direct Issue Links. Uses the latest
          SAMSUNGDOTCOM comment containing a URL and returns one representative
          link, preferring p6-qa.samsung.com.
        </p>
        <div className="flex gap-2">
          {state.running ? (
            <Button
              type="button"
              variant="destructive"
              onClick={stop}
              className="flex-1"
            >
              <Square aria-hidden="true" />
              Stop
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={!ticket.trim()}
              className="flex-1"
            >
              <Search aria-hidden="true" />
              Get Jira information
            </Button>
          )}
          {!state.running && (state.rows.length > 0 || state.error) && (
            <Button type="button" variant="outline" onClick={reset}>
              <RotateCcw aria-hidden="true" />
              Reset
            </Button>
          )}
        </div>
      </form>

      {hasCompleted && (
        <Button variant="secondary" size="sm" onClick={openResults}>
          <ExternalLink aria-hidden="true" />
          Open results in new tab
        </Button>
      )}

      {(state.running || state.total > 0) && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium">
              {state.done}/{state.total || "?"}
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
            <p role="status" className="text-[11px] text-muted-foreground">
              {state.status}
            </p>
          )}
        </div>
      )}

      {(error || state.error) && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive"
        >
          {error || state.error}
        </p>
      )}

      {state.running && (
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Loader2 aria-hidden="true" className="size-3 animate-spin" />
          Running in background — safe to close the popup.
        </div>
      )}
    </div>
  );
}
