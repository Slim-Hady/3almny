import type { TokenUsage } from "@/lib/ai/types";

export interface ParsedProviderText {
  text: string;
  usage?: TokenUsage;
}

interface GoogleUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
  cachedContentTokenCount?: number;
  thoughtsTokenCount?: number;
  cost?: number;
  opencode?: { list_cost?: number };
}

interface GoogleEnvelope {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
  }>;
  usageMetadata?: GoogleUsageMetadata;
}

interface OpenAiUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
  cost?: number;
  opencode?: { list_cost?: number };
}

interface OpenAiEnvelope {
  choices?: Array<{
    delta?: { content?: string | null };
    message?: { content?: string | null };
  }>;
  usage?: OpenAiUsage | null;
}

function positiveNumber(...values: Array<number | null | undefined>): number {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      return value;
    }
  }
  return 0;
}

function normalizeGoogleUsage(metadata: GoogleUsageMetadata): TokenUsage {
  const inputTokens = Math.max(0, Math.round(metadata.promptTokenCount ?? 0));
  const candidates = Math.max(
    0,
    Math.round(metadata.candidatesTokenCount ?? 0)
  );
  const thoughts = Math.max(0, Math.round(metadata.thoughtsTokenCount ?? 0));
  const total = Math.max(0, Math.round(metadata.totalTokenCount ?? 0));
  const outputTokens =
    total > inputTokens ? total - inputTokens : candidates + thoughts;

  return {
    inputTokens,
    outputTokens,
    cachedInputTokens: Math.min(
      inputTokens,
      Math.max(0, Math.round(metadata.cachedContentTokenCount ?? 0))
    ),
    costUsd: positiveNumber(metadata.opencode?.list_cost, metadata.cost),
    estimated: false,
  };
}

function normalizeOpenAiUsage(usage: OpenAiUsage): TokenUsage {
  const inputTokens = Math.max(0, Math.round(usage.prompt_tokens ?? 0));
  const total = Math.max(0, Math.round(usage.total_tokens ?? 0));
  const completion = usage.completion_tokens;
  const outputTokens = Math.max(
    0,
    Math.round(
      typeof completion === "number"
        ? completion
        : total > inputTokens
          ? total - inputTokens
          : 0
    )
  );

  return {
    inputTokens,
    outputTokens,
    cachedInputTokens: Math.min(
      inputTokens,
      Math.max(0, Math.round(usage.prompt_tokens_details?.cached_tokens ?? 0))
    ),
    costUsd: positiveNumber(usage.opencode?.list_cost, usage.cost),
    estimated: false,
  };
}

function parseSseDataLines(sseText: string): string[] {
  const payloads: string[] = [];
  for (const rawLine of sseText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    payloads.push(data);
  }
  return payloads;
}

function isSsePayload(bodyText: string): boolean {
  return bodyText.trimStart().startsWith("data:") || bodyText.includes("\ndata:");
}

/**
 * Parses both Google v1beta SSE streams and plain JSON completions while
 * preserving `usageMetadata` (tokens + OpenCode Go list cost) for telemetry.
 */
export function parseGoogleSseOrJson(
  bodyText: string
): ParsedProviderText | null {
  const trimmed = bodyText.trim();
  if (!trimmed) return { text: "" };

  if (isSsePayload(trimmed)) {
    const parts: string[] = [];
    let usage: TokenUsage | undefined;

    for (const chunk of parseSseDataLines(trimmed)) {
      try {
        const parsed = JSON.parse(chunk) as GoogleEnvelope;
        for (const part of parsed.candidates?.[0]?.content?.parts ?? []) {
          if (part.thought) continue;
          if (typeof part.text === "string") parts.push(part.text);
        }
        if (parsed.usageMetadata) {
          usage = normalizeGoogleUsage(parsed.usageMetadata);
        }
      } catch {
        // Ignore partial non-JSON SSE keepalive frames.
      }
    }

    return { text: parts.join(""), usage };
  }

  try {
    const parsed = JSON.parse(trimmed) as GoogleEnvelope;
    const text =
      parsed.candidates?.[0]?.content?.parts
        ?.filter((part) => !part.thought)
        .map((part) => part.text ?? "")
        .join("") ?? "";

    return {
      text,
      usage: parsed.usageMetadata
        ? normalizeGoogleUsage(parsed.usageMetadata)
        : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Parses OpenAI-compatible SSE streams (including OpenCode Go), capturing the
 * final `usage` frame enabled by `stream_options.include_usage`.
 */
export function parseOpenAiSseOrJson(
  bodyText: string
): ParsedProviderText | null {
  const trimmed = bodyText.trim();
  if (!trimmed) return { text: "" };

  if (isSsePayload(trimmed)) {
    const parts: string[] = [];
    let usage: TokenUsage | undefined;

    for (const chunk of parseSseDataLines(trimmed)) {
      try {
        const parsed = JSON.parse(chunk) as OpenAiEnvelope;
        const delta = parsed.choices?.[0]?.delta?.content;
        const message = parsed.choices?.[0]?.message?.content;
        if (typeof delta === "string") {
          parts.push(delta);
        } else if (typeof message === "string") {
          parts.push(message);
        }
        if (parsed.usage) {
          usage = normalizeOpenAiUsage(parsed.usage);
        }
      } catch {
        // Ignore partial non-JSON SSE keepalive frames.
      }
    }

    return { text: parts.join(""), usage };
  }

  try {
    const parsed = JSON.parse(trimmed) as OpenAiEnvelope;
    return {
      text: parsed.choices?.[0]?.message?.content ?? "",
      usage: parsed.usage ? normalizeOpenAiUsage(parsed.usage) : undefined,
    };
  } catch {
    return null;
  }
}
