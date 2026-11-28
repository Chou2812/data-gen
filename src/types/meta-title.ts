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

export interface ModelLookupResultRow {
  url: string;
  modelCode: string;
  modelName: string;
  source: string;
  error: string;
}

export interface WorkflowResultRow {
  modelKeyword: string;
  modelCode: string;
  marketingName: string;
  requestTitle: string;
  pageUrl: string;
  workflowTitle: string;
  status: string;
  startTime: string;
  error: string;
  rawResponse: string;
}

export type ResultEnvelope =
  | { kind: "brief"; filename: string; rows: import("./brief").BriefResultRow[] }
  | { kind: "qa"; rows: import("./qa").QaResultRow[] }
  | {
      kind: "jira";
      issueKey: string;
      rows: import("../lib/jira").JiraRow[];
    }
  | { kind: "metaTitle"; flavor: MetaTitleKind; rows: MetaTitleRow[] }
  | { kind: "compareTitle"; rows: CompareTitleRow[] }
  | { kind: "modelLookup"; rows: ModelLookupResultRow[] }
  | ({ kind: "modelFamily" } & import("./qa").ModelFamilyBatchResult)
  | {
      kind: "workflow";
      siteCode: string;
      pimType: import("./qa").PimType;
      rows: WorkflowResultRow[];
    };
