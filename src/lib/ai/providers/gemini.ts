import { ipv4HttpsRequest } from "@/lib/http/ipv4-https";
import { parseGoogleSseOrJson } from "@/lib/ai/providers/sse-parse";
import { estimateTokenUsage } from "@/lib/ai/usage";
import type {
  ProviderCallRequest,
  ProviderCallResult,
} from "@/lib/ai/types";

const GEMINI_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY ?? "").trim();
}

export function parseGeminiRetryDelayMs(bodyText: string): number | undefined {
  const retryMatch = bodyText.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (!retryMatch) return undefined;
  const seconds = Number.parseFloat(retryMatch[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return Math.min(20_000, Math.ceil(seconds * 1000));
}

export function extractGeminiErrorMessage(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: unknown; status?: unknown };
    };
    const status =
      typeof parsed.error?.status === "string" ? parsed.error.status : "";
    const message =
      typeof parsed.error?.message === "string"
        ? parsed.error.message.replace(/\s+/g, " ").trim()
        : "";
    const detail = [status, message].filter(Boolean).join(": ");
    return detail.slice(0, 400) || "Gemini returned no error details.";
  } catch {
    return "Gemini returned a non-JSON error response.";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractNetworkErrorCode(err: unknown): string {
  if (err && typeof err === "object") {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string" && code.length > 0) {
      return code;
    }
  }
  return "NETWORK_ERROR";
}

export async function callGemini(
  request: ProviderCallRequest
): Promise<ProviderCallResult> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      retryable: false,
      errorCode: "GEMINI_NOT_CONFIGURED",
      message: "GEMINI_API_KEY is not configured.",
    };
  }

  const isGemini3 = request.model.toLowerCase().startsWith("gemini-3");
  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(
    request.model
  )}:streamGenerateContent?alt=sse`;
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: request.userPrompt }];

  for (const image of request.images ?? []) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.dataBase64,
      },
    });
  }

  const payload = {
    ...(request.systemPrompt
      ? { systemInstruction: { parts: [{ text: request.systemPrompt }] } }
      : {}),
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: request.temperature ?? 0.25,
      responseMimeType: "application/json",
      ...(isGemini3 ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
      ...(request.maxOutputTokens
        ? { maxOutputTokens: request.maxOutputTokens }
        : {}),
    },
  };

  const totalTimeoutMs = request.timeoutMs ?? 60_000;
  const requestDeadline = Date.now() + totalTimeoutMs;
  const maxAttempts = 3;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remainingTimeoutMs = requestDeadline - Date.now();
    if (remainingTimeoutMs <= 0) {
      return {
        ok: false,
        status: 504,
        retryable: true,
        errorCode: "GEMINI_TOTAL_TIMEOUT",
        message: "Gemini request exceeded its total time limit.",
      };
    }

    const attemptStart = Date.now();
    try {
      const response = await ipv4HttpsRequest({
        url,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(payload),
        timeoutMs: Math.min(90_000, remainingTimeoutMs),
        totalTimeoutMs: remainingTimeoutMs,
        retries: 0,
      });

      if (!response.ok) {
        const retryAfterMs = parseGeminiRetryDelayMs(response.text);
        const isTransient =
          response.status === 429 ||
          response.status === 503 ||
          response.status >= 500;
        const retry503 = response.status === 503 && attempt < maxAttempts - 1;
        const retryWithProviderDelay =
          isTransient &&
          attempt === 0 &&
          typeof retryAfterMs === "number" &&
          retryAfterMs <= 5_000;

        if (retry503 || retryWithProviderDelay) {
          const backoffMs =
            retryAfterMs ?? Math.min(1_000 * 2 ** attempt, 3_000);
          if (Date.now() + backoffMs < requestDeadline) {
            console.warn(
              `[Gemini] HTTP ${response.status} for ${request.model}; retry ${attempt + 1}/${maxAttempts} in ${backoffMs}ms. ${extractGeminiErrorMessage(response.text)}`
            );
            await sleep(backoffMs);
            continue;
          }
        }

        return {
          ok: false,
          status: response.status,
          retryable: isTransient || response.status === 408,
          retryAfterMs,
          errorCode: `GEMINI_HTTP_${response.status}`,
          message: `Gemini API returned HTTP ${response.status}: ${extractGeminiErrorMessage(response.text)}`,
        };
      }

      const parsedReply = parseGoogleSseOrJson(response.text);
      if (parsedReply === null) {
        return {
          ok: false,
          status: 502,
          retryable: true,
          errorCode: "GEMINI_INVALID_ENVELOPE",
          message: "Gemini API returned a non-JSON response envelope.",
        };
      }

      const text = parsedReply.text.trim();
      const usage =
        parsedReply.usage ??
        estimateTokenUsage({
          systemPrompt: request.systemPrompt,
          userPrompt: request.userPrompt,
          images: request.images,
          outputText: text,
        });

      if (!text) {
        return {
          ok: false,
          status: 502,
          retryable: true,
          errorCode: "GEMINI_EMPTY_RESPONSE",
          message: "Gemini API returned empty content.",
          usage,
        };
      }

      return {
        ok: true,
        text,
        model: request.model,
        provider: "gemini",
        usage,
      };
    } catch (err) {
      const code = extractNetworkErrorCode(err);
      if (attempt === 0 && Date.now() - attemptStart < 12_000) {
        await sleep(800);
        continue;
      }

      return {
        ok: false,
        status: 504,
        retryable: true,
        errorCode: `GEMINI_${code}`,
        message:
          err instanceof Error ? err.message : "Gemini request failed.",
      };
    }
  }

  return {
    ok: false,
    status: 502,
    retryable: true,
    errorCode: "GEMINI_EXHAUSTED",
    message: "Gemini request failed after retries.",
  };
}
