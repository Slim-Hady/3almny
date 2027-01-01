import type { Prisma } from "@/generated/prisma/client";
import { AIHarness } from "@/lib/ai/harness";
import { recordAiTelemetryNonBlocking } from "@/lib/ai/telemetry";
import { prisma } from "@/lib/db";
import { getDemoSummaryState } from "@/lib/demo/demo-learn-tools";
import {
  getDemoLectureDetail,
  isDemoLectureId,
} from "@/lib/demo/demo-visual-lessons";
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from "@/lib/errors";
import {
  buildDemoSlideSvgDataUri,
  escapeHtml,
  getKatexPrintCss,
  loadSlideImageDataUri,
  renderHtmlToPdfBuffer,
  renderLatexBlockHtml,
  renderRichTextHtml,
  slugifyFilename,
} from "@/lib/pdf/render-pdf";
import {
  buildDetailedSummaryUserPrompt,
  buildFastSummaryUserPrompt,
  SUMMARY_DETAILED_SYSTEM_PROMPT,
  SUMMARY_FAST_SYSTEM_PROMPT,
} from "@/lib/summary/prompts";
import {
  DetailedSummaryAiOutputSchema,
  FastSummaryAiOutputSchema,
  type DetailedSummaryAiOutput,
  type FastSummaryAiOutput,
} from "@/lib/summary/schema";
import {
  SUMMARY_DETAILED_PROMPT_VERSION,
  SUMMARY_FAST_PROMPT_VERSION,
  SUMMARY_SCHEMA_VERSION,
  type DetailedSummaryBundle,
  type DetailedSummaryContent,
  type DetailedSummarySection,
  type FastSummaryBundle,
  type FastSummaryContent,
  type FastSummaryTopic,
  type GenerateSummaryRequest,
  type GenerateSummaryResponse,
  type GetSummaryStateResponse,
  type SummaryMeta,
  type SummaryModeKey,
} from "@/lib/summary/types";

const DETAILED_CHUNK_THRESHOLD = 35;
const DETAILED_CHUNK_SIZE = 24;

const inFlightSummaries = new Map<string, Promise<GenerateSummaryResponse>>();

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function clampSlideNumber(n: number, totalSlides: number): number {
  const maxSlide = Math.max(1, totalSlides);
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(maxSlide, Math.round(n)));
}

