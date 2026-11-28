export type PimType = "b2c" | "b2b";

export const SITE_OPTIONS = [
  { value: "th", label: "TH — Thailand" },
  { value: "sg", label: "SG — Singapore" },
  { value: "my", label: "MY — Malaysia" },
  { value: "id", label: "ID — Indonesia" },
  { value: "ph", label: "PH — Philippines" },
  { value: "vn", label: "VN — Vietnam" },
  { value: "hk", label: "HK — Hong Kong" },
  { value: "tw", label: "TW — Taiwan" },
  { value: "au", label: "AU — Australia" },
  { value: "nz", label: "NZ — New Zealand" },
  { value: "in", label: "IN — India" },
] as const;

export type SiteCode = (typeof SITE_OPTIONS)[number]["value"];

export type EntryStatus = "idle" | "running" | "succeeded" | "failed";

export interface QaEntry {
  id: number;
  siteCode: string;
  modelKeyword: string;
  pimType: PimType;
  checked: boolean;
  status: EntryStatus;
  result?: PimInfoResponse;
  error?: string;
}

export interface PimListItem {
  siteCode?: string;
  familyName?: string;
  familyEngName?: string;
  familyId?: string;
  iaCode?: string;
  packageFlag?: string;
  modelCode?: string;
  pageUrl?: string;
  marketingName?: string;
  requestTitle?: string;
  lastWorkValue?: string;
}

export interface PimListResponse {
  statusCode?: string;
  statusMessage?: string;
  data?: { list?: PimListItem[] };
}

export interface ModelUrlEntry {
  modelCode?: string;
  modelUrl?: string;
}

export interface PimInfoResponse {
  data?: { modelUrlList?: ModelUrlEntry[] };
}

export interface PimFamilyModels {
  familyId: string;
  familyName: string;
  modelCode: string;
  relatedModels: ModelUrlEntry[];
}

export interface ModelFamilyResultRow {
  modelCode: string;
  familyId: string;
  familyName: string;
}

export interface ModelFamilyBatchResult {
  rows: ModelFamilyResultRow[];
  missing: string[];
  failed: string[];
}

export interface QaResultRow {
  siteCode: string;
  modelKeyword: string;
  pimType: PimType;
  modelUrl: string;
  error: string;
  dupColor: string;
}
