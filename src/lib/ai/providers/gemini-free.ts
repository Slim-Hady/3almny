import { ipv4HttpsRequest } from "@/lib/http/ipv4-https";
import type {
  ProviderCallRequest,
  ProviderCallResult,
} from "@/lib/ai/types";

const GEMINI_FREE_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY ?? "").trim();
}

function parseRetryDelayMs(bodyText: string): number | undefined {
  const retryMatch = bodyText.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (!retryMatch) return undefined;
  const seconds = Number.parseFloat(retryMatch[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return Math.min(20_000, Math.ceil(seconds * 1000));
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

/**
 * Google AI Studio Gemini Free v1beta adapter (`gemini-2.5-flash` / `gemini-2.5-flash-lite`).
 * Uses IPv4-forced HTTPS, `thinkingBudget: 0`, `responseMimeType: "application/json"`,
 * and `retryDelay`-aware backoff on HTTP 429/503.
 */
export async function callGeminiFree(
  request: ProviderCallRequest
): Promise<ProviderCallResult> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      retryable: true,
      errorCode: "GEMINI_NOT_CONFIGURED",
      message: "GEMINI_API_KEY is not configured.",
    };
  }

  const url = `${GEMINI_FREE_BASE_URL}/${encodeURIComponent(
    request.model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    systemInstruction: {
      parts: [{ text: request.systemPrompt }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: request.userPrompt }],
      },
    ],
    generationConfig: {
      temperature: request.temperature ?? 0.25,
      responseMimeType: "application/json",
      ...(request.model.includes("2.5")
        ? { thinkingConfig: { thinkingBudget: 0 } }
        : {}),
      ...(request.maxOutputTokens
        ? { maxOutputTokens: request.maxOutputTokens }
        : {}),
    },
  };

  // Allow 1 bounded in-adapter backoff retry if Gemini reports 429/503 with a short retryDelay.
  for (let attempt = 0; attempt <= 1; attempt++) {
    try {
      const response = await ipv4HttpsRequest({
        url,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        timeoutMs: request.timeoutMs ?? 60_000,
        retries: 0,
      });

      if (!response.ok) {
        const retryAfterMs = parseRetryDelayMs(response.text);
        const isTransient =
          response.status === 429 ||
          response.status === 503 ||
          response.status >= 500;

        if (
          isTransient &&
          attempt === 0 &&
          typeof retryAfterMs === "number" &&
          retryAfterMs <= 5_000
        ) {
          await sleep(retryAfterMs);
          continue;
        }

        return {
          ok: false,
          status: response.status,
          retryable: isTransient || response.status === 408,
          retryAfterMs,
          errorCode: `GEMINI_HTTP_${response.status}`,
          message: `Gemini API returned HTTP ${response.status}.`,
        };
      }

      let parsed: {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      try {
        parsed = response.json();
      } catch {
        return {
          ok: false,
          status: 502,
          retryable: true,
          errorCode: "GEMINI_INVALID_ENVELOPE",
          message: "Gemini API returned non-JSON envelope.",
        };
      }

      const text =
        parsed.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("")
          .trim() ?? "";

      if (!text) {
        return {
          ok: false,
          status: 502,
          retryable: true,
          errorCode: "GEMINI_EMPTY_RESPONSE",
          message: "Gemini API returned empty text.",
        };
      }

      return {
        ok: true,
        text,
        model: request.model,
        provider: "gemini",
      };
    } catch (err) {
      const code = extractNetworkErrorCode(err);
      if (attempt === 0) {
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
