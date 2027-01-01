import { ZodError } from "zod";
import {
  callGemini,
} from "@/lib/ai/providers/gemini";
import {
  callOpenCodeOpenAI,
  stripThinkBlocks,
} from "@/lib/ai/providers/opencode-go";
import { resolveTaskRoute } from "@/lib/ai/routes";
import { recordAiTelemetryNonBlocking } from "@/lib/ai/telemetry";
import { addTokenUsage, emptyTokenUsage } from "@/lib/ai/usage";
import type {
  AiInlineImage,
  AiProviderKind,
  HarnessResult,
  HarnessRunOptions,
  ParsedModelSpec,
  ProviderCallRequest,
  ProviderCallResult,
  TokenUsage,
} from "@/lib/ai/types";
import { AppError } from "@/lib/errors";

function extractJsonObject(rawText: string): unknown {
  const cleaned = stripThinkBlocks(rawText)
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Model response did not contain a valid JSON object.");
  }
}

function formatZodValidationErrors(error: ZodError): string[] {
  return error.issues.slice(0, 14).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "root";
    return `[${path}] ${issue.message}`;
  });
}

function defaultRemediationBuilder(errors: string[]): string {
  const numbered = errors.map((e, i) => `${i + 1}. ${e}`).join("\n");
  return [
    "VALIDATION FAILED — REPAIR REQUIRED (ATTEMPT 2 OF 2):",
    "Fix every violation listed below and return the COMPLETE repaired raw JSON object with no markdown fences:",
    "<validation_errors>",
    numbered,
    "</validation_errors>",
  ].join("\n");
}

async function dispatchToProvider(
  provider: AiProviderKind,
  request: ProviderCallRequest
): Promise<ProviderCallResult> {
  return provider === "gemini"
    ? callGemini(request)
    : callOpenCodeOpenAI(request);
}

async function invokeCandidates(params: {
  candidates: ParsedModelSpec[];
  systemPrompt: string;
  userPrompt: string;
  images?: AiInlineImage[];
  temperature?: number;
  maxOutputTokens?: number;
  sessionId?: string;
  timeoutMs?: number;
}): Promise<
  | {
      ok: true;
      text: string;
      model: string;
      provider: AiProviderKind;
      usage: TokenUsage;
    }
  | {
      ok: false;
      lastErrorCode: string;
      lastMessage: string;
      model: string;
      provider: string;
      usage: TokenUsage;
    }
> {
  let lastErrorCode = "PROVIDER_UNAVAILABLE";
  let lastMessage = "All configured AI providers failed.";
  let lastModel = params.candidates[0]?.model ?? "unknown";
  let lastProvider = params.candidates[0]?.provider ?? "unknown";
  let accumulatedUsage = emptyTokenUsage();

  for (const candidate of params.candidates) {
    lastModel = candidate.model;
    lastProvider = candidate.provider;
    const callStart = Date.now();

    const reply = await dispatchToProvider(candidate.provider, {
      model: candidate.model,
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      images: params.images,
      temperature: params.temperature,
      maxOutputTokens: params.maxOutputTokens,
      sessionId: params.sessionId,
      timeoutMs: params.timeoutMs,
    });

    if (reply.usage) {
      accumulatedUsage = addTokenUsage(accumulatedUsage, reply.usage);
    }

    if (reply.ok) {
      console.info(
        `[AIHarness] OK ${candidate.provider}:${candidate.model} (${Date.now() - callStart}ms, ${reply.text.length} chars, ${accumulatedUsage.inputTokens} in / ${accumulatedUsage.outputTokens} out, $${accumulatedUsage.costUsd.toFixed(6)})`
      );
      return { ...reply, usage: accumulatedUsage };
    }

    console.warn(
      `[AIHarness] FAIL ${candidate.provider}:${candidate.model} (${Date.now() - callStart}ms) ${reply.errorCode}: ${reply.message}`
    );

    lastErrorCode = reply.errorCode;
    lastMessage = reply.message;

    // Single-model policy: the route contains exactly one candidate, so this
    // loop never switches models. It only returns the last failure state.
  }

  return {
    ok: false,
    lastErrorCode,
    lastMessage,
    model: lastModel,
    provider: lastProvider,
    usage: accumulatedUsage,
  };
}

