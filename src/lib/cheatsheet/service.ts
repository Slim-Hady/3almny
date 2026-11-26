import type { Prisma } from "@/generated/prisma/client";
import { AIHarness } from "@/lib/ai/harness";
import { recordAiTelemetryNonBlocking } from "@/lib/ai/telemetry";
import {
  buildCheatSheetUserPrompt,
  CHEAT_SHEET_SYSTEM_PROMPT,
} from "@/lib/cheatsheet/prompts";
import {
  CheatSheetAiOutputSchema,
  type CheatSheetAiOutput,
} from "@/lib/cheatsheet/schema";
import {
  CHEAT_SHEET_CATEGORY_META,
  CHEAT_SHEET_PROMPT_VERSION,
  CHEAT_SHEET_SCHEMA_VERSION,
  type CheatSheetCard,
  type CheatSheetContent,
  type CheatSheetMeta,
  type GenerateCheatSheetResponse,
  type GetCheatSheetResponse,
} from "@/lib/cheatsheet/types";
import { prisma } from "@/lib/db";
import { getDemoCheatSheetResponse } from "@/lib/demo/demo-learn-tools";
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
  escapeHtml,
  getKatexPrintCss,
  renderHtmlToPdfBuffer,
  renderLatexBlockHtml,
  renderRichTextHtml,
  slugifyFilename,
} from "@/lib/pdf/render-pdf";

const inFlightCheatSheets = new Map<string, Promise<GenerateCheatSheetResponse>>();

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function buildCheatSheetMeta(
  record: {
    schemaVersion: string;
    promptVersion: string;
    modelUsed: string;
    providerUsed: string;
    cardCount: number;
    updatedAt: Date;
  },
  cached: boolean,
  latencyMs?: number
): CheatSheetMeta {
  return {
    cached,
    schemaVersion: record.schemaVersion,
    promptVersion: record.promptVersion,
    modelUsed: record.modelUsed,
    providerUsed: record.providerUsed,
    cardCount: record.cardCount,
    ...(latencyMs !== undefined ? { latencyMs } : {}),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function trimToMaxWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return text.trim();
  return `${words.slice(0, maxWords).join(" ")}…`;
}

function sanitizeCheatSheet(
  raw: CheatSheetAiOutput,
  fallbackTitle: string
): CheatSheetContent {
  const seenIds = new Set<string>();

  const cards: CheatSheetCard[] = raw.cards.slice(0, 12).map((card, idx) => {
    const baseId =
      card.id?.trim().replace(/[^a-zA-Z0-9_-]/g, "") || `card_${idx + 1}`;
    const id = seenIds.has(baseId) ? `${baseId}_${idx + 1}` : baseId;
    seenIds.add(id);

    const bullets = (card.bullets ?? [])
      .map((b) => trimToMaxWords(b, 26))
      .filter(Boolean)
      .slice(0, 5);

    const equationsLatex = (card.equationsLatex ?? [])
      .map((eq) => eq.trim())
      .filter(Boolean)
      .slice(0, 4);

    const comparison =
      card.comparison && card.comparison.rows.length > 0
        ? {
            leftLabel: card.comparison.leftLabel.trim().slice(0, 32),
            rightLabel: card.comparison.rightLabel.trim().slice(0, 32),
            rows: card.comparison.rows.slice(0, 5).map((r) => ({
              aspect: r.aspect.trim().slice(0, 32),
              left: r.left.trim().slice(0, 64),
              right: r.right.trim().slice(0, 64),
            })),
          }
        : undefined;

    return {
      id,
      category: card.category,
      title: trimToMaxWords(card.title, 9),
      slideRef: card.slideRef.trim().slice(0, 32) || "Slides",
      bullets:
        bullets.length > 0 || comparison || equationsLatex.length > 0
          ? bullets
          : [card.title.trim()],
      equationsLatex,
      ...(comparison ? { comparison } : {}),
    };
  });

  const checklist = (raw.quickChecklist ?? [])
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);

  return {
    title: raw.title.trim() || fallbackTitle,
    subtitle:
      raw.subtitle?.trim() || "Key Formulas, Steps, Comparisons & Exam Traps",
    cards,
    quickChecklist:
      checklist.length > 0
        ? checklist
        : [
            "Review every Butter Yellow formula card and verify variable units/signs.",
            "Double-check the Terracotta Coral Exam Trap cards before solving practice problems.",
          ],
  };
}

