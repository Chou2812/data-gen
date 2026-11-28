import type {
  ModelFamilyBatchResult,
  ModelUrlEntry,
  PimFamilyModels,
  PimInfoResponse,
  PimListItem,
  PimListResponse,
  PimType,
  QaEntry,
} from "@/types/qa";

export const SAMSUNG_BASE = "https://p6-ap-author.samsung.com";

export function buildListUrl(
  siteCode: string,
  modelKeyword: string,
  pimType: PimType,
): string {
  const params: Record<string, string> = {
    siteCode,
    iaCode: "00000000",
    CategoryGroup: "",
    CategoryType: "",
    CategorySub: "",
    CategorySSub: "",
    periodType: "1",
    periodStartDate: "",
    periodEndDate: "",
    _search: "false",
    nd: Date.now().toString(),
    rows: "10",
    page: "1",
    sidx: "",
    sord: "asc",
    oldNewFlag: "",
    displayFlag: "",
    modelType: "All",
    modelKeyword,
    _: Date.now().toString(),
  };
  if (pimType === "b2b") params.iaTypeCd = "IA015";
  const prefix = pimType === "b2b" ? "bim" : "pim";
  return `${SAMSUNG_BASE}/${prefix}/${pimType}/product/detail/main/v6/list?${new URLSearchParams(params)}`;
}

export function buildInfoUrl(item: PimListItem, pimType: PimType): string {
  const familyName =
    pimType === "b2b"
      ? item.familyEngName || item.familyName || ""
      : item.familyName || item.familyEngName || "";
  const params = new URLSearchParams({
    siteCode: item.siteCode || "th",
    familyName,
    familyId: item.familyId || "",
    iaCode: item.iaCode || "",
    packageUseFlag:
      pimType === "b2b" ? "" : item.packageFlag === "Y" ? "Y" : "N",
    OnlygetPageUrl: "false",
    _: Date.now().toString(),
  });
  const prefix = pimType === "b2b" ? "bim" : "pim";
  return `${SAMSUNG_BASE}/${prefix}/${pimType}/product/detail/basic/v6/info?${params}`;
}

