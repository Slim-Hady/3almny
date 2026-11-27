import { z } from "zod";
import { prisma } from "@/lib/db";
import { ipv4HttpsRequest } from "@/lib/http/ipv4-https";
import {
  parseGoogleSseOrJson,
  parseOpenAiSseOrJson,
} from "@/lib/ai/providers/sse-parse";
import {
  addTokenUsage,
  emptyTokenUsage,
  estimateTokenUsage,
  splitTokenUsage,
} from "@/lib/ai/usage";
import type { TokenUsage } from "@/lib/ai/types";

export const OCR_PROMPT_VERSION = "ocr_slide_v4" as const;

const ocrSlideOutputSchema = z.object({
  raw_text: z.string().default(""),
  equations_latex: z.array(z.string()).default([]),
  tables_markdown: z.array(z.string()).default([]),
  has_diagram: z.boolean().default(false),
  diagram_description: z.string().default(""),
  slide_category: z
    .enum(["study_content", "logistics"])
    .default("study_content"),
  is_blank: z.boolean().default(false),
});

const batchOcrSlideItemSchema = ocrSlideOutputSchema.extend({
  slide_number: z.number().int().positive(),
});

const batchOcrOutputSchema = z.object({
  slides: z.array(batchOcrSlideItemSchema).default([]),
});

export type OcrSlideOutput = z.infer<typeof ocrSlideOutputSchema>;

export interface OcrSlideResult {
  ok: boolean;
  data?: OcrSlideOutput;
  model?: string;
  provider?: string;
  reason?: string;
}

export interface BatchOcrSlideInput {
  slideNumber: number;
  localRawText: string;
  slidePngBuffer: Buffer;
}

export interface BatchOcrSlideResult {
  ok: boolean;
  results: Map<number, OcrSlideOutput>;
  model?: string;
  provider?: string;
  reason?: string;
}

const OCR_KNOWLEDGE_GUIDELINES = [
  "You are an expert university tutor and academic lecture slide visual-knowledge extractor for 3almny.",
  "Inspect the ACTUAL slide PNG image(s) carefully alongside the local PDF text hint.",
  "",
  "CRITICAL EXTRACTION RULES:",
  "1. SEPARATE BODY TEXT FROM VECTOR DIAGRAM LABELS:",
  "   - Many slides (especially IoT, engineering, CS, networking, biology, physics) contain vector drawings, architecture block diagrams, protocol stacks, circuits, timelines, or flowcharts where text labels sit inside shapes/arrows — causing local PDF extraction to dump those labels as jumbled plain words.",
  "   - raw_text: Extract ONLY the slide title, headings, normal bullet points, and narrative prose cleanly. Do NOT copy jumbled scattered diagram-box labels into raw_text as broken sentences.",
  "2. has_diagram & diagram_description (NEVER MISS A DRAWING OR VECTOR DIAGRAM):",
  "   - Set has_diagram: true whenever the slide contains ANY drawing, architecture diagram, block diagram, layered stack, network/IoT topology, flowchart, state graph, circuit, waveform, chart, plot, timeline, mind-map, comparison graphic, or illustrated example (ignore only tiny repeated university corner logos).",
  "   - Whenever has_diagram is true, NEVER leave diagram_description empty and NEVER write a vague 1-line summary. Write a structured, crystal-clear visual breakdown:",
  "     * Diagram Type & Purpose: What system, concept, or real-world scenario the drawing illustrates.",
  "     * Components & Exact Labels: List every box, layer, sensor/device, node, axis, or region and every word/number written inside it.",
  "     * Connections & Flow: Trace every arrow, wire, wireless wave, signal, or hierarchy direction (who talks to whom, in what order, with what label).",
  "     * Plain-English Walkthrough: 2-3 simple sentences explaining what this picture is really showing a first-time learner + 'Key takeaway: ...'.",
  "   - Wrap inline math symbols inside diagram_description in single-dollar LaTeX ($S_t$, $\\gamma$, $f_c$) so they render cleanly.",
  "   - Leave has_diagram: false and diagram_description: \"\" ONLY if the slide has purely plain text/bullets/equations with zero visual figure or graphic.",
  "3. equations_latex: Extract EVERY mathematical equation, formula, or formal definition shown anywhere on the slide (including inside figures) as valid KaTeX-compatible LaTeX WITHOUT surrounding $ or $$ delimiters.",
  "4. tables_markdown: Extract any data table, comparison matrix, or protocol table into clean GitHub-Flavored Markdown tables.",
  '5. slide_category (STUDY vs INTRO vs ADMIN — DO NOT FALSELY MARK STUDY AS LOGISTICS!):',
  '   - DEFAULT to "study_content" whenever a slide teaches ANY concept, terminology, motivation, history, definition, architecture, protocol, example, or diagram.',
  '   - Introductory / Motivation / Learning Objectives / Topic Overview / Architecture Roadmap slides (e.g., "What is IoT?", "Lecture Overview: Sensors -> Edge -> Cloud", "Why Smart Devices Need Low-Power Protocols") are ALWAYS "study_content" — NEVER "logistics"!',
  '   - A technical slide that merely has a "References: RFC..." or textbook citation footer at the bottom is ALWAYS "study_content" — NEVER "logistics"!',
  '   - Classify as "logistics" STRICTLY for pure administrative slides with ZERO study concepts: pure cover/title page (only course name, professor, date/email), grading breakdown/weights, office hours, syllabus schedule, attendance/late/plagiarism rules, homework submission rules, pure bibliography/references-only slide at the end, or a pure "Thank You / Any Questions?" closing slide.',
].join("\n");

