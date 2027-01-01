import type { TokenUsage } from "@/lib/ai/types";

/**
 * Underlying per-token rates for the models 3almny routes to.
 * Source of truth: docs/ai/7-models-tokens-and-cost-overview.md.
 * OpenCode Go responses usually include `opencode.list_cost`; when present we
 * store that actual number and this table is only the fallback.
 */
export interface ModelPricing {
  inputPer1MUsd: number;
  cachedInputPer1MUsd: number;
  outputPer1MUsd: number;
  free?: boolean;
}

/**
 * Rate card keyed by model ID for admin telemetry estimates.
 */
export const MODEL_PRICING: Record<string, ModelPricing> = {
  "gpt-6-luna": {
    inputPer1MUsd: 0.1,
    cachedInputPer1MUsd: 0.01,
    outputPer1MUsd: 0.5,
  },
  "gpt-5.6-luna": {
    inputPer1MUsd: 0.1,
    cachedInputPer1MUsd: 0.01,
    outputPer1MUsd: 0.5,
  },
  "gemini-4-argon": {
    inputPer1MUsd: 2.0,
    cachedInputPer1MUsd: 0.2,
    outputPer1MUsd: 10.0,
  },
  "deepseek-v4.1-flash": {
    inputPer1MUsd: 0.3,
    cachedInputPer1MUsd: 0.03,
    outputPer1MUsd: 1.2,
  },
  "gemini-3.5-flash-lite": {
    inputPer1MUsd: 0,
    cachedInputPer1MUsd: 0,
    outputPer1MUsd: 0,
    free: true,
  },
  "gemini-3.5-flash": {
    inputPer1MUsd: 0,
    cachedInputPer1MUsd: 0,
    outputPer1MUsd: 0,
    free: true,
  },
  "gemma-4-31b-it": {
    inputPer1MUsd: 0,
    cachedInputPer1MUsd: 0,
    outputPer1MUsd: 0,
    free: true,
  },
  "gemma-4-26b-a4b-it": {
    inputPer1MUsd: 0,
    cachedInputPer1MUsd: 0,
    outputPer1MUsd: 0,
    free: true,
  },
};

const FREE_PRICING: ModelPricing = {
  inputPer1MUsd: 0,
  cachedInputPer1MUsd: 0,
  outputPer1MUsd: 0,
  free: true,
};

export function getModelPricing(model: string): ModelPricing {
  const normalized = model.trim().toLowerCase();
  return MODEL_PRICING[normalized] ?? FREE_PRICING;
}

/**
 * Cost in USD for a call. Cached input is billed at the discounted rate.
 * `costUsd` already stored on the row takes precedence when aggregating.
 */
export function rateCardCostUsd(model: string, usage: TokenUsage): number {
  const pricing = getModelPricing(model);
  if (pricing.free) return 0;

  const inputTokens = Math.max(0, usage.inputTokens);
  const cachedInputTokens = Math.min(
    inputTokens,
    Math.max(0, usage.cachedInputTokens)
  );
  const freshInputTokens = inputTokens - cachedInputTokens;

  return (
    (freshInputTokens / 1_000_000) * pricing.inputPer1MUsd +
    (cachedInputTokens / 1_000_000) * pricing.cachedInputPer1MUsd +
    (Math.max(0, usage.outputTokens) / 1_000_000) * pricing.outputPer1MUsd
  );
}

export function resolveCostUsd(model: string, usage: TokenUsage): number {
  if (usage.costUsd > 0) return usage.costUsd;
  return rateCardCostUsd(model, usage);
}

/** Human-friendly money labels for the tiny per-call amounts this app creates. */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "$0.00";
  if (value < 0.001) return `$${value.toFixed(6)}`;
  if (value < 0.01) return `$${value.toFixed(4)}`;
  if (value < 1) return `$${value.toFixed(3)}`;
  return `$${value.toFixed(2)}`;
}

export function formatTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return new Intl.NumberFormat("en-US").format(Math.round(value));
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}
