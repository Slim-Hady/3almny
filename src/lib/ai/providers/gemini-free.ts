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

interface GeminiSseEnvelope {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
  }>;
}

function extractGeminiSseOrJsonText(bodyText: string): string | null {
  const trimmed = bodyText.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("data:") || trimmed.includes("\ndata:")) {
    const out: string[] = [];
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload) as GeminiSseEnvelope;
        const parts = parsed.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
          if (part.thought) continue;
          if (typeof part.text === "string") {
            out.push(part.text);
          }
        }
      } catch {
        // Ignore partial non-JSON SSE keepalive lines.
      }
    }
    return out.join("").trim();
  }

  try {
    const parsed = JSON.parse(trimmed) as GeminiSseEnvelope;
    const parts = parsed.candidates?.[0]?.content?.parts ?? [];
    return parts
      .filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("")
      .trim();
  } catch {
    return null;
  }
}

/**
 * Google AI Studio Gemini Free v1beta adapter (`gemini-3.5-flash`, `gemini-3.5-flash-lite`, `gemma-4-*`).
 * Uses IPv4-forced SSE streaming (`:streamGenerateContent?alt=sse`), strips `thought: true` parts,
 * sets `thinkingLevel: "minimal"` for Gemini 3.5, folds system instructions cleanly for Gemma 4,
 * and applies `retryDelay`-aware backoff on HTTP 429/503.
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

  const isGemma = request.model.toLowerCase().startsWith("gemma-");
  const isGemini3 = request.model.toLowerCase().startsWith("gemini-3");

  const url = `${GEMINI_FREE_BASE_URL}/${encodeURIComponent(
    request.model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const primaryText = isGemma
    ? `${request.systemPrompt}\n\n${request.userPrompt}\n\nIMPORTANT: Output ONLY valid JSON with no markdown fences and no commentary.`
    : request.userPrompt;

  const userParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: primaryText }];

  if (request.images && request.images.length > 0) {
    for (const img of request.images) {
      userParts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.dataBase64,
        },
      });
    }
  }

  const payload = {
    ...(isGemma
      ? {}
      : {
          systemInstruction: {
            parts: [{ text: request.systemPrompt }],
          },
        }),
    contents: [
      {
        role: "user",
        parts: userParts,
      },
    ],
    generationConfig: {
      temperature: request.temperature ?? 0.25,
      ...(isGemma ? {} : { responseMimeType: "application/json" }),
      ...(isGemini3 ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
      ...(request.maxOutputTokens
        ? { maxOutputTokens: request.maxOutputTokens }
        : {}),
    },
  };

  const totalTimeoutMs = request.timeoutMs ?? 60_000;
  const idleTimeoutMs = Math.min(30_000, totalTimeoutMs);

  // Allow 1 bounded in-adapter backoff retry if Gemini reports 429/503 with a short retryDelay.
  for (let attempt = 0; attempt <= 1; attempt++) {
    const attemptStart = Date.now();
    try {
      const response = await ipv4HttpsRequest({
        url,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify(payload),
        timeoutMs: idleTimeoutMs,
        totalTimeoutMs,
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

      const text = extractGeminiSseOrJsonText(response.text);
      if (text === null) {
        return {
          ok: false,
          status: 502,
          retryable: true,
          errorCode: "GEMINI_INVALID_ENVELOPE",
          message: "Gemini API returned non-JSON envelope.",
        };
      }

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
