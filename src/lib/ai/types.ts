import type { ZodType, ZodTypeDef } from "zod";

export type AiTaskName =
  | "visual_lesson"
  | "checkpoint_grade"
  | "excalidraw_plan"
  | "excalidraw_qa"
  | "excalidraw_grade"
  | "summary_detailed"
  | "summary_fast"
  | "cheat_sheet"
  | "slide_chat";

export interface AiInlineImage {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  dataBase64: string;
}

export type AiProviderKind = "opencode" | "gemini";

export type ModelProtocol =
  | "opencode_google"
  | "opencode_openai"
  | "gemini_free";

export type ModelSpec =
  | "go:gpt-6-luna"
  | "go:gpt-5.6-luna"
  | "go:gemini-4-argon"
  | "go:deepseek-v4.1-flash"
  | "gemini:gemini-3.5-flash"
  | "gemini:gemini-3.5-flash-lite"
  | "gemini:gemma-4-31b-it"
  | "gemini:gemma-4-26b-a4b-it";

export interface ParsedModelSpec {
  spec: ModelSpec;
  provider: AiProviderKind;
  model: string;
  protocol: ModelProtocol;
}

export interface ProviderCallRequest {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  images?: AiInlineImage[];
  temperature?: number;
  maxOutputTokens?: number;
  sessionId?: string;
  timeoutMs?: number;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  /** Actual upstream cost when the provider reports it, otherwise 0. */
  costUsd: number;
  /** True when token counts were approximated locally from text length. */
  estimated: boolean;
}

export type ProviderCallResult =
  | {
      ok: true;
      text: string;
      model: string;
      provider: AiProviderKind;
      usage: TokenUsage;
    }
  | {
      ok: false;
      status: number;
      retryable: boolean;
      retryAfterMs?: number;
      errorCode: string;
      message: string;
      usage?: TokenUsage;
    };

export type InvariantCheck<T> = (value: T) => string[];

export type RemediationPromptBuilder = (
  errors: string[],
  previousRawOutput?: string
) => string;

export interface HarnessRunOptions<T> {
  task: AiTaskName;
  promptVersion: string;
  lectureId?: string;
  slideNumber?: number;
  systemPrompt: string;
  userPrompt: string;
  images?: AiInlineImage[];
  schema: ZodType<T, ZodTypeDef, unknown>;
  invariants?: InvariantCheck<T>[];
  buildRemediationPrompt?: RemediationPromptBuilder;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  /**
   * When true and Attempt 2 succeeds Zod validation but still reports soft
   * domain invariant violations, return the parsed value + violation list so
   * deterministic post-retry sanitization (Phase B) can repair/isolate faults
   * rather than aborting the entire response.
   */
  allowBestEffortAfterRetry?: boolean;
}

export interface HarnessResult<T> {
  data: T;
  model: string;
  provider: AiProviderKind;
  retries: number;
  latencyMs: number;
  invariantViolations: string[];
  usage: TokenUsage;
}

export interface AiTelemetryEntry {
  lectureId?: string | null;
  task: string;
  promptVersion: string;
  model: string;
  provider: string;
  slideNumber?: number | null;
  cacheHit: boolean;
  retries: number;
  latencyMs: number;
  success: boolean;
  errorCode?: string | null;
  usage?: TokenUsage;
}