const SINGLE_OCR_SYSTEM_INSTRUCTIONS = [
  OCR_KNOWLEDGE_GUIDELINES,
  "",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):",
  "{",
  '  "raw_text": "Clean slide heading and narrative/bullet text (excluding scattered diagram-only labels)",',
  '  "equations_latex": ["Valid KaTeX LaTeX string without $ delimiters"],',
  '  "tables_markdown": ["Markdown table for each table on the slide"],',
  '  "has_diagram": true,',
  '  "diagram_description": "Structured visual breakdown of every diagram, vector drawing, chart, or figure on the slide (empty string only if has_diagram is false)",',
  '  "slide_category": "study_content" | "logistics",',
  '  "is_blank": false',
  "}",
].join("\n");

const BATCH_OCR_SYSTEM_INSTRUCTIONS = [
  OCR_KNOWLEDGE_GUIDELINES,
  "",
  "You will receive MULTIPLE labeled slide images in order (e.g. SLIDE 16, SLIDE 17, SLIDE 18, SLIDE 19).",
  "Extract EVERY slide thoroughly and independently — do NOT skip or abbreviate later slides in the batch.",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):",
  "{",
  '  "slides": [',
  "    {",
  '      "slide_number": 16,',
  '      "raw_text": "Clean slide heading and narrative/bullet text for slide 16",',
  '      "equations_latex": ["Valid KaTeX LaTeX string without $ delimiters"],',
  '      "tables_markdown": ["Markdown table if present"],',
  '      "has_diagram": true,',
  '      "diagram_description": "Structured visual breakdown of every diagram/drawing on slide 16 (empty string only if has_diagram is false)",',
  '      "slide_category": "study_content" | "logistics",',
  '      "is_blank": false',
  "    }",
  "  ]",
  "}",
].join("\n");

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(withoutFences);
  } catch {
    const start = withoutFences.indexOf("{");
    const end = withoutFences.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(withoutFences.slice(start, end + 1));
    }
    throw new Error("Model response did not contain a valid JSON object.");
  }
}

function getGeminiCandidateModels(): string[] {
  const configured = (process.env.GEMINI_OCR_MODEL ?? "").trim();
  const candidates = [
    ...(configured ? [configured] : []),
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemma-4-31b-it",
  ];
  return Array.from(new Set(candidates));
}

type GeminiPart =
  | { text: string }
  | { inline_data: { mime_type: "image/png"; data: string } };

