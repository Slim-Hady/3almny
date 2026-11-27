import { ipv4HttpsRequest } from "@/lib/http/ipv4-https";
import {
  parseGoogleSseOrJson,
  parseOpenAiSseOrJson,
} from "@/lib/ai/providers/sse-parse";
import { estimateTokenUsage } from "@/lib/ai/usage";
import type {
  ProviderCallRequest,
  ProviderCallResult,
} from "@/lib/ai/types";

const OPENCODE_GOOGLE_BASE_URL =
  "https://opencode.ai/inference/go/google/v1beta/models";
const OPENCODE_OPENAI_CHAT_URL =
  "https://opencode.ai/inference/go/openai/v1/chat/completions";
const USER_AGENT = "3almny/1.0";

function getOpenCodeApiKey(): string {
  return (process.env.OPENCODE_API_KEY ?? "").trim();
}

export function stripThinkBlocks(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500 || status === 0;
}

function parseRetryAfterMs(bodyText: string): number | undefined {
  const retryMatch = bodyText.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (retryMatch) {
    const seconds = Number.parseFloat(retryMatch[1]);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(20_000, Math.ceil(seconds * 1000));
    }
  }
  return undefined;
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
 * Canonical OpenCode Go Google v1beta SSE adapter (e.g., `go:gemini-4-argon`).
 * Uses `:streamGenerateContent?alt=sse` + `responseMimeType: "application/json"`
 * so multi-kilobyte blueprints stream cleanly without non-streaming proxy timeouts.
 */
export async function callOpenCodeGoogle(
  request: ProviderCallRequest
): Promise<ProviderCallResult> {
  const apiKey = getOpenCodeApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      retryable: true,
      errorCode: "OPENCODE_NOT_CONFIGURED",
      message: "OPENCODE_API_KEY is not configured.",
    };
  }

  const url = `${OPENCODE_GOOGLE_BASE_URL}/${encodeURIComponent(
    request.model
  )}:streamGenerateContent?alt=sse`;

  const userParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: request.userPrompt }];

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
    systemInstruction: {
      parts: [{ text: request.systemPrompt }],
    },
    contents: [
      {
        role: "user",
        parts: userParts,
      },
    ],
    generationConfig: {
      temperature: request.temperature ?? 0.25,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingLevel: "LOW" },
      ...(request.maxOutputTokens
        ? { maxOutputTokens: request.maxOutputTokens }
        : {}),
    },
  };

  const totalTimeoutMs = request.timeoutMs ?? 150_000;
  const idleTimeoutMs = Math.min(45_000, totalTimeoutMs);

  try {
    const response = await ipv4HttpsRequest({
      url,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        Authorization: `Bearer ${apiKey}`,
        "x-opencode-session": request.sessionId ?? "pdf_anonymous",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify(payload),
      timeoutMs: idleTimeoutMs,
      totalTimeoutMs,
      retries: 0,
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        retryable: isRetryableHttpStatus(response.status),
        retryAfterMs: parseRetryAfterMs(response.text),
        errorCode: `OPENCODE_HTTP_${response.status}`,
        message: `OpenCode Google endpoint returned HTTP ${response.status}.`,
      };
    }

    const parsedReply = parseGoogleSseOrJson(response.text);
    if (parsedReply === null) {
      return {
        ok: false,
        status: 502,
        retryable: true,
        errorCode: "OPENCODE_INVALID_ENVELOPE",
        message: "OpenCode Google endpoint returned non-JSON/SSE envelope.",
      };
    }

    const cleaned = stripThinkBlocks(parsedReply.text);
    const usage =
      parsedReply.usage ??
      estimateTokenUsage({
        systemPrompt: request.systemPrompt,
        userPrompt: request.userPrompt,
        images: request.images,
        outputText: cleaned,
      });

    if (!cleaned) {
      return {
        ok: false,
        status: 502,
        retryable: true,
        errorCode: "OPENCODE_EMPTY_RESPONSE",
        message: "OpenCode Google endpoint returned empty text.",
        usage,
      };
    }

    return {
      ok: true,
      text: cleaned,
      model: request.model,
      provider: "opencode",
      usage,
    };
  } catch (err) {
    const code = extractNetworkErrorCode(err);
    return {
      ok: false,
      status: 504,
      retryable: true,
      errorCode: `OPENCODE_${code}`,
      message:
        err instanceof Error
          ? err.message
          : "OpenCode Google request failed.",
    };
  }
}

