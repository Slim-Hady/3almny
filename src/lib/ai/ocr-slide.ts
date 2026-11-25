import { z } from "zod";
import { prisma } from "@/lib/db";
import { ipv4HttpsRequest } from "@/lib/http/ipv4-https";

export const OCR_PROMPT_VERSION = "ocr_slide_v2" as const;

const ocrSlideOutputSchema = z.object({
  raw_text: z.string().default(""),
  equations_latex: z.array(z.string()).default([]),
  tables_markdown: z.array(z.string()).default([]),
  diagram_description: z.string().default(""),
  slide_category: z.enum(["study_content", "logistics"]).default("study_content"),
  is_blank: z.boolean().default(false),
});

export type OcrSlideOutput = z.infer<typeof ocrSlideOutputSchema>;

export interface OcrSlideResult {
  ok: boolean;
  data?: OcrSlideOutput;
  model?: string;
  provider?: string;
  reason?: string;
}

const OCR_SYSTEM_INSTRUCTIONS = [
  "You are an academic lecture slide OCR and visual-diagram extractor for 3almny.",
  "Inspect the provided slide PNG image and local PDF text hint.",
  "Return ONLY valid JSON matching this exact schema (no markdown fences, no commentary):",
  "{",
  '  "raw_text": "All readable text from the slide preserving key headings and bullets",',
  '  "equations_latex": ["LaTeX string for each mathematical equation on the slide"],',
  '  "tables_markdown": ["Markdown table for each data table on the slide"],',
  '  "diagram_description": "Concise, accurate explanation of any diagram, chart, architecture, circuit, or figure on the slide (empty string if none)",',
  '  "slide_category": "study_content" | "logistics",',
  '  "is_blank": false',
  "}",
  'Classify slide_category as "logistics" ONLY for title/cover pages, syllabus/grading/office hours, instructor contact info, agenda/outline, references/bibliography, or Thank You/Q&A slides.',
  "Otherwise always classify as study_content.",
].join("\n");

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
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
  ];
  return Array.from(new Set(candidates));
}

async function callGeminiVision(params: {
  apiKey: string;
  model: string;
  slidePngBase64: string;
  prompt: string;
}): Promise<{ ok: true; text: string } | { ok: false; status: number; error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const payload = {
    contents: [
      {
        role: "user",
        parts: [
          { text: params.prompt },
          {
            inline_data: {
              mime_type: "image/png",
              data: params.slidePngBase64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  };

  const response = await ipv4HttpsRequest({
    url,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    timeoutMs: 30_000,
    retries: 1,
  });

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: `Gemini HTTP ${response.status}`,
    };
  }

  const parsed = response.json<{
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  }>();

  const text =
    parsed.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";

  if (!text) {
    return { ok: false, status: 502, error: "Gemini returned empty text." };
  }

  return { ok: true, text };
}

async function callOpenCodeVisionFallback(params: {
  apiKey: string;
  slidePngBase64: string;
  prompt: string;
}): Promise<{ ok: true; text: string; model: string } | { ok: false; error: string }> {
  const baseUrl = (
    process.env.OPENCODE_BASE_URL ?? "https://api.opencode.ai/v1"
  ).replace(/\/+$/, "");
  const model = (process.env.OPENCODE_OCR_MODEL ?? "deepseek-v4.1-flash").trim();

  const payload = {
    model,
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: params.prompt },
          {
            type: "image_url",
            image_url: {
              url: `data:image/png;base64,${params.slidePngBase64}`,
            },
          },
        ],
      },
    ],
  };

  const response = await ipv4HttpsRequest({
    url: `${baseUrl}/chat/completions`,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify(payload),
    timeoutMs: 30_000,
    retries: 0,
  });

  if (!response.ok) {
    return { ok: false, error: `OpenCode HTTP ${response.status}` };
  }

  const parsed = response.json<{
    choices?: Array<{ message?: { content?: string } }>;
  }>();

  const text = parsed.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) {
    return { ok: false, error: "OpenCode returned empty content." };
  }

  return { ok: true, text, model };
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
 * Vision OCR harness (`ocr_slide_v2`) with Zod boundary validation, 1x
 * remediation self-heal retry, Gemini -> OpenCode failover, and strict
 * single-page fault isolation.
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
    OCR_SYSTEM_INSTRUCTIONS,
    "",
    `<slide_metadata>`,
    `slide_number: ${params.slideNumber} of ${params.totalSlides}`,
    `local_extracted_text_hint: ${params.localRawText.slice(0, 1200) || "(none)"}`,
    `</slide_metadata>`,
  ].join("\n");

  let activeModel = "unknown";
  let activeProvider = "unknown";
  let retries = 0;

  async function invokeProvider(promptText: string): Promise<string | null> {
    if (geminiKey) {
      for (const candidateModel of getGeminiCandidateModels()) {
        try {
          const result = await callGeminiVision({
            apiKey: geminiKey,
            model: candidateModel,
            slidePngBase64,
            prompt: promptText,
          });
          if (result.ok) {
            activeModel = candidateModel;
            activeProvider = "gemini";
            return result.text;
          }
          // Try next Gemini model on 404/400 model mismatch; failover to OpenCode on 429/5xx
          if (result.status === 404 || result.status === 400) {
            continue;
          }
          break;
        } catch {
          break;
        }
      }
    }

    if (openCodeKey) {
      try {
        const fallback = await callOpenCodeVisionFallback({
          apiKey: openCodeKey,
          slidePngBase64,
          prompt: promptText,
        });
        if (fallback.ok) {
          activeModel = fallback.model;
          activeProvider = "opencode";
          return fallback.text;
        }
      } catch {
        // Fall through to graceful local fallback
      }
    }

    return null;
  }

  let prompt = basePrompt;
  for (let attempt = 0; attempt <= 1; attempt++) {
    const rawResponse = await invokeProvider(prompt);
    if (!rawResponse) {
      await recordOcrTelemetry({
        lectureId: params.lectureId,
        slideNumber: params.slideNumber,
        model: activeModel,
        provider: activeProvider,
        retries,
        latencyMs: Date.now() - startedAt,
        success: false,
        errorCode: "PROVIDER_UNAVAILABLE",
      });
      return { ok: false, reason: "PROVIDER_UNAVAILABLE" };
    }

    try {
      const jsonPayload = extractJsonObject(rawResponse);
      const validated = ocrSlideOutputSchema.parse(jsonPayload);

      await recordOcrTelemetry({
        lectureId: params.lectureId,
        slideNumber: params.slideNumber,
        model: activeModel,
        provider: activeProvider,
        retries,
        latencyMs: Date.now() - startedAt,
        success: true,
      });

      return {
        ok: true,
        data: validated,
        model: activeModel,
        provider: activeProvider,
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
        model: activeModel,
        provider: activeProvider,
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
