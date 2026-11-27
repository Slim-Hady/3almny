export const ADMIN_RANGE_KEYS = ["7d", "30d", "90d", "all"] as const;

export type AdminRangeKey = (typeof ADMIN_RANGE_KEYS)[number];

export type AdminAccent =
  | "coral"
  | "mint"
  | "butter"
  | "lavender"
  | "ochre"
  | "rose"
  | "chalkboard";

export interface AdminRangeInfo {
  key: AdminRangeKey;
  label: string;
  days: number | null;
  since: string | null;
}

export interface AdminKpis {
  totalRequests: number;
  totalGenerations: number;
  totalCacheHits: number;
  totalFailures: number;
  cacheHitRate: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  totalTokens: number;
  spentUsd: number;
  avgLatencyMs: number;
  /** Requests whose provider returned token metadata (or a local estimate). */
  trackedRequests: number;
  /** Requests whose token counts were locally estimated. */
  estimatedRequests: number;
}

export interface AdminFeatureModelStats {
  model: string;
  provider: string;
  requests: number;
  totalTokens: number;
  costUsd: number;
}

export interface AdminFeatureStats {
  task: string;
  label: string;
  group: string;
  description: string;
  unit: string;
  accent: AdminAccent;
  requests: number;
  generations: number;
  cacheHits: number;
  failures: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  totalTokens: number;
  costUsd: number;
  avgLatencyMs: number;
  lastUsedAt: string | null;
  models: AdminFeatureModelStats[];
}

export interface AdminModelStats {
  model: string;
  provider: string;
  requests: number;
  generations: number;
  totalTokens: number;
  costUsd: number;
}

export interface AdminDailyPoint {
  date: string;
  requests: number;
  generations: number;
  totalTokens: number;
  costUsd: number;
}

export interface AdminArtifactStats {
  users: number;
  lectures: number;
  slides: number;
  visualLessons: number;
  summaries: number;
  cheatSheets: number;
  whiteboardPlans: number;
  whiteboardSessions: number;
  chatMessages: number;
}

export interface AdminOverviewResponse {
  generatedAt: string;
  range: AdminRangeInfo;
  kpis: AdminKpis;
  features: AdminFeatureStats[];
  models: AdminModelStats[];
  daily: AdminDailyPoint[];
  artifacts: AdminArtifactStats;
}