async function callGeminiVisionParts(params: {
  apiKey: string;
  model: string;
  parts: GeminiPart[];
  timeoutMs?: number;
}): Promise<
  | { ok: true; text: string; usage: TokenUsage }
  | { ok: false; status: number; retryAfterMs?: number; error: string }
> {
  const isGemma = params.model.toLowerCase().startsWith("gemma-");
  const isGemini3 = params.model.toLowerCase().startsWith("gemini-3");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(params.apiKey)}`;

  const payload = {
    contents: [
      {
        role: "user",
        parts: params.parts,
      },
    ],
    generationConfig: {
      temperature: 0.15,
      ...(isGemma ? {} : { responseMimeType: "application/json" }),
      ...(isGemini3 ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
    },
  };

  const totalTimeoutMs = params.timeoutMs ?? 60_000;
  const response = await ipv4HttpsRequest({
    url,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(payload),
    timeoutMs: Math.min(35_000, totalTimeoutMs),
    totalTimeoutMs,
    retries: 1,
  });

  if (!response.ok) {
    const retryMatch = response.text.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
    const retrySeconds = retryMatch ? Number.parseFloat(retryMatch[1]) : Number.NaN;
    const retryAfterMs =
      Number.isFinite(retrySeconds) && retrySeconds > 0
        ? Math.min(25_000, Math.ceil(retrySeconds * 1000))
        : undefined;

    return {
      ok: false,
      status: response.status,
      retryAfterMs,
      error: `Gemini HTTP ${response.status}`,
    };
  }

  const parsedReply = parseGoogleSseOrJson(response.text);
  const text = parsedReply?.text.trim() ?? "";

  if (!text) {
    return { ok: false, status: 502, error: "Gemini returned empty text." };
  }

  const promptText = params.parts
    .filter((part): part is { text: string } => "text" in part)
    .map((part) => part.text)
    .join("\n");
  const imageCount = params.parts.filter((part) => "inline_data" in part).length;

  return {
    ok: true,
    text,
    usage:
      parsedReply?.usage ??
      estimateTokenUsage({
        userPrompt: promptText,
        imageCount,
        outputText: text,
      }),
  };
}

// In-memory cooldown when Gemini Free daily/minute quota is exhausted
let geminiQuotaCooldownUntil = 0;
const GEMINI_QUOTA_COOLDOWN_MS = 5 * 60_000;

function isDevFreeModelsForOcr(): boolean {
  const raw = (process.env.DEV_FREE_MODELS ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
}

async function callOpenCodeOpenAiVision(params: {
  apiKey: string;
  model: string;
  prompt: string;
  images: Array<{ label: string; base64: string }>;
  timeoutMs?: number;
}): Promise<
  | { ok: true; text: string; model: string; usage: TokenUsage }
  | { ok: false; error: string }
> {
  const url = "https://opencode.ai/inference/go/openai/v1/chat/completions";
  const contentParts: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [{ type: "text", text: params.prompt }];

  for (const img of params.images) {
    contentParts.push({ type: "text", text: img.label });
    contentParts.push({
      type: "image_url",
      image_url: { url: `data:image/png;base64,${img.base64}` },
    });
  }

  const payload = {
    model: params.model,
    temperature: 0.15,
    stream: true,
    stream_options: { include_usage: true },
    response_format: { type: "json_object" },
    messages: [{ role: "user", content: contentParts }],
  };

  const totalTimeoutMs = params.timeoutMs ?? 100_000;
  const response = await ipv4HttpsRequest({
    url,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${params.apiKey}`,
      "x-opencode-session": "3almny_ocr_vision",
      "User-Agent": "3almny/1.0",
    },
    body: JSON.stringify(payload),
    timeoutMs: Math.min(60_000, totalTimeoutMs),
    totalTimeoutMs,
    retries: 0,
  });

  if (!response.ok) {
    return { ok: false, error: `OpenCode OpenAI HTTP ${response.status}` };
  }

  const parsedReply = parseOpenAiSseOrJson(response.text);
  const text = (parsedReply?.text ?? "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();

  if (!text) {
    return { ok: false, error: "OpenCode OpenAI returned empty content." };
  }

  return {
    ok: true,
    text,
    model: params.model,
    usage:
      parsedReply?.usage ??
      estimateTokenUsage({
        userPrompt: [params.prompt, ...params.images.map((img) => img.label)].join(
          "\n"
        ),
        imageCount: params.images.length,
        outputText: text,
      }),
  };
}

