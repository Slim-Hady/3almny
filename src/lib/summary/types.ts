export type SummaryModeKey = "DETAILED" | "FAST";

export const SUMMARY_SCHEMA_VERSION = "1.0";
export const SUMMARY_DETAILED_PROMPT_VERSION = "summary_detailed_v3";
export const SUMMARY_FAST_PROMPT_VERSION = "summary_fast_v3";

export interface DetailedSummarySection {
  slideNumbers: number[];
  primaryImageSlide: number;
  heading: string;
  simpleExplanation: string;
  diagramWalkthrough?: string;
  keyBullets: string[];
  equationsLatex: string[];
  examTip: string;
}

export interface DetailedSummaryContent {
  title: string;
  overview: string;
  logisticsNote: string;
  estimatedReadMinutes: number;
  sections: DetailedSummarySection[];
}

export interface FastSummaryTopic {
  topicNumber: number;
  headline: string;
  slideRange: string;
  takeaways: string[];
  equationsLatex: string[];
  examSignal?: string;
}

export interface FastSummaryContent {
  title: string;
  estimatedReadMinutes: number;
  logisticsNote: string;
  topics: FastSummaryTopic[];
}

export interface SummaryMeta {
  cached: boolean;
  mode: SummaryModeKey;
  schemaVersion: string;
  promptVersion: string;
  modelUsed: string;
  providerUsed: string;
  latencyMs?: number;
  updatedAt: string;
}

export interface DetailedSummaryBundle {
  summary: DetailedSummaryContent;
  meta: SummaryMeta;
}

export interface FastSummaryBundle {
  summary: FastSummaryContent;
  meta: SummaryMeta;
}

export interface GetSummaryStateResponse {
  lectureId: string;
  detailed: DetailedSummaryBundle | null;
  fast: FastSummaryBundle | null;
}

export interface GenerateSummaryRequest {
  mode: SummaryModeKey;
  forceRegenerate?: boolean;
}

export type GenerateSummaryResponse =
  | {
      mode: "DETAILED";
      summary: DetailedSummaryContent;
      meta: SummaryMeta;
    }
  | {
      mode: "FAST";
      summary: FastSummaryContent;
      meta: SummaryMeta;
    };
