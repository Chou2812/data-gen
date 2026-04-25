import type {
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
  const listUrl = buildListUrl(
    entry.siteCode,
    entry.modelKeyword,
    entry.pimType,
  );
  const listData = await fetchJson<PimListResponse>(listUrl);
  const item = listData?.data?.list?.[0];
  if (!item) {
    throw new Error(
      `No items found in list (statusCode=${listData?.statusCode}, message=${listData?.statusMessage})`,
    );
  }
  const infoUrl = buildInfoUrl(item, entry.pimType);
  return fetchJson<PimInfoResponse>(infoUrl);
}

export const sleep = (ms: number) =>
  new Promise<void>((res) => setTimeout(res, ms));

export const randBetween = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;
