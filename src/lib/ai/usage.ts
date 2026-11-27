import type { AiInlineImage, TokenUsage } from "@/lib/ai/types";

/**
 * Rough token estimate used only when the upstream provider does not return
 * `usage` metadata (e.g. a proxy that strips stream usage). The dashboard marks
 * these rows as estimated so the numbers stay honest.
 */
const CHARS_PER_TOKEN = 4;
const IMAGE_TOKEN_ESTIMATE = 750;

export function emptyTokenUsage(): TokenUsage {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cachedInputTokens: 0,
    costUsd: 0,
    estimated: false,
  };
}

export function addTokenUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cachedInputTokens: a.cachedInputTokens + b.cachedInputTokens,
    costUsd: a.costUsd + b.costUsd,
    estimated: a.estimated || b.estimated,
  };
}

export function estimateTokenUsage(params: {
  systemPrompt?: string;
  userPrompt: string;
  images?: AiInlineImage[];
  imageCount?: number;
  outputText: string;
}): TokenUsage {
  const inputChars =
    (params.systemPrompt?.length ?? 0) + params.userPrompt.length;
  const imageTokens =
    Math.max(params.images?.length ?? 0, params.imageCount ?? 0) *
    IMAGE_TOKEN_ESTIMATE;

  return {
    inputTokens: Math.max(
      1,
      Math.ceil(inputChars / CHARS_PER_TOKEN) + imageTokens
    ),
    outputTokens: Math.max(
      1,
      Math.ceil(params.outputText.length / CHARS_PER_TOKEN)
    ),
    cachedInputTokens: 0,
    costUsd: 0,
    estimated: true,
  };
}

/**
 * Splits one batch call's usage across the slides it covered so per-slide
 * telemetry rows still sum back to the real call total.
 */
export function splitTokenUsage(usage: TokenUsage, parts: number): TokenUsage {
  const divisor = Math.max(1, Math.floor(parts));
  if (divisor === 1) return usage;

  const split = (value: number) => Math.max(0, Math.round(value / divisor));
  return {
    inputTokens: split(usage.inputTokens),
    outputTokens: split(usage.outputTokens),
    cachedInputTokens: split(usage.cachedInputTokens),
    costUsd: usage.costUsd / divisor,
    estimated: usage.estimated,
  };
}

export function normalizeTokenUsage(
  value: Partial<TokenUsage> | null | undefined
): TokenUsage {
  if (!value) return emptyTokenUsage();
  return {
    inputTokens: Math.max(0, Math.round(value.inputTokens ?? 0)),
    outputTokens: Math.max(0, Math.round(value.outputTokens ?? 0)),
    cachedInputTokens: Math.max(0, Math.round(value.cachedInputTokens ?? 0)),
    costUsd:
      typeof value.costUsd === "number" && Number.isFinite(value.costUsd)
        ? Math.max(0, value.costUsd)
        : 0,
    estimated: Boolean(value.estimated),
  };
}