/**
 * Central AI Harness (`src/lib/ai/harness.ts`).
 * Enforces the selected provider boundary, strict Zod parsing,
 * domain invariant checks, 1x self-healing remediation retry, and non-blocking
 * `AiTelemetry` recording.
 */
export const AIHarness = {
  async run<T>(options: HarnessRunOptions<T>): Promise<HarnessResult<T>> {
    const startedAt = Date.now();
    const route = resolveTaskRoute(options.task);
    const sessionId = options.lectureId
      ? `pdf_${options.lectureId}`
      : "3almny_session";

    let currentUserPrompt = options.userPrompt;
    let retries = 0;
    let lastModel = route.primary.model;
    let lastProvider: string = route.primary.provider;
    let lastErrorCode = "AI_UPSTREAM_ERROR";

    let attemptCandidates = [...route.candidates];
    let accumulatedUsage = emptyTokenUsage();

    for (let attempt = 0; attempt <= 1; attempt++) {
      const reply = await invokeCandidates({
        candidates: attemptCandidates,
        systemPrompt: options.systemPrompt,
        userPrompt: currentUserPrompt,
        images: options.images,
        temperature: options.temperature,
        maxOutputTokens: options.maxOutputTokens,
        sessionId,
        timeoutMs: options.timeoutMs,
      });

      accumulatedUsage = addTokenUsage(accumulatedUsage, reply.usage);

      if (!reply.ok) {
        lastModel = reply.model;
        lastProvider = reply.provider;
        lastErrorCode = reply.lastErrorCode;

        recordAiTelemetryNonBlocking({
          lectureId: options.lectureId,
          task: options.task,
          promptVersion: options.promptVersion,
          model: lastModel,
          provider: lastProvider,
          slideNumber: options.slideNumber,
          cacheHit: false,
          retries,
          latencyMs: Date.now() - startedAt,
          success: false,
          errorCode: lastErrorCode,
          usage: accumulatedUsage,
        });

        const keyProblem =
          lastErrorCode === "GEMINI_NOT_CONFIGURED" ||
          lastErrorCode === "GEMINI_HTTP_401" ||
          lastErrorCode === "GEMINI_HTTP_403" ||
          lastErrorCode === "OPENCODE_NOT_CONFIGURED" ||
          lastErrorCode === "OPENCODE_HTTP_401" ||
          lastErrorCode === "OPENCODE_HTTP_403";

        throw new AppError({
          code: "AI_UPSTREAM_ERROR",
          status: 502,
          message: keyProblem
            ? "The selected AI provider rejected or is missing its API key. Check GEMINI_API_KEY or OPENCODE_API_KEY in .env, then restart the server."
            : "Our AI service is temporarily unavailable. Please try again in a moment.",
        });
      }

      lastModel = reply.model;
      lastProvider = reply.provider;

      let parsedData: T;
      try {
        const jsonObj = extractJsonObject(reply.text);
        parsedData = options.schema.parse(jsonObj);
      } catch (validationErr) {
        const errors =
          validationErr instanceof ZodError
            ? formatZodValidationErrors(validationErr)
            : [
                validationErr instanceof Error
                  ? validationErr.message
                  : "Invalid JSON structure returned by model.",
              ];

        lastErrorCode =
          validationErr instanceof ZodError
            ? "ZOD_VALIDATION_FAILED"
            : "JSON_PARSE_FAILED";

        console.warn(
          `[AIHarness] ${lastErrorCode} on ${reply.provider}:${reply.model} (attempt ${attempt + 1}): ${errors.slice(0, 3).join(" | ")}`
        );

        if (attempt === 0) {
          retries = 1;
          const remediation = options.buildRemediationPrompt
            ? options.buildRemediationPrompt(errors, reply.text)
            : defaultRemediationBuilder(errors);
          currentUserPrompt = `${options.userPrompt}\n\n${remediation}`;
          // If another candidate exists, try it first on remediation retry
          const failedIdx = attemptCandidates.findIndex(
            (c) => c.model === reply.model && c.provider === reply.provider
          );
          if (failedIdx !== -1 && attemptCandidates.length > 1) {
            const [failed] = attemptCandidates.splice(failedIdx, 1);
            attemptCandidates.push(failed);
          }
          continue;
        }

        recordAiTelemetryNonBlocking({
          lectureId: options.lectureId,
          task: options.task,
          promptVersion: options.promptVersion,
          model: lastModel,
          provider: lastProvider,
          slideNumber: options.slideNumber,
          cacheHit: false,
          retries,
          latencyMs: Date.now() - startedAt,
          success: false,
          errorCode: lastErrorCode,
          usage: accumulatedUsage,
        });

        throw new AppError({
          code: "AI_UPSTREAM_ERROR",
          status: 502,
          message:
            "We couldn't generate a valid lesson structure this time. Please retry.",
        });
      }

      // Run domain invariants (Phase A)
      const violations: string[] = [];
      if (options.invariants && options.invariants.length > 0) {
        for (const check of options.invariants) {
          const found = check(parsedData);
          if (found.length > 0) {
            violations.push(...found);
          }
        }
      }

      if (violations.length === 0) {
        const latencyMs = Date.now() - startedAt;
        recordAiTelemetryNonBlocking({
          lectureId: options.lectureId,
          task: options.task,
          promptVersion: options.promptVersion,
          model: reply.model,
          provider: reply.provider,
          slideNumber: options.slideNumber,
          cacheHit: false,
          retries,
          latencyMs,
          success: true,
          usage: accumulatedUsage,
        });

        return {
          data: parsedData,
          model: reply.model,
          provider: reply.provider,
          retries,
          latencyMs,
          invariantViolations: [],
          usage: accumulatedUsage,
        };
      }

      if (attempt === 0) {
        retries = 1;
        const remediation = options.buildRemediationPrompt
          ? options.buildRemediationPrompt(violations, reply.text)
          : defaultRemediationBuilder(violations);
        currentUserPrompt = `${options.userPrompt}\n\n${remediation}`;
        continue;
      }

      // Attempt 2 finished Zod parse, still has domain violations.
      if (options.allowBestEffortAfterRetry) {
        const latencyMs = Date.now() - startedAt;
        recordAiTelemetryNonBlocking({
          lectureId: options.lectureId,
          task: options.task,
          promptVersion: options.promptVersion,
          model: reply.model,
          provider: reply.provider,
          slideNumber: options.slideNumber,
          cacheHit: false,
          retries,
          latencyMs,
          success: true,
          errorCode: "SANITIZED_AFTER_RETRY",
          usage: accumulatedUsage,
        });

        return {
          data: parsedData,
          model: reply.model,
          provider: reply.provider,
          retries,
          latencyMs,
          invariantViolations: violations,
          usage: accumulatedUsage,
        };
      }

      recordAiTelemetryNonBlocking({
        lectureId: options.lectureId,
        task: options.task,
        promptVersion: options.promptVersion,
        model: reply.model,
        provider: reply.provider,
        slideNumber: options.slideNumber,
        cacheHit: false,
        retries,
        latencyMs: Date.now() - startedAt,
        success: false,
        errorCode: "INVARIANT_VALIDATION_FAILED",
        usage: accumulatedUsage,
      });

      throw new AppError({
        code: "AI_UPSTREAM_ERROR",
        status: 502,
        message:
          "Generated content failed quality verification. Please try again.",
      });
    }

    throw new AppError({
      code: "AI_UPSTREAM_ERROR",
      status: 502,
      message: "Our AI service could not complete this request. Please try again.",
    });
  },
};
