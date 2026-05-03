export type MetaTitleKind = "qa" | "live";

export interface MetaTitleRow {
  url: string;
  title: string;
  source: string;
  error: string;
}

export interface CompareTitleRow {
  modelKey: string;
  qaUrl: string;
  qaTitle: string;
  liveUrl: string;
  liveTitle: string;
  match: "match" | "diff" | "missing";
  error: string;
}

export type ResultEnvelope =
  | { kind: "qa"; rows: import("./qa").QaResultRow[] }
  | { kind: "metaTitle"; flavor: MetaTitleKind; rows: MetaTitleRow[] }
  | { kind: "compareTitle"; rows: CompareTitleRow[] };

export const RESULTS_STORAGE_KEY = "latestResults";