async function getCookieHeader(): Promise<string> {
  // Read cookies explicitly so HttpOnly cookies travel with requests issued
  // from the service-worker context (credentials:'include' alone is not
  // always enough there).
  try {
    const cookies = await chrome.cookies.getAll({ url: SAMSUNG_BASE });
    return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  } catch {
    return "";
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  if (!url.startsWith(SAMSUNG_BASE)) {
    throw new Error(`URL not allowed: ${url}`);
  }
  const cookieHeader = await getCookieHeader();
  const res = await fetch(url, {
    credentials: "include",
    headers: {
      ...(cookieHeader && { cookie: cookieHeader }),
      accept: "application/json, */*",
      referer: `${SAMSUNG_BASE}/`,
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const detail = body.slice(0, 200) || res.statusText;
    throw new Error(`HTTP ${res.status} — ${detail}`);
  }
  return (await res.json()) as T;
}

export async function fetchEntryInfo(entry: QaEntry): Promise<PimInfoResponse> {
  const item = await fetchFirstListItem(
    entry.siteCode,
    entry.modelKeyword,
    entry.pimType,
  );
  const infoUrl = buildInfoUrl(item, entry.pimType);
  return fetchJson<PimInfoResponse>(infoUrl);
}

export async function fetchFirstListItem(
  siteCode: string,
  modelKeyword: string,
  pimType: PimType,
): Promise<PimListItem> {
  const listUrl = buildListUrl(siteCode, modelKeyword, pimType);
  const listData = await fetchJson<PimListResponse>(listUrl);
  const item = listData?.data?.list?.[0];
  if (!item) {
    throw new Error(
      `No items found in list (statusCode=${listData?.statusCode}, message=${listData?.statusMessage})`,
    );
  }
  return item;
}

export async function fetchFamilyModels(
  modelCode: string,
  siteCode = "th",
  pimType: PimType = "b2c",
): Promise<PimFamilyModels> {
  const target = modelCode.trim().toUpperCase();
  if (!target) throw new Error("Enter a model code.");

  const result = await findFamilyModels(target, siteCode, pimType);
  if (!result) throw new Error(`No PIM family contains ${target} for ${siteCode}.`);
  return result;
}

async function findFamilyModels(
  target: string,
  siteCode: string,
  pimType: PimType,
): Promise<PimFamilyModels | null> {
  const listing = await fetchJson<PimListResponse>(
    buildListUrl(siteCode, target, pimType),
  );
  const checkedFamilies = new Set<string>();

  for (const item of listing.data?.list ?? []) {
    if (!item.familyId || checkedFamilies.has(item.familyId)) continue;
    checkedFamilies.add(item.familyId);

    const url = buildInfoUrl({ ...item, siteCode: item.siteCode || siteCode }, pimType);
    const detail = await fetchJson<PimInfoResponse>(url);
    const models = new Map<string, ModelUrlEntry>();
    for (const model of detail.data?.modelUrlList ?? []) {
      const code = model.modelCode?.trim().toUpperCase();
      if (code && !models.has(code)) models.set(code, { ...model, modelCode: code });
    }

    if (models.delete(target)) {
      return {
        familyId: item.familyId,
        familyName: new URL(url).searchParams.get("familyName") ?? "",
        modelCode: target,
        relatedModels: [...models.values()],
      };
    }
  }

  return null;
}

export async function fetchModelFamilies(
  modelCodes: string[],
  siteCode: string,
  pimType: PimType,
): Promise<ModelFamilyBatchResult> {
  const codes = new Set(modelCodes.map((code) => code.trim().toUpperCase()).filter(Boolean));
  if (!codes.size) throw new Error("Enter at least one model code.");

  const result: ModelFamilyBatchResult = { rows: [], missing: [], failed: [] };
  for (const modelCode of codes) {
    try {
      const family = await findFamilyModels(modelCode, siteCode, pimType);
      if (family) {
        result.rows.push({ modelCode, familyId: family.familyId, familyName: family.familyName });
      } else {
        result.missing.push(modelCode);
      }
    } catch {
      result.failed.push(modelCode);
    }
  }
  result.rows.sort((a, b) =>
    a.familyName.localeCompare(b.familyName) ||
    a.familyId.localeCompare(b.familyId) ||
    a.modelCode.localeCompare(b.modelCode),
  );
  return result;
}

export const WORKFLOW_STATUS_URL = `${SAMSUNG_BASE}/sysapi/v6/check/workflow-status`;
export const WORKFLOW_PAYLOAD_PREFIX = "/content/samsung";

export interface WorkflowEntry {
  jobId: string;
  workflowTitle: string;
  status: string;
  startTime: string;
  payload: string;
  statusInfo: string;
}

// POSTs the AEM path to /sysapi/v6/check/workflow-status as form-encoded
// data (path + workflowSearchYn). The response is a JSON array — entries
// like {workflowTitle, status: "RUNNING"} when a workflow is in flight, or
// {message, status: "AVAILABLE"} when none.
export async function fetchWorkflowStatus(
  pageUrl: string,
): Promise<{ entries: WorkflowEntry[]; raw: string }> {
  const path = `${WORKFLOW_PAYLOAD_PREFIX}${pageUrl}`;
  const cookieHeader = await getCookieHeader();
  const body = new URLSearchParams({
    path,
    workflowSearchYn: "Y",
  });
  const res = await fetch(WORKFLOW_STATUS_URL, {
    method: "POST",
    credentials: "include",
    headers: {
      ...(cookieHeader && { cookie: cookieHeader }),
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
      accept: "application/json, text/javascript, */*; q=0.01",
      "x-requested-with": "XMLHttpRequest",
      referer: `${SAMSUNG_BASE}/`,
    },
    body,
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(
      `HTTP ${res.status} — ${errBody.slice(0, 200) || res.statusText}`,
    );
  }
  const raw = await res.text();
  console.log("[workflow-status]", path, "→", raw);
  if (!raw.trim()) return { entries: [], raw };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Non-JSON workflow response: ${raw.slice(0, 200)}`);
  }
  if (!Array.isArray(parsed)) return { entries: [], raw };
  return { entries: parsed.map((item) => normalizeEntry(item)), raw };
}

function normalizeEntry(raw: unknown): WorkflowEntry {
  const o =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const str = (k: string): string =>
    typeof o[k] === "string" ? (o[k] as string) : "";
  return {
    jobId: str("jobId"),
    workflowTitle: str("workflowTitle"),
    status: str("status"),
    startTime: str("startTime"),
    payload: str("payload"),
    statusInfo: str("statusInfo"),
  };
}

export function pickModelUrl(
  info: PimInfoResponse,
  modelKeyword: string,
): string {
  const list = info?.data?.modelUrlList ?? [];
  const target = modelKeyword.toUpperCase();
  const match = list.find(
    (m) => (m.modelCode || "").toUpperCase() === target,
  );
  return match?.modelUrl || list[0]?.modelUrl || "";
}

export const sleep = (ms: number) =>
  new Promise<void>((res) => setTimeout(res, ms));

export const randBetween = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;