async function callOpenCodeGoogleVision(params: {
  apiKey: string;
  geminiParts: GeminiPart[];
  timeoutMs?: number;
}): Promise<
  | { ok: true; text: string; model: string; usage: TokenUsage }
  | { ok: false; error: string }
> {
  const model = (
    process.env.OPENCODE_OCR_MODEL ?? "gemini-4-argon"
  ).trim();
  const url = `https://opencode.ai/inference/go/google/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse`;

  const payload = {
    contents: [
      {
        role: "user",
        parts: params.geminiParts,
      },
    ],
    generationConfig: {
      temperature: 0.15,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingLevel: "LOW" },
    },
  };

  const totalTimeoutMs = params.timeoutMs ?? 90_000;
  const response = await ipv4HttpsRequest({
    url,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      Authorization: `Bearer ${params.apiKey}`,
      "x-opencode-session": "3almny_ocr_vision",
      "User-Agent": "3almny/1.0",
    },
    body: JSON.stringify(payload),
    timeoutMs: Math.min(60_000, totalTimeoutMs),
    totalTimeoutMs,
    retries: 0,
  });

  if (!response.ok) {
    return { ok: false, error: `OpenCode HTTP ${response.status}` };
  }

  const parsedReply = parseGoogleSseOrJson(response.text);
  const text = parsedReply?.text.trim() ?? "";

  if (!text) {
    return { ok: false, error: "OpenCode returned empty content." };
  }

  const promptText = params.geminiParts
    .filter((part): part is { text: string } => "text" in part)
    .map((part) => part.text)
    .join("\n");
  const imageCount = params.geminiParts.filter(
    (part) => "inline_data" in part
  ).length;

  return {
    ok: true,
    text,
    model,
    usage:
      parsedReply?.usage ??
      estimateTokenUsage({
        userPrompt: promptText,
        imageCount,
        outputText: text,
      }),
  };
}

async function tryOpenCodeVisionPrimary(params: {
  openCodeKey: string;
  geminiParts: GeminiPart[];
  openCodePrompt: string;
  openCodeImages: Array<{ label: string; base64: string }>;
  timeoutMs?: number;
}): Promise<{
  text: string;
  model: string;
  provider: string;
  usage: TokenUsage;
} | null> {
  const primaryModel = (
    process.env.OPENCODE_PRIMARY_MODEL ?? "gpt-6-luna"
  )
    .trim()
    .replace(/^go:/, "");

  // 1. Primary OpenCode Go Vision: gpt-6-luna (OpenAI multimodal SSE)
  try {
    const lunaResult = await callOpenCodeOpenAiVision({
      apiKey: params.openCodeKey,
      model: primaryModel || "gpt-6-luna",
      prompt: params.openCodePrompt,
      images: params.openCodeImages,
      timeoutMs: params.timeoutMs,
    });
    if (lunaResult.ok) {
      return {
        text: lunaResult.text,
        model: lunaResult.model,
        provider: "opencode",
        usage: lunaResult.usage,
      };
    }
  } catch {
    // Fail over to OpenCode Google Vision (gemini-4-argon)
  }

  // 2. Secondary OpenCode Go Vision: gemini-4-argon (Google v1beta SSE)
  try {
    const argonResult = await callOpenCodeGoogleVision({
      apiKey: params.openCodeKey,
      geminiParts: params.geminiParts,
      timeoutMs: params.timeoutMs,
    });
    if (argonResult.ok) {
      return {
        text: argonResult.text,
        model: argonResult.model,
        provider: "opencode",
        usage: argonResult.usage,
      };
    }
  } catch {
    // Fall through cleanly to last-resort fallback
  }

  return null;
}