// ============================================================================
// 1. GET CHEAT SHEET ($0, ZERO AI CALLS)
// ============================================================================

export async function getCheatSheet(
  lectureId: string,
  userId: string
): Promise<GetCheatSheetResponse> {
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const existing = await prisma.lectureCheatSheet.findUnique({
    where: { lectureId },
  });

  if (!existing) {
    return {
      status: "not_generated",
      lectureId,
    };
  }

  return {
    status: "ready",
    lectureId,
    cheatSheet: existing.cheatSheetJson as unknown as CheatSheetContent,
    meta: buildCheatSheetMeta(existing, true),
  };
}

// ============================================================================
// 2. GENERATE LECTURE CHEAT SHEET (DB CACHE + DEDUP + LOGISTICS PRE-STRIP)
// ============================================================================

export async function generateLectureCheatSheet(
  lectureId: string,
  userId: string,
  forceRegenerate = false
): Promise<GenerateCheatSheetResponse> {
  const startedAt = Date.now();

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
            equationsLatex: true,
            tablesMarkdown: true,
            diagramDescription: true,
          },
        },
      },
    }),
    prisma.lectureCheatSheet.findUnique({
      where: { lectureId },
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

  if (existing && !forceRegenerate) {
    recordAiTelemetryNonBlocking({
      lectureId,
      task: "cheat_sheet",
      promptVersion: existing.promptVersion,
      model: existing.modelUsed,
      provider: existing.providerUsed,
      cacheHit: true,
      retries: 0,
      latencyMs: Date.now() - startedAt,
      success: true,
    });

    return {
      status: "ready",
      lectureId,
      cheatSheet: existing.cheatSheetJson as unknown as CheatSheetContent,
      meta: buildCheatSheetMeta(existing, true, Date.now() - startedAt),
    };
  }

  if (!forceRegenerate) {
    const inFlight = inFlightCheatSheets.get(lectureId);
    if (inFlight) {
      return inFlight;
    }
  }

  const totalSlides = Math.max(lecture.totalSlides, lecture.slides.length, 1);

  const runPromise = (async (): Promise<GenerateCheatSheetResponse> => {
    // Pre-strip logistics & blank slides strictly before AI prompt construction
    const studySlides = lecture.slides.filter(
      (s) => !s.isBlank && s.slideCategory === "study_content"
    );

    // Graceful handling for all-logistics PDFs
    if (studySlides.length === 0) {
      const fallbackSheet: CheatSheetContent = {
        title: lecture.title,
        subtitle: "Course Logistics Overview",
        cards: [
          {
            id: "logistics_overview",
            category: "definition",
            title: "Course Logistics Document",
            slideRef: `Slides 1–${totalSlides}`,
            bullets: [
              "No core academic concept or formula slides were detected in this PDF.",
              "Review your course syllabus slides for exam dates, weights, and office hours.",
            ],
            equationsLatex: [],
          },
          {
            id: "logistics_tip",
            category: "exam_trap",
            title: "Check Upcoming Deadlines",
            slideRef: "All Slides",
            bullets: [
              "Upload a content-heavy lecture deck to generate colorful formula and comparison cards.",
            ],
            equationsLatex: [],
          },
        ],
        quickChecklist: [
          "Verify midterm/final dates and submission policies from the syllabus slides.",
        ],
      };

      const saved = await prisma.lectureCheatSheet.upsert({
        where: { lectureId },
        create: {
          lectureId,
          schemaVersion: CHEAT_SHEET_SCHEMA_VERSION,
          promptVersion: CHEAT_SHEET_PROMPT_VERSION,
          modelUsed: "deterministic-logistics-guard",
          providerUsed: "system",
          cardCount: fallbackSheet.cards.length,
          cheatSheetJson: fallbackSheet as unknown as Prisma.InputJsonValue,
        },
        update: {
          schemaVersion: CHEAT_SHEET_SCHEMA_VERSION,
          promptVersion: CHEAT_SHEET_PROMPT_VERSION,
          modelUsed: "deterministic-logistics-guard",
          providerUsed: "system",
          cardCount: fallbackSheet.cards.length,
          cheatSheetJson: fallbackSheet as unknown as Prisma.InputJsonValue,
        },
      });

      return {
        status: "ready",
        lectureId,
        cheatSheet: fallbackSheet,
        meta: buildCheatSheetMeta(saved, false, Date.now() - startedAt),
      };
    }

    // Cap per-slide payload gracefully for very large decks
    const maxCharsPerSlide = studySlides.length > 45 ? 420 : 750;
    const slidesPayload = studySlides.map((s) => {
      const eqs = toStringArray(s.equationsLatex).slice(0, 6);
      const tables = toStringArray(s.tablesMarkdown).slice(0, 2);
      return {
        slideNumber: s.slideNumber,
        text: s.rawText.trim().slice(0, maxCharsPerSlide),
        ...(eqs.length > 0 ? { equationsLatex: eqs } : {}),
        ...(tables.length > 0 ? { tablesMarkdown: tables } : {}),
        ...(s.diagramDescription.trim()
          ? { diagramDescription: s.diagramDescription.trim().slice(0, 350) }
          : {}),
      };
    });

    const result = await AIHarness.run({
      task: "cheat_sheet",
      promptVersion: CHEAT_SHEET_PROMPT_VERSION,
      lectureId,
      systemPrompt: CHEAT_SHEET_SYSTEM_PROMPT,
      userPrompt: buildCheatSheetUserPrompt({
        lectureTitle: lecture.title,
        totalSlides,
        slidesPayload,
      }),
      schema: CheatSheetAiOutputSchema,
      temperature: 0.2,
      maxOutputTokens: 5000,
      allowBestEffortAfterRetry: true,
    });

    const content = sanitizeCheatSheet(result.data, lecture.title);

    const saved = await prisma.lectureCheatSheet.upsert({
      where: { lectureId },
      create: {
        lectureId,
        schemaVersion: CHEAT_SHEET_SCHEMA_VERSION,
        promptVersion: CHEAT_SHEET_PROMPT_VERSION,
        modelUsed: result.model,
        providerUsed: result.provider,
        cardCount: content.cards.length,
        cheatSheetJson: content as unknown as Prisma.InputJsonValue,
      },
      update: {
        schemaVersion: CHEAT_SHEET_SCHEMA_VERSION,
        promptVersion: CHEAT_SHEET_PROMPT_VERSION,
        modelUsed: result.model,
        providerUsed: result.provider,
        cardCount: content.cards.length,
        cheatSheetJson: content as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      status: "ready",
      lectureId,
      cheatSheet: content,
      meta: buildCheatSheetMeta(saved, false, Date.now() - startedAt),
    };
  })();

  inFlightCheatSheets.set(lectureId, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightCheatSheets.delete(lectureId);
  }
}

// ============================================================================
// 3. COLORFUL 2-COLUMN A4 NEO-BRUTALIST CHEAT SHEET PDF (REAL + DEMO)
// ============================================================================

function renderCheatSheetCardHtml(card: CheatSheetCard): string {
  const theme = CHEAT_SHEET_CATEGORY_META[card.category];

  const bulletsHtml =
    card.bullets.length > 0
      ? `<ul class="card-bullets">${card.bullets
          .map((b) => `<li>${renderRichTextHtml(b)}</li>`)
          .join("")}</ul>`
      : "";

  const eqsHtml =
    card.equationsLatex.length > 0
      ? `<div class="card-eqs">${card.equationsLatex
          .map((eq) => renderLatexBlockHtml(eq))
          .join("")}</div>`
      : "";

  const comparisonHtml =
    card.comparison && card.comparison.rows.length > 0
      ? `<table class="cmp-table">
          <thead>
            <tr>
              <th>Aspect</th>
              <th>${renderRichTextHtml(card.comparison.leftLabel)}</th>
              <th>${renderRichTextHtml(card.comparison.rightLabel)}</th>
            </tr>
          </thead>
          <tbody>
            ${card.comparison.rows
              .map(
                (row) => `<tr>
                  <td class="cmp-aspect">${renderRichTextHtml(row.aspect)}</td>
                  <td>${renderRichTextHtml(row.left)}</td>
                  <td>${renderRichTextHtml(row.right)}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>`
      : "";

  return `<article class="cs-card" style="background:${theme.bgHex}; border-top: 4px solid ${theme.accentHex};">
    <div class="cs-card-head">
      <span class="cs-badge" style="background:${theme.badgeBgHex}; color:${theme.badgeTextHex};">${escapeHtml(theme.shortLabel)}</span>
      <span class="cs-ref">${escapeHtml(card.slideRef)}</span>
    </div>
    <h2 class="cs-card-title">${renderRichTextHtml(card.title)}</h2>
    ${bulletsHtml}
    ${eqsHtml}
    ${comparisonHtml}
  </article>`;
}

function buildCheatSheetPdfHtml(cheatSheet: CheatSheetContent): string {
  const katexCss = getKatexPrintCss();
  const safeTitle = escapeHtml(cheatSheet.title);
  const cssFooterTitle = cheatSheet.title
    .replace(/\\/g, "\\\\")
    .replace(/"/g, "'")
    .replace(/[\r\n]+/g, " ");

  const legendItems = (
    Object.keys(CHEAT_SHEET_CATEGORY_META) as Array<
      keyof typeof CHEAT_SHEET_CATEGORY_META
    >
  )
    .map((key) => {
      const m = CHEAT_SHEET_CATEGORY_META[key];
      return `<span class="legend-chip" style="background:${m.badgeBgHex}; color:${m.badgeTextHex};">${escapeHtml(m.label)}</span>`;
    })
    .join("");

  const cardsHtml = cheatSheet.cards.map(renderCheatSheetCardHtml).join("\n");

  const checklistHtml =
    cheatSheet.quickChecklist.length > 0
      ? `<section class="checklist-box">
           <div class="checklist-head">
             <span class="cs-badge" style="background:#F4D37B; color:#18181B;">Night-Before Exam Checklist</span>
             <span class="checklist-count">${cheatSheet.quickChecklist.length} rapid self-checks</span>
           </div>
           <div class="checklist-grid">
             ${cheatSheet.quickChecklist
               .map(
                 (item) => `<div class="checklist-item">
                   <span class="chk-box">☐</span>
                   <span>${renderRichTextHtml(item)}</span>
                 </div>`
               )
               .join("")}
           </div>
         </section>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${safeTitle} — Colorful Cheat Sheet</title>
<style>
${katexCss}

@page {
  size: A4 portrait;
  margin: 9mm 9mm 11mm 9mm;
  @bottom-left {
    content: "3ALMNY COLORFUL CHEAT SHEET · ${cssFooterTitle}";
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 6.8pt;
    font-weight: 700;
    color: #57534E;
  }
  @bottom-right {
    content: "Page " counter(page) " of " counter(pages);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 6.8pt;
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
  font-size: 8.3pt;
  line-height: 1.38;
}

.masthead {
  background: #18181B;
  color: #FAF6EE;
  border: 2px solid #18181B;
  border-radius: 10px;
  padding: 10px 14px;
  margin-bottom: 8px;
  box-shadow: 3.5px 3.5px 0 #E86F51;
  break-inside: avoid;
  page-break-inside: avoid;
}

.masthead-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
}

.masthead-title {
  margin: 0;
  font-size: 13.5pt;
  font-weight: 800;
  color: #FFFDF8;
  line-height: 1.15;
}

.masthead-sub {
  margin: 3px 0 7px 0;
  font-size: 8pt;
  color: #D6D3D1;
}

.masthead-brand {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 7.2pt;
  font-weight: 800;
  letter-spacing: 0.06em;
  background: #E86F51;
  color: #FFFDF8;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
}

.legend-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.legend-chip {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 6.5pt;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  padding: 2px 6px;
  border-radius: 999px;
  border: 1px solid #FAF6EE;
}

.cards-columns {
  column-count: 2;
  column-gap: 4.5mm;
  column-fill: balance;
}

.cs-card {
  display: inline-block;
  width: 100%;
  margin: 0 0 4.5mm 0;
  padding: 8px 10px;
  border: 1.6px solid #18181B;
  border-radius: 9px;
  box-shadow: 2.5px 2.5px 0 #18181B;
  break-inside: avoid;
  page-break-inside: avoid;
}

.cs-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}

.cs-badge {
  display: inline-block;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 6.6pt;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 1.5px 6px;
  border-radius: 999px;
  border: 1.2px solid #18181B;
}

.cs-ref {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 6.8pt;
  font-weight: 700;
  color: #57534E;
}

.cs-card-title {
  margin: 0 0 5px 0;
  font-size: 9.6pt;
  font-weight: 800;
  color: #18181B;
  line-height: 1.22;
}

.card-bullets {
  margin: 0 0 4px 0;
  padding-left: 14px;
}

.card-bullets li {
  margin-bottom: 2.8px;
  font-size: 8.1pt;
  color: #18181B;
}

.card-eqs {
  margin-top: 4px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.eq-box {
  background: rgba(255, 253, 248, 0.85);
  border: 1.2px solid #18181B;
  border-radius: 6px;
  padding: 4px 6px;
  text-align: center;
  overflow: hidden;
}

.eq-box .katex {
  font-size: 0.92em !important;
}

.eq-box .katex-display {
  margin: 0 !important;
}

.inline-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 7.6pt;
  background: rgba(24, 24, 27, 0.07);
  border-radius: 3px;
  padding: 0.5px 3px;
}

.cmp-table {
  width: 100%;
  border-collapse: collapse;
  margin-top: 5px;
  font-size: 7.5pt;
  border: 1.2px solid #18181B;
  background: #FFFDF8;
}

.cmp-table th {
  background: #18181B;
  color: #FAF6EE;
  text-align: left;
  padding: 3.5px 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 6.9pt;
  font-weight: 700;
  border: 1px solid #18181B;
}

.cmp-table td {
  padding: 3.5px 5px;
  border: 1px solid #D6D3D1;
  vertical-align: top;
}

.cmp-table tbody tr:nth-child(even) {
  background: #FAF6EE;
}

.cmp-aspect {
  font-weight: 700;
  color: #18181B;
  white-space: nowrap;
}

.checklist-box {
  margin-top: 4px;
  background: #FFFDF8;
  border: 1.6px solid #18181B;
  border-radius: 9px;
  padding: 8px 10px;
  box-shadow: 2.5px 2.5px 0 #18181B;
  break-inside: avoid;
  page-break-inside: avoid;
}

.checklist-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 5px;
}

.checklist-count {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 6.8pt;
  font-weight: 700;
  color: #57534E;
}

.checklist-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 10px;
}

.checklist-item {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  font-size: 7.9pt;
  color: #18181B;
}

.chk-box {
  font-size: 8.5pt;
  line-height: 1.2;
  color: #E86F51;
  font-weight: 800;
}
</style>
</head>
<body>
  <header class="masthead">
    <div class="masthead-top">
      <h1 class="masthead-title">${safeTitle}</h1>
      <span class="masthead-brand">3ALMNY CHEAT SHEET</span>
    </div>
    <p class="masthead-sub">${escapeHtml(cheatSheet.subtitle)}</p>
    <div class="legend-row">${legendItems}</div>
  </header>

  <main class="cards-columns">
    ${cardsHtml}
  </main>

  ${checklistHtml}
</body>
</html>`;
}

export async function renderCheatSheetPdfBuffer(params: {
  lectureId: string;
  userId?: string;
}): Promise<{ buffer: Buffer; filename: string }> {
  const { lectureId, userId } = params;

  if (isDemoLectureId(lectureId)) {
    const demoRes = getDemoCheatSheetResponse(lectureId);
    const demoDetail = getDemoLectureDetail(lectureId);
    if (!demoRes || demoRes.status !== "ready" || !demoDetail) {
      throw new NotFoundError("Demo cheat sheet not found.");
    }

    const html = buildCheatSheetPdfHtml(demoRes.cheatSheet);
    const buffer = await renderHtmlToPdfBuffer(html, {
      marginTopMm: 9,
      marginBottomMm: 11,
      marginLeftMm: 9,
      marginRightMm: 9,
    });
    const filename = `${slugifyFilename(demoDetail.lecture.title)}-cheat-sheet.pdf`;
    return { buffer, filename };
  }

  if (!userId) {
    throw new UnauthorizedError("Please sign in to download this cheat sheet PDF.");
  }

  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true, title: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const cached = await prisma.lectureCheatSheet.findUnique({
    where: { lectureId },
  });

  if (!cached) {
    throw new NotFoundError(
      "Please generate your cheat sheet first before downloading the PDF."
    );
  }

  const cheatSheet = cached.cheatSheetJson as unknown as CheatSheetContent;
  const html = buildCheatSheetPdfHtml(cheatSheet);
  const buffer = await renderHtmlToPdfBuffer(html, {
    marginTopMm: 9,
    marginBottomMm: 11,
    marginLeftMm: 9,
    marginRightMm: 9,
  });
  const filename = `${slugifyFilename(lecture.title)}-cheat-sheet.pdf`;
  return { buffer, filename };
}