function buildSummaryMeta(
  record: {
    mode: string;
    schemaVersion: string;
    promptVersion: string;
    modelUsed: string;
    providerUsed: string;
    updatedAt: Date;
  },
  cached: boolean,
  latencyMs?: number
): SummaryMeta {
  return {
    cached,
    mode: record.mode as SummaryModeKey,
    schemaVersion: record.schemaVersion,
    promptVersion: record.promptVersion,
    modelUsed: record.modelUsed,
    providerUsed: record.providerUsed,
    ...(latencyMs !== undefined ? { latencyMs } : {}),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function sanitizeDetailedSection(
  raw: DetailedSummaryAiOutput["sections"][number],
  totalSlides: number
): DetailedSummarySection {
  const clampedSlides = Array.from(
    new Set(raw.slideNumbers.map((n) => clampSlideNumber(n, totalSlides)))
  ).sort((a, b) => a - b);

  const safeSlides = clampedSlides.length > 0 ? clampedSlides : [1];
  const rawPrimary = clampSlideNumber(raw.primaryImageSlide, totalSlides);
  const primaryImageSlide = safeSlides.includes(rawPrimary)
    ? rawPrimary
    : safeSlides[safeSlides.length - 1];

  const bullets = raw.keyBullets
    .map((b) => b.trim())
    .filter(Boolean)
    .slice(0, 7);

  const equations = (raw.equationsLatex ?? [])
    .map((eq) => eq.trim())
    .filter(Boolean)
    .slice(0, 6);

  return {
    slideNumbers: safeSlides,
    primaryImageSlide,
    heading: raw.heading.trim(),
    simpleExplanation: raw.simpleExplanation.trim(),
    ...(raw.diagramWalkthrough?.trim()
      ? { diagramWalkthrough: raw.diagramWalkthrough.trim() }
      : {}),
    keyBullets: bullets.length > 0 ? bullets : [raw.simpleExplanation.trim()],
    equationsLatex: equations,
    examTip: raw.examTip?.trim() || "",
  };
}

function sanitizeDetailedSummary(
  raw: DetailedSummaryAiOutput,
  fallbackTitle: string,
  totalSlides: number
): DetailedSummaryContent {
  const sections = raw.sections.map((sec) =>
    sanitizeDetailedSection(sec, totalSlides)
  );
  const wordCount = sections.reduce(
    (sum, sec) =>
      sum +
      sec.simpleExplanation.split(/\s+/).length +
      sec.keyBullets.join(" ").split(/\s+/).length +
      (sec.diagramWalkthrough ? sec.diagramWalkthrough.split(/\s+/).length : 0),
    0
  );
  const computedReadMinutes = Math.max(2, Math.min(45, Math.ceil(wordCount / 160)));

  return {
    title: raw.title.trim() || fallbackTitle,
    overview:
      raw.overview?.trim() ||
      (sections.length > 0
        ? `Comprehensive study guide covering ${sections.length} core concepts from ${fallbackTitle}.`
        : "This document contains primarily course logistics and administrative slides."),
    logisticsNote: raw.logisticsNote?.trim() || "",
    estimatedReadMinutes: raw.estimatedReadMinutes ?? computedReadMinutes,
    sections,
  };
}

function sanitizeFastSummary(
  raw: FastSummaryAiOutput,
  fallbackTitle: string
): FastSummaryContent {
  const topics: FastSummaryTopic[] = raw.topics
    .slice(0, 10)
    .map((topic, index) => ({
      topicNumber: index + 1,
      headline: topic.headline.trim(),
      slideRange: topic.slideRange.trim(),
      takeaways: topic.takeaways
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 4),
      equationsLatex: (topic.equationsLatex ?? [])
        .map((eq) => eq.trim())
        .filter(Boolean)
        .slice(0, 4),
      ...(topic.examSignal?.trim() ? { examSignal: topic.examSignal.trim() } : {}),
    }));

  return {
    title: raw.title.trim() || fallbackTitle,
    estimatedReadMinutes: Math.max(1, Math.min(15, raw.estimatedReadMinutes ?? 3)),
    logisticsNote: raw.logisticsNote?.trim() || "",
    topics,
  };
}

interface SlideRowForPrompt {
  slideNumber: number;
  rawText: string;
  slideCategory: string;
  isBlank: boolean;
  hasEmbeddedVisual: boolean;
  isIncrementalReveal: boolean;
  equationsLatex: unknown;
  tablesMarkdown: unknown;
  diagramDescription: string;
}

function serializeSlidesForSummaryPrompt(
  slides: SlideRowForPrompt[],
  mode: SummaryModeKey
): unknown[] {
  const maxTextLen = mode === "DETAILED" ? 1100 : 650;
  const maxDiagramLen = mode === "DETAILED" ? 750 : 350;

  return slides
    .filter((s) => !s.isBlank)
    .map((s) => {
      const eqs = toStringArray(s.equationsLatex).slice(0, 8);
      const tables = toStringArray(s.tablesMarkdown).slice(0, 3);
      return {
        slideNumber: s.slideNumber,
        category: s.slideCategory,
        ...(s.isIncrementalReveal ? { isIncrementalReveal: true } : {}),
        ...(s.hasEmbeddedVisual ? { hasEmbeddedVisual: true } : {}),
        text: s.rawText.trim().slice(0, maxTextLen),
        ...(eqs.length > 0 ? { equationsLatex: eqs } : {}),
        ...(tables.length > 0 ? { tablesMarkdown: tables } : {}),
        ...(s.diagramDescription.trim()
          ? { diagramDescription: s.diagramDescription.trim().slice(0, maxDiagramLen) }
          : {}),
      };
    });
}

function buildLogisticsOnlyNote(slides: SlideRowForPrompt[]): string {
  const snippets = slides
    .filter((s) => !s.isBlank && s.rawText.trim().length > 0)
    .slice(0, 4)
    .map(
      (s) =>
        `Slide ${s.slideNumber}: ${s.rawText.trim().replace(/\s+/g, " ").slice(0, 95)}`
    );
  if (snippets.length === 0) {
    return "This uploaded PDF does not contain extractable academic lecture slides.";
  }
  return `This PDF contains administrative/logistics slides (${snippets.join(" · ")}).`;
}

// ============================================================================
// 1. GET SUMMARY STATE ($0, ZERO AI CALLS)
// ============================================================================

export async function getSummaryState(
  lectureId: string,
  userId: string
): Promise<GetSummaryStateResponse> {
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const rows = await prisma.lectureSummary.findMany({
    where: { lectureId },
  });

  let detailed: DetailedSummaryBundle | null = null;
  let fast: FastSummaryBundle | null = null;

  for (const row of rows) {
    if (row.mode === "DETAILED") {
      detailed = {
        summary: row.summaryJson as unknown as DetailedSummaryContent,
        meta: buildSummaryMeta(row, true),
      };
    } else if (row.mode === "FAST") {
      fast = {
        summary: row.summaryJson as unknown as FastSummaryContent,
        meta: buildSummaryMeta(row, true),
      };
    }
  }

  return {
    lectureId,
    detailed,
    fast,
  };
}

// ============================================================================
// 2. GENERATE LECTURE SUMMARY (DB CACHE + DEDUP + CHUNKING FOR >35 SLIDES)
// ============================================================================

export async function generateLectureSummary(
  lectureId: string,
  userId: string,
  req: GenerateSummaryRequest
): Promise<GenerateSummaryResponse> {
  const startedAt = Date.now();
  const mode: SummaryModeKey = req.mode;
  const forceRegenerate = Boolean(req.forceRegenerate);

  const [lecture, existing] = await Promise.all([
    prisma.lecture.findFirst({
      where: { id: lectureId, userId },
      select: {
        id: true,
        title: true,
        totalSlides: true,
        processingStatus: true,
        slides: {
          orderBy: { slideNumber: "asc" },
          select: {
            slideNumber: true,
            rawText: true,
            slideCategory: true,
            isBlank: true,
            hasEmbeddedVisual: true,
            isIncrementalReveal: true,
            equationsLatex: true,
            tablesMarkdown: true,
            diagramDescription: true,
          },
        },
      },
    }),
    prisma.lectureSummary.findUnique({
      where: { lectureId_mode: { lectureId, mode } },
    }),
  ]);

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  if (lecture.processingStatus !== "ready") {
    throw new ConflictError(
      "This lecture is still being processed. Please wait until extraction finishes.",
      "LECTURE_NOT_READY"
    );
  }

  // DB cache hit -> $0 instant return
  if (existing && !forceRegenerate) {
    recordAiTelemetryNonBlocking({
      lectureId,
      task: mode === "DETAILED" ? "summary_detailed" : "summary_fast",
      promptVersion: existing.promptVersion,
      model: existing.modelUsed,
      provider: existing.providerUsed,
      cacheHit: true,
      retries: 0,
      latencyMs: Date.now() - startedAt,
      success: true,
    });

    const meta = buildSummaryMeta(existing, true, Date.now() - startedAt);
    if (mode === "DETAILED") {
      return {
        mode: "DETAILED",
        summary: existing.summaryJson as unknown as DetailedSummaryContent,
        meta,
      };
    }
    return {
      mode: "FAST",
      summary: existing.summaryJson as unknown as FastSummaryContent,
      meta,
    };
  }

  const dedupKey = `${lectureId}:${mode}`;
  if (!forceRegenerate) {
    const inFlight = inFlightSummaries.get(dedupKey);
    if (inFlight) {
      return inFlight;
    }
  }

  const totalSlides = Math.max(lecture.totalSlides, lecture.slides.length, 1);

  const runPromise = (async (): Promise<GenerateSummaryResponse> => {
    const studySlides = lecture.slides.filter(
      (s) => !s.isBlank && s.slideCategory === "study_content"
    );

    // Edge case: All-logistics or empty slide deck — return a clean, valid summary without crashing
    if (studySlides.length === 0) {
      const logisticsNote = buildLogisticsOnlyNote(lecture.slides);
      const promptVersion =
        mode === "DETAILED"
          ? SUMMARY_DETAILED_PROMPT_VERSION
          : SUMMARY_FAST_PROMPT_VERSION;

      if (mode === "DETAILED") {
        const content: DetailedSummaryContent = {
          title: lecture.title,
          overview:
            "This PDF contains only course logistics, cover pages, or administrative announcements with no core study slides detected.",
          logisticsNote,
          estimatedReadMinutes: 1,
          sections: [],
        };
        const saved = await prisma.lectureSummary.upsert({
          where: { lectureId_mode: { lectureId, mode: "DETAILED" } },
          create: {
            lectureId,
            mode: "DETAILED",
            schemaVersion: SUMMARY_SCHEMA_VERSION,
            promptVersion,
            modelUsed: "deterministic-logistics-guard",
            providerUsed: "system",
            summaryJson: content as unknown as Prisma.InputJsonValue,
          },
          update: {
            schemaVersion: SUMMARY_SCHEMA_VERSION,
            promptVersion,
            modelUsed: "deterministic-logistics-guard",
            providerUsed: "system",
            summaryJson: content as unknown as Prisma.InputJsonValue,
          },
        });
        return {
          mode: "DETAILED",
          summary: content,
          meta: buildSummaryMeta(saved, false, Date.now() - startedAt),
        };
      }

      const content: FastSummaryContent = {
        title: lecture.title,
        estimatedReadMinutes: 1,
        logisticsNote,
        topics: [],
      };
      const saved = await prisma.lectureSummary.upsert({
        where: { lectureId_mode: { lectureId, mode: "FAST" } },
        create: {
          lectureId,
          mode: "FAST",
          schemaVersion: SUMMARY_SCHEMA_VERSION,
          promptVersion,
          modelUsed: "deterministic-logistics-guard",
          providerUsed: "system",
          summaryJson: content as unknown as Prisma.InputJsonValue,
        },
        update: {
          schemaVersion: SUMMARY_SCHEMA_VERSION,
          promptVersion,
          modelUsed: "deterministic-logistics-guard",
          providerUsed: "system",
          summaryJson: content as unknown as Prisma.InputJsonValue,
        },
      });
      return {
        mode: "FAST",
        summary: content,
        meta: buildSummaryMeta(saved, false, Date.now() - startedAt),
      };
    }

    if (mode === "DETAILED") {
      const nonBlankSlides = lecture.slides.filter((s) => !s.isBlank);
      let finalContent: DetailedSummaryContent;
      let modelUsed = "";
      let providerUsed = "";

      if (nonBlankSlides.length > DETAILED_CHUNK_THRESHOLD) {
        // Sequential chunking for large decks (> 35 slides)
        const chunks: SlideRowForPrompt[][] = [];
        for (let i = 0; i < nonBlankSlides.length; i += DETAILED_CHUNK_SIZE) {
          chunks.push(nonBlankSlides.slice(i, i + DETAILED_CHUNK_SIZE));
        }

        const mergedSections: DetailedSummarySection[] = [];
        const logisticsNotes: string[] = [];
        const previousHeadings: string[] = [];
        let resolvedTitle = lecture.title;
        let resolvedOverview = "";

        for (let idx = 0; idx < chunks.length; idx += 1) {
          const chunk = chunks[idx];
          const payload = serializeSlidesForSummaryPrompt(chunk, "DETAILED");
          const result = await AIHarness.run({
            task: "summary_detailed",
            promptVersion: SUMMARY_DETAILED_PROMPT_VERSION,
            lectureId,
            systemPrompt: SUMMARY_DETAILED_SYSTEM_PROMPT,
            userPrompt: buildDetailedSummaryUserPrompt({
              lectureTitle: lecture.title,
              totalSlides,
              slidesPayload: payload,
              chunkIndex: idx,
              totalChunks: chunks.length,
              previousHeadings,
            }),
            schema: DetailedSummaryAiOutputSchema,
            temperature: 0.25,
            maxOutputTokens: 12000,
            allowBestEffortAfterRetry: true,
          });

          modelUsed = result.model;
          providerUsed = result.provider;

          const sanitizedChunk = sanitizeDetailedSummary(
            result.data,
            lecture.title,
            totalSlides
          );
          if (idx === 0) {
            resolvedTitle = sanitizedChunk.title;
            resolvedOverview = sanitizedChunk.overview;
          }
          if (sanitizedChunk.logisticsNote) {
            logisticsNotes.push(sanitizedChunk.logisticsNote);
          }
          for (const sec of sanitizedChunk.sections) {
            mergedSections.push(sec);
            previousHeadings.push(sec.heading);
          }
        }

        const totalWords = mergedSections.reduce(
          (sum, sec) =>
            sum +
            sec.simpleExplanation.split(/\s+/).length +
            sec.keyBullets.join(" ").split(/\s+/).length,
          0
        );

        finalContent = {
          title: resolvedTitle,
          overview:
            resolvedOverview ||
            `Complete exam-focused breakdown across ${mergedSections.length} sections of ${resolvedTitle}.`,
          logisticsNote: Array.from(new Set(logisticsNotes))
            .join(" ")
            .slice(0, 320),
          estimatedReadMinutes: Math.max(
            4,
            Math.min(45, Math.ceil(totalWords / 160))
          ),
          sections: mergedSections,
        };
      } else {
        const payload = serializeSlidesForSummaryPrompt(
          nonBlankSlides,
          "DETAILED"
        );
        const result = await AIHarness.run({
          task: "summary_detailed",
          promptVersion: SUMMARY_DETAILED_PROMPT_VERSION,
          lectureId,
          systemPrompt: SUMMARY_DETAILED_SYSTEM_PROMPT,
          userPrompt: buildDetailedSummaryUserPrompt({
            lectureTitle: lecture.title,
            totalSlides,
            slidesPayload: payload,
          }),
          schema: DetailedSummaryAiOutputSchema,
          temperature: 0.25,
          maxOutputTokens: 12000,
          allowBestEffortAfterRetry: true,
        });

        modelUsed = result.model;
        providerUsed = result.provider;
        finalContent = sanitizeDetailedSummary(
          result.data,
          lecture.title,
          totalSlides
        );
      }

      const saved = await prisma.lectureSummary.upsert({
        where: { lectureId_mode: { lectureId, mode: "DETAILED" } },
        create: {
          lectureId,
          mode: "DETAILED",
          schemaVersion: SUMMARY_SCHEMA_VERSION,
          promptVersion: SUMMARY_DETAILED_PROMPT_VERSION,
          modelUsed,
          providerUsed,
          summaryJson: finalContent as unknown as Prisma.InputJsonValue,
        },
        update: {
          schemaVersion: SUMMARY_SCHEMA_VERSION,
          promptVersion: SUMMARY_DETAILED_PROMPT_VERSION,
          modelUsed,
          providerUsed,
          summaryJson: finalContent as unknown as Prisma.InputJsonValue,
        },
      });

      return {
        mode: "DETAILED",
        summary: finalContent,
        meta: buildSummaryMeta(saved, false, Date.now() - startedAt),
      };
    }

    // FAST mode
    const nonBlankSlides = lecture.slides.filter((s) => !s.isBlank);
    const payload = serializeSlidesForSummaryPrompt(nonBlankSlides, "FAST");
    const result = await AIHarness.run({
      task: "summary_fast",
      promptVersion: SUMMARY_FAST_PROMPT_VERSION,
      lectureId,
      systemPrompt: SUMMARY_FAST_SYSTEM_PROMPT,
      userPrompt: buildFastSummaryUserPrompt({
        lectureTitle: lecture.title,
        totalSlides,
        slidesPayload: payload,
      }),
      schema: FastSummaryAiOutputSchema,
      temperature: 0.2,
      maxOutputTokens: 6144,
      allowBestEffortAfterRetry: true,
    });

    const finalContent = sanitizeFastSummary(result.data, lecture.title);

    const saved = await prisma.lectureSummary.upsert({
      where: { lectureId_mode: { lectureId, mode: "FAST" } },
      create: {
        lectureId,
        mode: "FAST",
        schemaVersion: SUMMARY_SCHEMA_VERSION,
        promptVersion: SUMMARY_FAST_PROMPT_VERSION,
        modelUsed: result.model,
        providerUsed: result.provider,
        summaryJson: finalContent as unknown as Prisma.InputJsonValue,
      },
      update: {
        schemaVersion: SUMMARY_SCHEMA_VERSION,
        promptVersion: SUMMARY_FAST_PROMPT_VERSION,
        modelUsed: result.model,
        providerUsed: result.provider,
        summaryJson: finalContent as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      mode: "FAST",
      summary: finalContent,
      meta: buildSummaryMeta(saved, false, Date.now() - startedAt),
    };
  })();

  inFlightSummaries.set(dedupKey, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightSummaries.delete(dedupKey);
  }
}

// ============================================================================
// 3. REAL PUBLICATION-GRADE SUMMARY PDF GENERATOR (DEMO + REAL LECTURES)
// ============================================================================

async function loadSlideImagesBatched(
  slideKeys: Map<number, string | null>
): Promise<Map<number, string | null>> {
  const entries = Array.from(slideKeys.entries());
  const results = new Map<number, string | null>();
  const batchSize = 5;

  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    const loaded = await Promise.all(
      batch.map(async ([slideNumber, key]) => {
        const uri = await loadSlideImageDataUri(key);
        return [slideNumber, uri] as const;
      })
    );
    for (const [slideNumber, uri] of loaded) {
      results.set(slideNumber, uri);
    }
  }

  return results;
}

function formatSlideRangeLabel(slideNumbers: number[]): string {
  if (slideNumbers.length === 0) return "Slide 1";
  const sorted = Array.from(new Set(slideNumbers)).sort((a, b) => a - b);
  if (sorted.length === 1) return `Slide ${sorted[0]}`;
  const isContiguous = sorted[sorted.length - 1] - sorted[0] === sorted.length - 1;
  if (isContiguous) {
    return `Slides ${sorted[0]}–${sorted[sorted.length - 1]}`;
  }
  return `Slides ${sorted.join(", ")}`;
}

function buildSummaryPdfHtml(params: {
  mode: SummaryModeKey;
  lectureTitle: string;
  totalSlides: number;
  detailed?: DetailedSummaryContent;
  fast?: FastSummaryContent;
  slideImageMap?: Map<number, string | null>;
}): string {
  const katexCss = getKatexPrintCss();
  const modeLabel = params.mode === "DETAILED" ? "Detailed Study Summary" : "3-Min Fast Summary";
  const safeDocTitle = escapeHtml(params.lectureTitle);

  const bodyHtml =
    params.mode === "DETAILED" && params.detailed
      ? buildDetailedPdfBody(params.detailed, params.slideImageMap ?? new Map())
      : params.fast
        ? buildFastPdfBody(params.fast)
        : "";

  const cssTopTitle = params.lectureTitle
    .replace(/\\/g, "\\\\")
    .replace(/"/g, "'")
    .replace(/[\r\n]+/g, " ");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${safeDocTitle} — ${modeLabel}</title>
<style>
${katexCss}

@page {
  size: A4 portrait;
  margin: 14mm 11mm 15mm 11mm;
  @top-left {
    content: "3ALMNY · ${cssTopTitle}";
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7.5pt;
    font-weight: 700;
    color: #57534E;
  }
  @top-right {
    content: "${modeLabel.toUpperCase()}";
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7.5pt;
    font-weight: 700;
    color: #E86F51;
  }
  @bottom-left {
    content: "Generated by 3almny · Exam-Focused Lecture Study Guide";
    font-family: ui-sans-serif, system-ui, sans-serif;
    font-size: 7.5pt;
    color: #78716C;
  }
  @bottom-right {
    content: "Page " counter(page) " of " counter(pages);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7.5pt;
    font-weight: 700;
    color: #18181B;
  }
}

* {
  box-sizing: border-box;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}

body {
  margin: 0;
  padding: 0;
  background: #FAF6EE;
  color: #18181B;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  font-size: 9.8pt;
  line-height: 1.5;
}

.hero-header {
  background: #18181B;
  color: #FAF6EE;
  border: 2px solid #18181B;
  border-radius: 12px;
  padding: 14px 18px;
  margin-bottom: 12px;
  box-shadow: 4px 4px 0 #E86F51;
  break-inside: avoid;
  page-break-inside: avoid;
}

.hero-kicker {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}

.pill {
  display: inline-block;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 7.5pt;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  padding: 2.5px 8px;
  border-radius: 999px;
  border: 1.5px solid #18181B;
}

.pill-coral { background: #E86F51; color: #FFFDF8; }
.pill-butter { background: #F4D37B; color: #18181B; }
.pill-sage { background: #B8E0A8; color: #18181B; }
.pill-lavender { background: #DDD6FE; color: #18181B; }
.pill-ink { background: #18181B; color: #FAF6EE; }

.hero-title {
  margin: 0 0 6px 0;
  font-size: 17pt;
  font-weight: 800;
  line-height: 1.2;
  color: #FFFDF8;
}

.hero-overview {
  margin: 0;
  font-size: 9.2pt;
  color: #E7E5E4;
  line-height: 1.45;
}

.logistics-box {
  background: #FEF6DF;
  border: 1.5px solid #18181B;
  border-left: 5px solid #F4D37B;
  border-radius: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
  font-size: 8.8pt;
  break-inside: avoid;
  page-break-inside: avoid;
}

.logistics-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 7.5pt;
  font-weight: 800;
  text-transform: uppercase;
  color: #18181B;
  margin-right: 6px;
}

.section-card {
  background: #FFFDF8;
  border: 1.8px solid #18181B;
  border-radius: 11px;
  padding: 13px 15px;
  margin-bottom: 12px;
  box-shadow: 3px 3px 0 #18181B;
  break-inside: avoid;
  page-break-inside: avoid;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 10px;
  border-bottom: 1.5px solid #E7E5E4;
  padding-bottom: 7px;
  margin-bottom: 9px;
}

.section-heading {
  margin: 0;
  font-size: 12.2pt;
  font-weight: 800;
  color: #18181B;
  line-height: 1.25;
}

.section-num {
  color: #E86F51;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  margin-right: 5px;
}

.slide-figure {
  margin: 0 0 10px 0;
  background: #FAF6EE;
  border: 1.5px solid #18181B;
  border-radius: 8px;
  padding: 6px;
  text-align: center;
  break-inside: avoid;
  page-break-inside: avoid;
}

.slide-figure img {
  display: block;
  margin: 0 auto;
  max-width: 100%;
  max-height: 76mm;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 5px;
  border: 1px solid #D6D3D1;
  background: #FFFFFF;
}

.slide-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 36mm;
  background: #FAF6EE;
  border: 1.5px dashed #78716C;
  border-radius: 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 9.5pt;
  font-weight: 700;
  color: #57534E;
}

.slide-caption {
  margin-top: 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 7.5pt;
  font-weight: 700;
  color: #57534E;
  text-align: left;
}

.explanation {
  margin: 0 0 9px 0;
  font-size: 9.6pt;
  color: #292524;
  line-height: 1.52;
}

.diagram-box {
  background: #F3F0FF;
  border: 1.5px solid #18181B;
  border-left: 4px solid #7C3AED;
  border-radius: 7px;
  padding: 7px 10px;
  margin-bottom: 9px;
  font-size: 9pt;
  color: #18181B;
  break-inside: avoid;
  page-break-inside: avoid;
}

.diagram-title {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 7.4pt;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #5B21B6;
  margin-bottom: 3px;
}

.bullets-list {
  margin: 0 0 9px 0;
  padding-left: 16px;
}

.bullets-list li {
  margin-bottom: 4px;
  color: #18181B;
  font-size: 9.3pt;
}

.eq-group {
  margin: 7px 0 9px 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.eq-box {
  background: #FEF6DF;
  border: 1.5px solid #18181B;
  border-radius: 7px;
  padding: 6px 10px;
  text-align: center;
  overflow-x: hidden;
  break-inside: avoid;
  page-break-inside: avoid;
}

.eq-box .katex-display {
  margin: 0 !important;
}

.inline-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 8.6pt;
  background: #F5F0E6;
  border: 1px solid #D6D3D1;
  border-radius: 4px;
  padding: 0.5px 4px;
}

.exam-tip {
  background: #FDECE7;
  border: 1.5px solid #18181B;
  border-left: 4.5px solid #E86F51;
  border-radius: 7px;
  padding: 7px 10px;
  font-size: 9pt;
  color: #18181B;
  break-inside: avoid;
  page-break-inside: avoid;
}

.exam-tip-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 7.4pt;
  font-weight: 800;
  text-transform: uppercase;
  color: #C2410C;
  margin-right: 6px;
}

/* Fast Summary specific styling */
.fast-card {
  background: #FFFDF8;
  border: 1.8px solid #18181B;
  border-radius: 10px;
  padding: 10px 13px;
  margin-bottom: 9px;
  box-shadow: 2.5px 2.5px 0 #18181B;
  break-inside: avoid;
  page-break-inside: avoid;
}

.fast-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.fast-title {
  margin: 0;
  font-size: 11pt;
  font-weight: 800;
  color: #18181B;
}

.fast-signal {
  margin-top: 6px;
  padding: 5px 8px;
  background: #EDF7E8;
  border: 1px solid #18181B;
  border-radius: 6px;
  font-size: 8.6pt;
  font-weight: 600;
}

.empty-notice {
  background: #FFFDF8;
  border: 1.5px solid #18181B;
  border-radius: 10px;
  padding: 14px;
  font-size: 9.5pt;
  color: #57534E;
}
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function buildDetailedPdfBody(
  summary: DetailedSummaryContent,
  slideImageMap: Map<number, string | null>
): string {
  const sectionsHtml =
    summary.sections.length === 0
      ? `<div class="empty-notice">No academic study sections were found in this document. Review the logistics note above for administrative details.</div>`
      : summary.sections
          .map((sec, idx) => {
            const imgUri = slideImageMap.get(sec.primaryImageSlide) ?? null;
            const slideBadge = formatSlideRangeLabel(sec.slideNumbers);

            const imageBlock = imgUri
              ? `<figure class="slide-figure">
                   <img src="${imgUri}" alt="Slide ${sec.primaryImageSlide}" />
                   <figcaption class="slide-caption">ORIGINAL LECTURE SLIDE ${sec.primaryImageSlide} · REFERENCED IN ${escapeHtml(slideBadge.toUpperCase())}</figcaption>
                 </figure>`
              : `<figure class="slide-figure">
                   <div class="slide-placeholder">Slide ${sec.primaryImageSlide} Preview</div>
                   <figcaption class="slide-caption">ORIGINAL LECTURE SLIDE ${sec.primaryImageSlide}</figcaption>
                 </figure>`;

            const diagramBlock = sec.diagramWalkthrough
              ? `<div class="diagram-box">
                   <div class="diagram-title">Diagram Walkthrough · Slide ${sec.primaryImageSlide}</div>
                   <div>${renderRichTextHtml(sec.diagramWalkthrough)}</div>
                 </div>`
              : "";

            const bulletsHtml =
              sec.keyBullets.length > 0
                ? `<ul class="bullets-list">${sec.keyBullets
                    .map((b) => `<li>${renderRichTextHtml(b)}</li>`)
                    .join("")}</ul>`
                : "";

            const eqsHtml =
              sec.equationsLatex.length > 0
                ? `<div class="eq-group">${sec.equationsLatex
                    .map((eq) => renderLatexBlockHtml(eq))
                    .join("")}</div>`
                : "";

            const examTipHtml = sec.examTip
              ? `<div class="exam-tip"><span class="exam-tip-label">Exam Tip</span>${renderRichTextHtml(sec.examTip)}</div>`
              : "";

            return `<article class="section-card">
              <div class="section-head">
                <h2 class="section-heading"><span class="section-num">${String(idx + 1).padStart(2, "0")}</span>${escapeHtml(sec.heading)}</h2>
                <span class="pill pill-butter">${escapeHtml(slideBadge)}</span>
              </div>
              ${imageBlock}
              <p class="explanation">${renderRichTextHtml(sec.simpleExplanation)}</p>
              ${diagramBlock}
              ${bulletsHtml}
              ${eqsHtml}
              ${examTipHtml}
            </article>`;
          })
          .join("\n");

  const logisticsHtml = summary.logisticsNote
    ? `<div class="logistics-box"><span class="logistics-label">Course Logistics</span>${renderRichTextHtml(summary.logisticsNote)}</div>`
    : "";

  return `
    <header class="hero-header">
      <div class="hero-kicker">
        <span class="pill pill-coral">Detailed Study Summary</span>
        <span class="pill pill-butter">~${summary.estimatedReadMinutes} min read · ${summary.sections.length} sections</span>
      </div>
      <h1 class="hero-title">${escapeHtml(summary.title)}</h1>
      <p class="hero-overview">${renderRichTextHtml(summary.overview)}</p>
    </header>
    ${logisticsHtml}
    ${sectionsHtml}
  `;
}

function buildFastPdfBody(summary: FastSummaryContent): string {
  const logisticsHtml = summary.logisticsNote
    ? `<div class="logistics-box"><span class="logistics-label">Logistics</span>${renderRichTextHtml(summary.logisticsNote)}</div>`
    : "";

  const topicsHtml =
    summary.topics.length === 0
      ? `<div class="empty-notice">No academic study topics were extracted from this document.</div>`
      : summary.topics
          .map((topic) => {
            const bullets = topic.takeaways
              .map((t) => `<li>${renderRichTextHtml(t)}</li>`)
              .join("");
            const eqs =
              topic.equationsLatex.length > 0
                ? `<div class="eq-group">${topic.equationsLatex
                    .map((eq) => renderLatexBlockHtml(eq))
                    .join("")}</div>`
                : "";
            const signal = topic.examSignal
              ? `<div class="fast-signal"><strong>Exam Signal:</strong> ${renderRichTextHtml(topic.examSignal)}</div>`
              : "";

            return `<article class="fast-card">
              <div class="fast-head">
                <h2 class="fast-title"><span class="section-num">${String(topic.topicNumber).padStart(2, "0")}</span>${escapeHtml(topic.headline)}</h2>
                <span class="pill pill-lavender">${escapeHtml(topic.slideRange)}</span>
              </div>
              <ul class="bullets-list">${bullets}</ul>
              ${eqs}
              ${signal}
            </article>`;
          })
          .join("\n");

  return `
    <header class="hero-header">
      <div class="hero-kicker">
        <span class="pill pill-sage">3-Minute Fast Summary</span>
        <span class="pill pill-butter">~${summary.estimatedReadMinutes} min scan · ${summary.topics.length} topics</span>
      </div>
      <h1 class="hero-title">${escapeHtml(summary.title)}</h1>
      <p class="hero-overview">Rapid pre-exam review sheet — headlines, crisp takeaways, key formulas, and exam signals.</p>
    </header>
    ${logisticsHtml}
    ${topicsHtml}
  `;
}

export async function renderSummaryPdfBuffer(params: {
  lectureId: string;
  userId?: string;
  mode: SummaryModeKey;
}): Promise<{ buffer: Buffer; filename: string }> {
  const { lectureId, userId, mode } = params;

  // Demo lecture path (public, SVG slide previews)
  if (isDemoLectureId(lectureId)) {
    const demoState = getDemoSummaryState(lectureId);
    const demoDetail = getDemoLectureDetail(lectureId);
    if (!demoState || !demoDetail) {
      throw new NotFoundError("Demo lecture summary not found.");
    }

    const lectureTitle = demoDetail.lecture.title;
    const totalSlides = demoDetail.lecture.totalSlides;
    const slideImageMap = new Map<number, string | null>();

    if (mode === "DETAILED" && demoState.detailed) {
      const demoSlidesByNum = new Map(
        demoDetail.slides.map((s) => [s.slideNumber, s])
      );
      for (const sec of demoState.detailed.summary.sections) {
        const matched = demoSlidesByNum.get(sec.primaryImageSlide);
        const svgBody = matched
          ? `${matched.rawText}\n${matched.diagramDescription}`
          : `${sec.keyBullets.slice(0, 4).join("\n")}`;
        slideImageMap.set(
          sec.primaryImageSlide,
          buildDemoSlideSvgDataUri({
            slideNumber: sec.primaryImageSlide,
            title: sec.heading,
            body: svgBody,
          })
        );
      }
    }

    const html = buildSummaryPdfHtml({
      mode,
      lectureTitle,
      totalSlides,
      detailed: demoState.detailed?.summary,
      fast: demoState.fast?.summary,
      slideImageMap,
    });

    const buffer = await renderHtmlToPdfBuffer(html, {
      marginTopMm: 14,
      marginBottomMm: 15,
      marginLeftMm: 11,
      marginRightMm: 11,
    });
    const filename = `${slugifyFilename(lectureTitle)}-${mode.toLowerCase()}-summary.pdf`;
    return { buffer, filename };
  }

  // Real authenticated lecture path
  if (!userId) {
    throw new UnauthorizedError("Please sign in to download this summary PDF.");
  }

  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: {
      id: true,
      title: true,
      totalSlides: true,
      slides: {
        select: {
          slideNumber: true,
          r2ImageKey: true,
        },
      },
    },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const cached = await prisma.lectureSummary.findUnique({
    where: { lectureId_mode: { lectureId, mode } },
  });

  if (!cached) {
    throw new NotFoundError(
      "Please generate this summary first before downloading the PDF."
    );
  }

  const slideImageMap = new Map<number, string | null>();
  let detailed: DetailedSummaryContent | undefined;
  let fast: FastSummaryContent | undefined;

  if (mode === "DETAILED") {
    detailed = cached.summaryJson as unknown as DetailedSummaryContent;
    const r2KeyBySlide = new Map(
      lecture.slides.map((s) => [s.slideNumber, s.r2ImageKey])
    );
    const neededSlides = new Map<number, string | null>();
    for (const sec of detailed.sections) {
      if (!neededSlides.has(sec.primaryImageSlide)) {
        neededSlides.set(
          sec.primaryImageSlide,
          r2KeyBySlide.get(sec.primaryImageSlide) ?? null
        );
      }
    }
    const loaded = await loadSlideImagesBatched(neededSlides);
    for (const [num, uri] of loaded.entries()) {
      slideImageMap.set(num, uri);
    }
  } else {
    fast = cached.summaryJson as unknown as FastSummaryContent;
  }

  const html = buildSummaryPdfHtml({
    mode,
    lectureTitle: lecture.title,
    totalSlides: lecture.totalSlides,
    detailed,
    fast,
    slideImageMap,
  });

  const buffer = await renderHtmlToPdfBuffer(html, {
    marginTopMm: 14,
    marginBottomMm: 15,
    marginLeftMm: 11,
    marginRightMm: 11,
  });
  const filename = `${slugifyFilename(lecture.title)}-${mode.toLowerCase()}-summary.pdf`;
  return { buffer, filename };
}