async function tryGeminiFreeVision(params: {
  geminiKey: string;
  hasOpenCode: boolean;
  geminiParts: GeminiPart[];
  timeoutMs?: number;
}): Promise<{
  text: string;
  model: string;
  provider: string;
  usage: TokenUsage;
} | null> {
  const candidateModels = getGeminiCandidateModels();
  const skipGeminiForCooldown =
    params.hasOpenCode && Date.now() < geminiQuotaCooldownUntil;

  if (!params.geminiKey || candidateModels.length === 0 || skipGeminiForCooldown) {
    return null;
  }

  const maxRounds = params.hasOpenCode ? 1 : 3;
  let allModelsRateLimited = false;

  for (let round = 0; round < maxRounds; round++) {
    let sawRateLimitOrBusy = false;
    let rateLimitedCount = 0;
    let suggestedDelayMs = 4_500 * (round + 1);

    for (const candidateModel of candidateModels) {
      try {
        const result = await callGeminiVisionParts({
          apiKey: params.geminiKey,
          model: candidateModel,
          parts: params.geminiParts,
          timeoutMs: params.timeoutMs,
        });

        if (result.ok) {
          return {
            text: result.text,
            model: candidateModel,
            provider: "gemini",
            usage: result.usage,
          };
        }

        if (result.status === 429 || result.status === 503) {
          sawRateLimitOrBusy = true;
          if (result.status === 429) {
            rateLimitedCount++;
          }
          if (result.retryAfterMs) {
            suggestedDelayMs = Math.max(suggestedDelayMs, result.retryAfterMs);
          }
          continue;
        }

        if (result.status === 404 || result.status === 400) {
          continue;
        }
      } catch {
        sawRateLimitOrBusy = true;
      }
    }

    if (rateLimitedCount === candidateModels.length) {
      allModelsRateLimited = true;
    }

    if (!sawRateLimitOrBusy || round === maxRounds - 1) {
      break;
    }

    await sleep(Math.min(18_000, suggestedDelayMs));
  }

  if (allModelsRateLimited && params.hasOpenCode) {
    geminiQuotaCooldownUntil = Date.now() + GEMINI_QUOTA_COOLDOWN_MS;
  }

  return null;
}

async function invokeVisionWithFailover(params: {
  geminiParts: GeminiPart[];
  openCodePrompt: string;
  openCodeImages: Array<{ label: string; base64: string }>;
  timeoutMs?: number;
}): Promise<{
  text: string;
  model: string;
  provider: string;
  usage: TokenUsage;
} | null> {
  const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const openCodeKey = (process.env.OPENCODE_API_KEY ?? "").trim();
  const devFree = isDevFreeModelsForOcr();

  // Production policy: OpenCode Go (gpt-6-luna -> gemini-4-argon) is ALWAYS primary.
  // Gemini Free is strictly last-resort fallback unless DEV_FREE_MODELS="true".
  if (!devFree && openCodeKey) {
    const goReply = await tryOpenCodeVisionPrimary({
      openCodeKey,
      geminiParts: params.geminiParts,
      openCodePrompt: params.openCodePrompt,
      openCodeImages: params.openCodeImages,
      timeoutMs: params.timeoutMs,
    });
    if (goReply) return goReply;

    if (geminiKey) {
      return tryGeminiFreeVision({
        geminiKey,
        hasOpenCode: true,
        geminiParts: params.geminiParts,
        timeoutMs: params.timeoutMs,
      });
    }
    return null;
  }

  // Dev-free mode (or when OPENCODE_API_KEY is not configured)
  if (geminiKey) {
    const geminiReply = await tryGeminiFreeVision({
      geminiKey,
      hasOpenCode: Boolean(openCodeKey),
      geminiParts: params.geminiParts,
      timeoutMs: params.timeoutMs,
    });
    if (geminiReply) return geminiReply;
  }

  if (openCodeKey) {
    return tryOpenCodeVisionPrimary({
      openCodeKey,
      geminiParts: params.geminiParts,
      openCodePrompt: params.openCodePrompt,
      openCodeImages: params.openCodeImages,
      timeoutMs: params.timeoutMs,
    });
  }

  return null;
}

