export interface BriefResultRow {
  id: string;
  source: string;
  modelCodes: string[];
  briefInput: string;
  headline: string;
  subheadline: string;
  warning?: string;
}
