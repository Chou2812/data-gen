export interface JiraRow {
  key: string;
  title: string;
  relationship: string;
  issueUrl: string;
  url: string;
  urls: string[];
  commentDate: string;
  error: string;
}

export const JIRA_BASE_URL = "https://jira.secext.samsung.net";

const PDP_ISSUE_TYPES = new Set(["PDP Task", "PDP Task(automatic)"]);

const PDP_STATUSES = new Set([
  "PRODUCTION QA",
  "PRODUCTION",
  "FINAL QA",
  "READY FOR LIVE",
  "KNOX APPROVAL",
]);

interface Issue {
  key: string;
  fields: {
    summary: string;
    issuetype?: { name: string };
    status?: { name: string };
    issuelinks?: {
      type: { inward: string; outward: string };
      inwardIssue?: Issue;
      outwardIssue?: Issue;
    }[];
  };
}

interface Comment {
  author?: { name?: string; key?: string; displayName?: string };
  body?: string;
  created: string;
}

export function jiraBaseUrl(raw: string): string {
  const url = new URL(raw.trim());
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Enter a valid HTTPS Jira base URL.");
  }
  return url.href.replace(/\/+$/, "");
}

export function jiraIssueId(raw: string, base = JIRA_BASE_URL): string {
  let issueId = raw.trim();
  if (/^https:\/\//i.test(issueId)) {
    const issueUrl = new URL(issueId);
    if (issueUrl.origin !== base) {
      throw new Error("Use a ticket URL from jira.secext.samsung.net.");
    }
    issueId = issueUrl.pathname.match(/^\/browse\/([^/]+)\/?$/)?.[1] ?? "";
  }
  if (!/^(?:[A-Z][A-Z0-9_]*-\d+|\d+)$/i.test(issueId)) {
    throw new Error("Enter a Jira issue key (ABC-123) or numeric ID.");
  }
  return issueId.toUpperCase();
}