async function recordOcrTelemetry(entry: {
  lectureId: string;
  slideNumber: number;
  model: string;
  provider: string;
  retries: number;
  latencyMs: number;
  success: boolean;
  errorCode?: string;
  usage?: TokenUsage;
}): Promise<void> {
  const usage = entry.usage ?? emptyTokenUsage();

  try {
    await prisma.aiTelemetry.create({
      data: {
        lectureId: entry.lectureId,
        task: "ocr_slide",
        promptVersion: OCR_PROMPT_VERSION,
        model: entry.model,
        provider: entry.provider,
        slideNumber: entry.slideNumber,
        cacheHit: false,
        retries: entry.retries,
        latencyMs: entry.latencyMs,
        success: entry.success,
        errorCode: entry.errorCode ?? null,
        inputTokens: Math.max(0, Math.round(usage.inputTokens)),
        outputTokens: Math.max(0, Math.round(usage.outputTokens)),
        cachedInputTokens: Math.max(0, Math.round(usage.cachedInputTokens)),
        costUsd: Number.isFinite(usage.costUsd) ? Math.max(0, usage.costUsd) : 0,
        usageEstimated: usage.estimated,
      },
    });
  } catch {
    // Telemetry logging must never block slide ingestion.
  }
}

/**
 * Multi-slide Vision OCR batch call (`ocr_slide_v3`):
 * Processes up to 4 slides in ONE Gemini Vision request (4x fewer RPM calls,
 * stays comfortably within free-tier rate limits, and preserves cross-slide context).
 */