/**
 * Canonical OpenCode Go OpenAI-compatible SSE adapter (e.g., `go:deepseek-v4.1-flash`).
 * Streams SSE deltas, strips `<think>...</think>` blocks, and rejects empty completions.
 */
export async function callOpenCodeOpenAI(
  request: ProviderCallRequest
): Promise<ProviderCallResult> {
  const apiKey = getOpenCodeApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      retryable: true,
      errorCode: "OPENCODE_NOT_CONFIGURED",
      message: "OPENCODE_API_KEY is not configured.",
    };
  }

  const userContent =
    request.images && request.images.length > 0
      ? [
          { type: "text", text: request.userPrompt },
          ...request.images.map((img) => ({
            type: "image_url",
            image_url: {
              url: `data:${img.mimeType};base64,${img.dataBase64}`,
            },
          })),
        ]
      : request.userPrompt;

  const payload = {
    model: request.model,
    temperature: request.temperature ?? 0.05,
    stream: true,
    stream_options: { include_usage: true },
    response_format: { type: "json_object" },
    ...(request.maxOutputTokens
      ? { max_tokens: request.maxOutputTokens }
      : {}),
    messages: [
      { role: "system", content: request.systemPrompt },
      { role: "user", content: userContent },
    ],
  };

  const totalTimeoutMs = request.timeoutMs ?? 150_000;
  const idleTimeoutMs = Math.min(45_000, totalTimeoutMs);

  try {
    const response = await ipv4HttpsRequest({
      url: OPENCODE_OPENAI_CHAT_URL,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        Authorization: `Bearer ${apiKey}`,
        "x-opencode-session": request.sessionId ?? "pdf_anonymous",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify(payload),
      timeoutMs: idleTimeoutMs,
      totalTimeoutMs,
      retries: 0,
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        retryable: isRetryableHttpStatus(response.status),
        retryAfterMs: parseRetryAfterMs(response.text),
        errorCode: `OPENCODE_HTTP_${response.status}`,
        message: `OpenCode OpenAI endpoint returned HTTP ${response.status}.`,
      };
    }

    const parsedReply = parseOpenAiSseOrJson(response.text);
    if (parsedReply === null) {
      return {
        ok: false,
        status: 502,
        retryable: true,
        errorCode: "OPENCODE_INVALID_ENVELOPE",
        message: "OpenCode OpenAI endpoint returned non-JSON/SSE envelope.",
      };
    }

    const cleaned = stripThinkBlocks(parsedReply.text);
    const usage =
      parsedReply.usage ??
      estimateTokenUsage({
        systemPrompt: request.systemPrompt,
        userPrompt: request.userPrompt,
        images: request.images,
        outputText: cleaned,
      });

    if (!cleaned) {
      return {
        ok: false,
        status: 502,
        retryable: true,
        errorCode: "OPENCODE_EMPTY_RESPONSE",
        message: "OpenCode OpenAI endpoint returned empty or whitespace-only content.",
        usage,
      };
    }

    return {
      ok: true,
      text: cleaned,
      model: request.model,
      provider: "opencode",
      usage,
    };
  } catch (err) {
    const code = extractNetworkErrorCode(err);
    return {
      ok: false,
      status: 504,
      retryable: true,
      errorCode: `OPENCODE_${code}`,
      message:
        err instanceof Error
          ? err.message
          : "OpenCode OpenAI request failed.",
    };
  }
}