export function commentUrls(body: string): string[] {
  const matches = body.match(/https?:\/\/[^\s<>\[\]|"\\]+/g) ?? [];
  return [
    ...new Set(
      matches
        .map((value) => value.replace(/[.,;!?)]+$/, ""))
        .filter((value) => {
          try {
            return Boolean(new URL(value).hostname);
          } catch {
            return false;
          }
        }),
    ),
  ];
}

export function representativeComment(comments: Comment[]) {
  const candidates = comments
    .filter((comment) =>
      [
        comment.author?.name,
        comment.author?.key,
        comment.author?.displayName,
      ].some((name) => name?.trim().toUpperCase() === "SAMSUNGDOTCOM"),
    )
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  for (const comment of candidates) {
    const urls = commentUrls(comment.body ?? "");
    if (urls.length) {
      const representativeUrl =
        urls.find(
          (url) =>
            new URL(url).hostname.toLowerCase() === "p6-qa.samsung.com",
        ) ?? urls[0];
      return {
        url: representativeUrl,
        urls: [representativeUrl],
        commentDate: comment.created,
      };
    }
  }
  return { url: "", urls: [], commentDate: "" };
}

async function jiraHttpError(response: Response): Promise<Error> {
  const hints: Record<number, string> = {
    401: "Jira session is not authenticated. Open Jira, sign in, then retry.",
    403: "Access denied. Check issue permissions and Jira access policy.",
    404: "Issue not found or inaccessible.",
    498: "Jira or its gateway rejected the browser session. Open Jira in this Chrome profile, sign in again, then retry.",
  };
  let detail = "";
  try {
    const body = await response.text();
    if (response.headers.get("content-type")?.includes("application/json")) {
      const data = JSON.parse(body);
      const messages = [
        data?.message,
        data?.error,
        ...(Array.isArray(data?.errorMessages) ? data.errorMessages : []),
        ...Object.values(
          data?.errors && typeof data.errors === "object" ? data.errors : {},
        ),
      ];
      detail = messages
        .filter((value): value is string => typeof value === "string")
        .join("; ");
    } else if (/text\/plain/i.test(response.headers.get("content-type") ?? "")) {
      detail = body;
    } else {
      detail =
        "Server returned a non-JSON error page (possibly a proxy or sign-in page).";
    }
  } catch {
    detail = "Unable to read server error details.";
  }
  detail = detail
    .replace(/Bearer\s+[^\s,;"<>]+/gi, "Bearer [REDACTED]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
  return new Error(
    `Jira HTTP ${response.status}: ${hints[response.status] ?? "Request failed."}${detail ? ` Server detail: ${detail}` : ""}`,
  );
}

export async function lookupJira(
  base: string,
  ticket: string,
  signal: AbortSignal,
  progress: (
    message: string,
    completed: number,
    total: number,
  ) => void | Promise<void>,
): Promise<JiraRow[]> {
  base = jiraBaseUrl(base);
  ticket = jiraIssueId(ticket, base);

  async function get<T>(path: string): Promise<T> {
    const response = await fetch(`${base}/rest/api/2/${path}`, {
      headers: {
        Accept: "application/json, text/javascript, */*; q=0.01",
        "Cache-Control": "no-cache",
        "X-Requested-With": "XMLHttpRequest",
      },
      credentials: "include",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    });
    if (!response.ok) throw await jiraHttpError(response);
    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new Error(
        "Jira returned a non-JSON response. Open Jira in this Chrome profile and confirm that the session is signed in.",
      );
    }
    return response.json() as Promise<T>;
  }

  await progress("Loading ticket and Issue Links...", 0, 0);
  const root = await get<Issue>(
    `issue/${encodeURIComponent(ticket)}?fields=summary,issuelinks`,
  );
  const linkedIssues: { issue: Issue; relationship: string }[] = [];
  for (const link of root.fields.issuelinks ?? []) {
    if (link.inwardIssue) {
      linkedIssues.push({ issue: link.inwardIssue, relationship: link.type.inward });
    }
    if (link.outwardIssue) {
      linkedIssues.push({ issue: link.outwardIssue, relationship: link.type.outward });
    }
  }
  const targets: typeof linkedIssues = [];
  const details = new Map<string, Issue>();
  for (const linked of linkedIssues) {
    signal.throwIfAborted();
    let issue = details.get(linked.issue.key) ?? linked.issue;
    if (!issue.fields?.issuetype?.name || !issue.fields?.status?.name) {
      await progress(`Checking type and status: ${issue.key}`, 0, 0);
      issue = await get<Issue>(
        `issue/${encodeURIComponent(issue.key)}?fields=summary,issuetype,status`,
      );
    }
    details.set(linked.issue.key, issue);
    if (
      PDP_ISSUE_TYPES.has(issue.fields.issuetype?.name ?? "") &&
      PDP_STATUSES.has(issue.fields.status?.name ?? "")
    ) {
      targets.push({ ...linked, issue });
    }
  }
  await progress(`Found ${targets.length} matching Issue Links.`, 0, targets.length);

  const cache = new Map<string, Omit<JiraRow, "relationship">>();
  const rows: JiraRow[] = [];
  for (const { issue, relationship } of targets) {
    signal.throwIfAborted();
    await progress(
      `Loading comments ${rows.length + 1}/${targets.length}: ${issue.key}`,
      rows.length,
      targets.length,
    );
    if (!cache.has(issue.key)) {
      const row = {
        key: issue.key,
        title: issue.fields?.summary ?? "",
        issueUrl: `${base}/browse/${encodeURIComponent(issue.key)}`,
        url: "",
        urls: [] as string[],
        commentDate: "",
        error: "",
      };
      try {
        if (!row.title) {
          row.title = (
            await get<Issue>(
              `issue/${encodeURIComponent(issue.key)}?fields=summary`,
            )
          ).fields.summary;
        }
        const comments: Comment[] = [];
        let startAt = 0;
        while (true) {
          const page = await get<{
            comments: Comment[];
            total: number;
            startAt: number;
          }>(
            `issue/${encodeURIComponent(issue.key)}/comment?startAt=${startAt}&maxResults=100`,
          );
          if (
            !Array.isArray(page.comments) ||
            !Number.isFinite(page.total) ||
            page.startAt !== startAt
          ) {
            throw new Error("Unexpected Jira comment pagination response.");
          }
          comments.push(...page.comments);
          startAt += page.comments.length;
          if (startAt >= page.total) break;
          if (!page.comments.length) {
            throw new Error("Jira returned an incomplete comments page.");
          }
        }
        Object.assign(row, representativeComment(comments));
      } catch (error) {
        signal.throwIfAborted();
        row.error =
          error instanceof Error ? error.message : "Unable to load issue comments";
      }
      cache.set(issue.key, row);
    }
    rows.push({ ...cache.get(issue.key)!, relationship });
    await progress(
      `Loaded ${rows.length}/${targets.length}: ${issue.key}`,
      rows.length,
      targets.length,
    );
  }
  return rows;
}

export function jiraCsv(rows: JiraRow[]): string {
  const quote = (value: string) =>
    `"${(/^[=+@\-\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
  return (
    "\uFEFF" +
    [
      [
        "Jira ID",
        "Jira Title",
        "Issue Link",
        "Jira URL",
        "Result",
        "Comment URL",
        "Comment Date",
        "Status",
      ],
      ...rows.map((row) => [
        row.key,
        row.title,
        row.relationship,
        row.issueUrl,
        row.url,
        row.urls.join("\n"),
        row.commentDate,
        row.error || (row.url ? "OK" : "No URL from SAMSUNGDOTCOM"),
      ]),
    ]
      .map((row) => row.map(quote).join(","))
      .join("\r\n")
  );
}