export async function runSlideBatchVisionOcr(params: {
  lectureId: string;
  totalSlides: number;
  slides: BatchOcrSlideInput[];
}): Promise<BatchOcrSlideResult> {
  const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const openCodeKey = (process.env.OPENCODE_API_KEY ?? "").trim();

  if (params.slides.length === 0) {
    return { ok: true, results: new Map() };
  }

  if (!geminiKey && !openCodeKey) {
    return {
      ok: false,
      results: new Map(),
      reason: "NO_OCR_PROVIDER_CONFIGURED",
    };
  }

  const startedAt = Date.now();
  const baseIntro = [
    BATCH_OCR_SYSTEM_INSTRUCTIONS,
    "",
    `Total lecture slides: ${params.totalSlides}.`,
    `Slides included in this batch: ${params.slides
      .map((s) => s.slideNumber)
      .join(", ")}.`,
  ].join("\n");

  const encodedSlides = params.slides.map((slide) => ({
    slideNumber: slide.slideNumber,
    localRawText: slide.localRawText,
    base64: slide.slidePngBuffer.toString("base64"),
  }));

  function buildParts(introText: string): GeminiPart[] {
    const parts: GeminiPart[] = [{ text: introText }];
    for (const slide of encodedSlides) {
      parts.push({
        text: [
          `=== SLIDE ${slide.slideNumber} of ${params.totalSlides} ===`,
          `local_extracted_text_hint: ${slide.localRawText.slice(0, 1000) || "(none)"}`,
        ].join("\n"),
      });
      parts.push({
        inline_data: {
          mime_type: "image/png",
          data: slide.base64,
        },
      });
    }
    return parts;
  }

  let promptIntro = baseIntro;
  let retries = 0;
  let accumulatedUsage = emptyTokenUsage();

  for (let attempt = 0; attempt <= 1; attempt++) {
    const providerReply = await invokeVisionWithFailover({
      geminiParts: buildParts(promptIntro),
      openCodePrompt: promptIntro,
      openCodeImages: encodedSlides.map((s) => ({
        label: `=== SLIDE ${s.slideNumber} ===\nlocal_hint: ${s.localRawText.slice(0, 800) || "(none)"}`,
        base64: s.base64,
      })),
      timeoutMs: 120_000,
    });

    if (providerReply) {
      accumulatedUsage = addTokenUsage(accumulatedUsage, providerReply.usage);
    }

    if (!providerReply) {
      const perSlideUsage = splitTokenUsage(
        accumulatedUsage,
        params.slides.length
      );
      for (const slide of params.slides) {
        await recordOcrTelemetry({
          lectureId: params.lectureId,
          slideNumber: slide.slideNumber,
          model: "unknown",
          provider: "unknown",
          retries,
          latencyMs: Date.now() - startedAt,
          success: false,
          errorCode: "PROVIDER_UNAVAILABLE",
          usage: perSlideUsage,
        });
      }
      return {
        ok: false,
        results: new Map(),
        reason: "PROVIDER_UNAVAILABLE",
      };
    }

    try {
      const jsonPayload = extractJsonObject(providerReply.text);
      const parsed = batchOcrOutputSchema.parse(jsonPayload);
      const allowedSlideNumbers = new Set(
        params.slides.map((s) => s.slideNumber)
      );
      const resultMap = new Map<number, OcrSlideOutput>();

      for (const item of parsed.slides) {
        if (!allowedSlideNumbers.has(item.slide_number)) continue;
        resultMap.set(item.slide_number, {
          raw_text: item.raw_text,
          equations_latex: item.equations_latex,
          tables_markdown: item.tables_markdown,
          has_diagram: item.has_diagram || item.diagram_description.trim().length > 0,
          diagram_description: item.diagram_description,
          slide_category: item.slide_category,
          is_blank: item.is_blank,
        });
      }

      if (resultMap.size === 0 && attempt === 0) {
        retries++;
        promptIntro = `${baseIntro}\n\nREMEDIATION REQUIRED: Your previous reply had an empty slides array. Return a valid JSON object {"slides": [...]} containing one entry for each requested slide_number: ${params.slides
          .map((s) => s.slideNumber)
          .join(", ")}.`;
        continue;
      }

      const elapsedMs = Date.now() - startedAt;
      const perSlideUsage = splitTokenUsage(
        accumulatedUsage,
        params.slides.length
      );
      for (const slide of params.slides) {
        const hit = resultMap.has(slide.slideNumber);
        await recordOcrTelemetry({
          lectureId: params.lectureId,
          slideNumber: slide.slideNumber,
          model: providerReply.model,
          provider: providerReply.provider,
          retries,
          latencyMs: elapsedMs,
          success: hit,
          errorCode: hit ? undefined : "BATCH_SLIDE_OMITTED",
          usage: perSlideUsage,
        });
      }

      return {
        ok: resultMap.size > 0,
        results: resultMap,
        model: providerReply.model,
        provider: providerReply.provider,
      };
    } catch (validationError) {
      if (attempt === 0) {
        retries++;
        const hint =
          validationError instanceof Error
            ? validationError.message
            : "Output did not match batch schema.";
        promptIntro = `${baseIntro}\n\nREMEDIATION REQUIRED: Previous JSON failed validation (${hint}). Return ONLY valid JSON with {"slides": [{"slide_number", "raw_text", "equations_latex", "tables_markdown", "diagram_description", "slide_category", "is_blank"}]}.`;
        continue;
      }

      const perSlideUsage = splitTokenUsage(
        accumulatedUsage,
        params.slides.length
      );
      for (const slide of params.slides) {
        await recordOcrTelemetry({
          lectureId: params.lectureId,
          slideNumber: slide.slideNumber,
          model: providerReply.model,
          provider: providerReply.provider,
          retries,
          latencyMs: Date.now() - startedAt,
          success: false,
          errorCode: "SCHEMA_VALIDATION_FAILED",
          usage: perSlideUsage,
        });
      }

      return {
        ok: false,
        results: new Map(),
        reason: "SCHEMA_VALIDATION_FAILED",
      };
    }
  }

  return { ok: false, results: new Map(), reason: "UNKNOWN_OCR_ERROR" };
}

