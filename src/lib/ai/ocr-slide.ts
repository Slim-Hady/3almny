import { z } from "zod";
import { prisma } from "@/lib/db";
import { ipv4HttpsRequest } from "@/lib/http/ipv4-https";

export const OCR_PROMPT_VERSION = "ocr_slide_v3" as const;

const ocrSlideOutputSchema = z.object({
  raw_text: z.string().default(""),
  equations_latex: z.array(z.string()).default([]),
  tables_markdown: z.array(z.string()).default([]),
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
  "Inspect the provided slide PNG image(s) carefully alongside any local PDF text hint.",
  "",
  "CRITICAL EXTRACTION RULES:",
  "1. raw_text: Extract ALL readable text on the slide (headings, bullets, captions, callouts, and text embedded inside figures/diagrams/tables). Clean up broken line breaks from PDF text extraction.",
  "2. diagram_description: Whenever a slide contains ANY diagram, illustration, example figure, state-transition graph, Markov chain, flowchart, scheduler timeline, grid world, game board, tree, chart, plot, circuit, or architecture visual — NEVER leave this empty and NEVER write a vague 1-line summary.",
  "   Write a rich, exam-useful visual explanation structured clearly with:",
  "   - What concept or real-world example the visual demonstrates (e.g., why it is an episodic task, continuing task/scheduler, policy, or MDP).",
  "   - Every key labeled element, state, action, transition arrow, probability, reward, axis, step, or annotation shown in the figure.",
  "   - A concise 'Key takeaway:' sentence summarizing what a student must understand from the visual.",
  "   - Wrap inline mathematical variables/expressions inside diagram_description in standard single-dollar LaTeX ($S_t$, $A_t$, $R_{t+1}$, $\\gamma$, $\\pi(a \\mid s)$) so they render cleanly.",
  "   - Leave diagram_description as an empty string ONLY if the slide has purely plain text/equations with no figure, graphic, or visual example.",
  "3. equations_latex: Extract EVERY mathematical equation, formula, or formal definition shown anywhere on the slide (including equations inside images or boxes) as valid KaTeX-compatible LaTeX strings WITHOUT surrounding $ or $$ delimiters.",
  "4. tables_markdown: Extract any data table, policy table, comparison matrix, or state-action table into clean GitHub-Flavored Markdown tables.",
  '5. slide_category: Classify as "logistics" ONLY for title/cover pages, syllabus/grading/office hours, instructor contact info, agenda/outline, references/bibliography, or Thank You/Q&A slides. Otherwise ALWAYS classify as "study_content".',
].join("\n");

const SINGLE_OCR_SYSTEM_INSTRUCTIONS = [
  OCR_KNOWLEDGE_GUIDELINES,
  "",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):",
  "{",
  '  "raw_text": "All readable text from the slide preserving key headings and bullets",',
  '  "equations_latex": ["Valid KaTeX LaTeX string without $ delimiters"],',
  '  "tables_markdown": ["Markdown table for each table on the slide"],',
  '  "diagram_description": "Rich student-ready explanation of every diagram, visual example, state graph, chart, or figure on the slide (empty string only if no visual)",',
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
  '      "raw_text": "All readable text from slide 16",',
  '      "equations_latex": ["Valid KaTeX LaTeX string without $ delimiters"],',
  '      "tables_markdown": ["Markdown table if present"],',
  '      "diagram_description": "Rich student-ready visual explanation of diagrams/examples on slide 16 (empty string only if no visual)",',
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
  | { ok: true; text: string }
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

  const text = parseGoogleVisionSseOrJson(response.text);

  if (!text) {
    return { ok: false, status: 502, error: "Gemini returned empty text." };
  }

  return { ok: true, text };
}

function parseGoogleVisionSseOrJson(bodyText: string): string {
  const trimmed = bodyText.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("data:") || trimmed.includes("\ndata:")) {
    const parts: string[] = [];
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string; thought?: boolean }> };
          }>;
        };
        for (const part of parsed.candidates?.[0]?.content?.parts ?? []) {
          if (part.thought) continue;
          if (typeof part.text === "string") parts.push(part.text);
        }
      } catch {
        // Ignore non-JSON keepalive frames
      }
    }
    return parts.join("").trim();
  }

  try {
    const parsed = JSON.parse(trimmed) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };
    return (
      parsed.candidates?.[0]?.content?.parts
        ?.filter((p) => !p.thought)
        .map((p) => p.text ?? "")
        .join("")
        .trim() ?? ""
    );
  } catch {
    return "";
  }
}

// In-memory cooldown when Gemini Free daily/minute quota is exhausted so
// subsequent OCR batches fail over to OpenCode Go in 0ms instead of burning
// extra round-trips on every 4-slide chunk.
let geminiQuotaCooldownUntil = 0;
const GEMINI_QUOTA_COOLDOWN_MS = 5 * 60_000;

async function callOpenCodeVisionFallback(params: {
  apiKey: string;
  geminiParts: GeminiPart[];
  timeoutMs?: number;
}): Promise<
  { ok: true; text: string; model: string } | { ok: false; error: string }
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

  const text = parseGoogleVisionSseOrJson(response.text);
  if (!text) {
    return { ok: false, error: "OpenCode returned empty content." };
  }

  return { ok: true, text, model };
}

async function invokeVisionWithFailover(params: {
  geminiParts: GeminiPart[];
  openCodePrompt: string;
  openCodeImages: Array<{ label: string; base64: string }>;
  timeoutMs?: number;
}): Promise<{ text: string; model: string; provider: string } | null> {
  const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  const openCodeKey = (process.env.OPENCODE_API_KEY ?? "").trim();
  const candidateModels = getGeminiCandidateModels();

  const skipGeminiForCooldown =
    Boolean(openCodeKey) && Date.now() < geminiQuotaCooldownUntil;

  if (geminiKey && candidateModels.length > 0 && !skipGeminiForCooldown) {
    // When OpenCode Go Vision is available, try Gemini Free once ($0) and fail over
    // immediately on 429/503 instead of burning 36s sleeping on exhausted free quota.
    const maxRounds = openCodeKey ? 1 : 3;
    let allModelsRateLimited = false;

    for (let round = 0; round < maxRounds; round++) {
      let sawRateLimitOrBusy = false;
      let rateLimitedCount = 0;
      let suggestedDelayMs = 4_500 * (round + 1);

      for (const candidateModel of candidateModels) {
        try {
          const result = await callGeminiVisionParts({
            apiKey: geminiKey,
            model: candidateModel,
            parts: params.geminiParts,
            timeoutMs: params.timeoutMs,
          });

          if (result.ok) {
            return {
              text: result.text,
              model: candidateModel,
              provider: "gemini",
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
            // Immediately try next Gemini model (separate free-tier RPM bucket)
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

    if (allModelsRateLimited && openCodeKey) {
      geminiQuotaCooldownUntil = Date.now() + GEMINI_QUOTA_COOLDOWN_MS;
    }
  }

  if (openCodeKey) {
    try {
      const fallback = await callOpenCodeVisionFallback({
        apiKey: openCodeKey,
        geminiParts: params.geminiParts,
        timeoutMs: params.timeoutMs,
      });
      if (fallback.ok) {
        return {
          text: fallback.text,
          model: fallback.model,
          provider: "opencode",
        };
      }
    } catch {
      // Fall through cleanly
    }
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
}): Promise<void> {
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

    if (!providerReply) {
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
      });

      return { ok: false, reason: "SCHEMA_VALIDATION_FAILED" };
    }
  }

  return { ok: false, reason: "UNKNOWN_OCR_ERROR" };
}