/**
 * Single-slide Vision OCR harness (`ocr_slide_v3`) with Zod validation, 1x
 * remediation retry, Gemini model rotation + 429 backoff -> OpenCode failover,
 * and strict single-page fault isolation.
 */
export async function runSlideVisionOcr(params: {
  lectureId: string;
  slideNumber: number;
  totalSlides: number;
  localRawText: string;
  slidePngBuffer: Buffer;
}): Promise<OcrSlideResult> {
  const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const openCodeKey = (process.env.OPENCODE_API_KEY ?? "").trim();

  if (!geminiKey && !openCodeKey) {
    return { ok: false, reason: "NO_OCR_PROVIDER_CONFIGURED" };
  }

  const startedAt = Date.now();
  const slidePngBase64 = params.slidePngBuffer.toString("base64");
  const basePrompt = [
    SINGLE_OCR_SYSTEM_INSTRUCTIONS,
    "",
    `<slide_metadata>`,
    `slide_number: ${params.slideNumber} of ${params.totalSlides}`,
    `local_extracted_text_hint: ${params.localRawText.slice(0, 1200) || "(none)"}`,
    `</slide_metadata>`,
  ].join("\n");

  let prompt = basePrompt;
  let retries = 0;
  let accumulatedUsage = emptyTokenUsage();

  for (let attempt = 0; attempt <= 1; attempt++) {
    const providerReply = await invokeVisionWithFailover({
      geminiParts: [
        { text: prompt },
        {
          inline_data: {
            mime_type: "image/png",
            data: slidePngBase64,
          },
        },
      ],
      openCodePrompt: prompt,
      openCodeImages: [
        { label: `Slide ${params.slideNumber}`, base64: slidePngBase64 },
      ],
      timeoutMs: 45_000,
    });

    if (providerReply) {
      accumulatedUsage = addTokenUsage(accumulatedUsage, providerReply.usage);
    }

    if (!providerReply) {
      await recordOcrTelemetry({
        lectureId: params.lectureId,
        slideNumber: params.slideNumber,
        model: "unknown",
        provider: "unknown",
        retries,
        latencyMs: Date.now() - startedAt,
        success: false,
        errorCode: "PROVIDER_UNAVAILABLE",
        usage: accumulatedUsage,
      });
      return { ok: false, reason: "PROVIDER_UNAVAILABLE" };
    }

    try {
      const jsonPayload = extractJsonObject(providerReply.text);
      const validated = ocrSlideOutputSchema.parse(jsonPayload);

      await recordOcrTelemetry({
        lectureId: params.lectureId,
        slideNumber: params.slideNumber,
        model: providerReply.model,
        provider: providerReply.provider,
        retries,
        latencyMs: Date.now() - startedAt,
        success: true,
        usage: accumulatedUsage,
      });

      return {
        ok: true,
        data: validated,
        model: providerReply.model,
        provider: providerReply.provider,
      };
    } catch (validationError) {
      if (attempt === 0) {
        retries++;
        const hint =
          validationError instanceof Error
            ? validationError.message
            : "Output did not match schema.";
        prompt = `${basePrompt}\n\nREMEDIATION REQUIRED: Your previous reply failed JSON validation (${hint}). Return ONLY one valid JSON object matching the exact keys raw_text, equations_latex, tables_markdown, diagram_description, slide_category, is_blank.`;
        continue;
      }

      await recordOcrTelemetry({
        lectureId: params.lectureId,
        slideNumber: params.slideNumber,
        model: providerReply.model,
        provider: providerReply.provider,
        retries,
        latencyMs: Date.now() - startedAt,
        success: false,
        errorCode: "SCHEMA_VALIDATION_FAILED",
        usage: accumulatedUsage,
      });

      return { ok: false, reason: "SCHEMA_VALIDATION_FAILED" };
    }
  }

  return { ok: false, reason: "UNKNOWN_OCR_ERROR" };
}
