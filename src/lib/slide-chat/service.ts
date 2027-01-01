import type { Prisma } from "@/generated/prisma/client";
import { AIHarness } from "@/lib/ai/harness";
import type { AiInlineImage } from "@/lib/ai/types";
import { prisma } from "@/lib/db";
import { AppError, ConflictError, NotFoundError } from "@/lib/errors";
import {
  buildSlideChatUserPrompt,
  SLIDE_CHAT_SYSTEM_PROMPT,
  type RecentChatTurn,
  type SlideChatPromptSlideSnippet,
} from "@/lib/slide-chat/prompts";
import { SlideChatAiOutputSchema } from "@/lib/slide-chat/schema";
import {
  SLIDE_CHAT_MAX_HIGHLIGHT_CHARS,
  SLIDE_CHAT_PROMPT_VERSION,
  type ClearSlideChatResponse,
  type GetSlideChatResponse,
  type SendSlideChatRequest,
  type SendSlideChatResponse,
  type SlideChatMessageDto,
  type SlideChatScope,
} from "@/lib/slide-chat/types";
import { getBufferFromR2, getR2ConfigStatus } from "@/lib/storage/r2";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_MESSAGES = 20;

const globalForRateLimit = globalThis as unknown as {
  slideChatRateBuckets?: Map<string, number[]>;
};

const rateLimitBuckets =
  globalForRateLimit.slideChatRateBuckets ?? new Map<string, number[]>();
globalForRateLimit.slideChatRateBuckets = rateLimitBuckets;

function enforceSlideChatRateLimit(userId: string): void {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const existing = rateLimitBuckets.get(userId) ?? [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= RATE_LIMIT_MAX_MESSAGES) {
    rateLimitBuckets.set(userId, recent);
    throw new AppError({
      code: "RATE_LIMITED",
      status: 429,
      message:
        "You've reached the limit of 20 chat messages per minute. Please pause a few seconds and try again.",
    });
  }

  recent.push(now);
  rateLimitBuckets.set(userId, recent);
}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function parseNumberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b);
}

function serializeChatMessage(row: {
  id: string;
  role: string;
  content: string;
  activeSlideNumber: number;
  highlightedText: string | null;
  citedSlides: unknown;
  scope: string;
  modelUsed: string | null;
  createdAt: Date;
}): SlideChatMessageDto {
  return {
    id: row.id,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    activeSlideNumber: row.activeSlideNumber,
    highlightedText: row.highlightedText,
    citedSlides: parseNumberArray(row.citedSlides),
    scope: row.scope === "lecture" ? "lecture" : "slide",
    modelUsed: row.modelUsed,
    createdAt: row.createdAt.toISOString(),
  };
}

function extractSlideNumbersFromText(text: string, totalSlides: number): number[] {
  const found = new Set<number>();
  // Matches: [Slide 5], Slide 5, Slides 5-7, Slides 5–7, Slides 5, 6
  const rangePattern =
    /\[?\bslides?\s*(\d{1,4})(?:\s*(?:[-–—]|to)\s*(\d{1,4}))?\]?/gi;
  for (const match of text.matchAll(rangePattern)) {
    const start = Number(match[1]);
    if (Number.isInteger(start) && start >= 1 && start <= totalSlides) {
      found.add(start);
    }
    if (match[2]) {
      const end = Number(match[2]);
      if (Number.isInteger(end) && end >= 1 && end <= totalSlides) {
        if (end >= start && end - start <= 6) {
          for (let k = start; k <= end; k += 1) {
            found.add(k);
          }
        } else {
          found.add(end);
        }
      }
    }
  }
  return Array.from(found).sort((a, b) => a - b);
}

function toSlideSnippet(
  slide: {
    slideNumber: number;
    slideCategory: string;
    rawText: string;
    equationsLatex: unknown;
    tablesMarkdown: unknown;
    diagramDescription: string;
  },
  maxTextChars: number
): SlideChatPromptSlideSnippet {
  return {
    slideNumber: slide.slideNumber,
    category: slide.slideCategory,
    rawText: slide.rawText.trim().slice(0, maxTextChars),
    equationsLatex: toStringArray(slide.equationsLatex).slice(0, 8),
    tablesMarkdown: toStringArray(slide.tablesMarkdown).slice(0, 3),
    diagramDescription: slide.diagramDescription.trim().slice(0, 800),
  };
}

async function tryLoadSlidePngInline(
  r2ImageKey: string | null | undefined
): Promise<AiInlineImage | null> {
  if (!r2ImageKey || !getR2ConfigStatus().configured) return null;
  try {
    const buf = await getBufferFromR2(r2ImageKey);
    if (!buf || buf.byteLength === 0) return null;
    // Skip oversized images (> 4.5MB) to protect provider payload limits
    if (buf.byteLength > 4_500_000) return null;
    return {
      mimeType: "image/png",
      dataBase64: buf.toString("base64"),
    };
  } catch {
    return null;
  }
}

// ============================================================================
// 1. GET SLIDE CHAT HISTORY
// ============================================================================

export async function getSlideChatHistory(
  lectureId: string,
  userId: string
): Promise<GetSlideChatResponse> {
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true, totalSlides: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const rows = await prisma.slideChatMessage.findMany({
    where: { lectureId, userId },
    orderBy: { createdAt: "asc" },
    take: 200,
  });

  return {
    lectureId,
    totalSlides: Math.max(1, lecture.totalSlides),
    messages: rows.map(serializeChatMessage),
  };
}

// ============================================================================
// 2. SEND SLIDE CHAT MESSAGE (MULTIMODAL VISION + GROUNDED + PERSISTED)
// ============================================================================

export async function sendSlideChatMessage(
  lectureId: string,
  userId: string,
  req: SendSlideChatRequest
): Promise<SendSlideChatResponse> {
  enforceSlideChatRateLimit(userId);

  const lecture = await prisma.lecture.findFirst({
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
          r2ImageKey: true,
        },
      },
    },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  if (lecture.processingStatus !== "ready") {
    throw new ConflictError(
      "This lecture is still being processed. Please wait until extraction finishes.",
      "LECTURE_NOT_READY"
    );
  }

  const totalSlides = Math.max(lecture.totalSlides, lecture.slides.length, 1);
  const activeSlideNumber = Math.max(
    1,
    Math.min(totalSlides, Math.floor(req.activeSlideNumber || 1))
  );
  const scope: SlideChatScope = req.scope === "lecture" ? "lecture" : "slide";
  const cleanedMessage = req.message.trim();
  const trimmedHighlight =
    req.highlightedText?.trim().slice(0, SLIDE_CHAT_MAX_HIGHLIGHT_CHARS) || null;

  const slideByNum = new Map(lecture.slides.map((s) => [s.slideNumber, s]));
  const activeSlideRow = slideByNum.get(activeSlideNumber);

  // Build compact <lecture_outline> across all slides
  const outlineLines = lecture.slides.map((s) => {
    const firstLine = s.rawText
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 110);
    const label = s.isBlank
      ? "(blank)"
      : firstLine || s.diagramDescription.slice(0, 90) || "(visual slide)";
    return `Slide ${s.slideNumber} [${s.slideCategory}]: ${label}`;
  });

  // Neighbor slides: N-1, N+1, PLUS explicit "slide K" mentions in user message (up to 3 extras)
  const explicitMentions = extractSlideNumbersFromText(
    cleanedMessage,
    totalSlides
  )
    .filter((n) => n !== activeSlideNumber)
    .slice(0, 3);

  const neighborNums = Array.from(
    new Set(
      [
        activeSlideNumber - 1,
        activeSlideNumber + 1,
        ...explicitMentions,
      ].filter((n) => n >= 1 && n <= totalSlides && n !== activeSlideNumber)
    )
  ).sort((a, b) => a - b);

  const neighborSlides: SlideChatPromptSlideSnippet[] = [];
  for (const num of neighborNums) {
    const row = slideByNum.get(num);
    if (row) {
      neighborSlides.push(toSlideSnippet(row, 800));
    }
  }

  const activeSlideSnippet: SlideChatPromptSlideSnippet = activeSlideRow
    ? toSlideSnippet(activeSlideRow, 1600)
    : {
        slideNumber: activeSlideNumber,
        category: "study_content",
        rawText: "(No extracted text for this slide.)",
        equationsLatex: [],
        tablesMarkdown: [],
        diagramDescription: "",
      };

  // Load last 6 persisted messages & active slide PNG image in parallel
  const [recentRowsDesc, inlineImage] = await Promise.all([
    prisma.slideChatMessage.findMany({
      where: { lectureId, userId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        role: true,
        activeSlideNumber: true,
        content: true,
      },
    }),
    tryLoadSlidePngInline(activeSlideRow?.r2ImageKey),
  ]);

  const recentConversation: RecentChatTurn[] = recentRowsDesc
    .reverse()
    .map((r) => ({
      role: r.role === "assistant" ? "assistant" : "user",
      activeSlideNumber: r.activeSlideNumber,
      content: r.content,
    }));

  const userPrompt = buildSlideChatUserPrompt({
    lectureTitle: lecture.title,
    activeSlideNumber,
    totalSlides,
    scope,
    hasAttachedImage: Boolean(inlineImage),
    outlineLines,
    neighborSlides,
    activeSlide: activeSlideSnippet,
    recentConversation,
    highlightedText: trimmedHighlight,
    userMessage: cleanedMessage,
  });

  const aiResult = await AIHarness.run({
    task: "slide_chat",
    promptVersion: SLIDE_CHAT_PROMPT_VERSION,
    lectureId,
    slideNumber: activeSlideNumber,
    systemPrompt: SLIDE_CHAT_SYSTEM_PROMPT,
    userPrompt,
    images: inlineImage ? [inlineImage] : undefined,
    schema: SlideChatAiOutputSchema,
    temperature: 0.25,
    maxOutputTokens: 6144,
    allowBestEffortAfterRetry: true,
  });

  const replyText = aiResult.data.reply.trim();

  // Merge AI-reported citedSlides with any [Slide X] / Slide X references in reply text
  const replyExtractedSlides = extractSlideNumbersFromText(
    replyText,
    totalSlides
  );
  const citedSet = new Set<number>();
  for (const n of [...aiResult.data.citedSlides, ...replyExtractedSlides]) {
    if (Number.isInteger(n) && n >= 1 && n <= totalSlides) {
      citedSet.add(n);
    }
  }
  if (
    citedSet.size === 0 &&
    !replyText.toLowerCase().includes("isn't directly covered in your slides")
  ) {
    citedSet.add(activeSlideNumber);
  }
  const citedSlides = Array.from(citedSet).sort((a, b) => a - b);

  const rawFollowUps = (aiResult.data.suggestedFollowUps ?? [])
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 3);

  const suggestedFollowUps =
    rawFollowUps.length > 0
      ? rawFollowUps
      : [
          `What exam trap should I watch for on Slide ${activeSlideNumber}?`,
          `Explain the key idea on Slide ${activeSlideNumber} with a simple example.`,
          activeSlideNumber < totalSlides
            ? `How does Slide ${activeSlideNumber} lead into Slide ${activeSlideNumber + 1}?`
            : `Quiz me with one quick question on Slide ${activeSlideNumber}.`,
        ];

  // Persist both user & assistant turns sequentially to guarantee exact chronological ordering
  const now = new Date();
  const assistantTime = new Date(now.getTime() + 1);

  const [savedUser, savedAssistant] = await prisma.$transaction([
    prisma.slideChatMessage.create({
      data: {
        lectureId,
        userId,
        role: "user",
        content: cleanedMessage,
        activeSlideNumber,
        highlightedText: trimmedHighlight,
        citedSlides: [] as unknown as Prisma.InputJsonValue,
        scope,
        modelUsed: null,
        createdAt: now,
      },
    }),
    prisma.slideChatMessage.create({
      data: {
        lectureId,
        userId,
        role: "assistant",
        content: replyText,
        activeSlideNumber,
        highlightedText: null,
        citedSlides: citedSlides as unknown as Prisma.InputJsonValue,
        scope,
        modelUsed: aiResult.model,
        createdAt: assistantTime,
      },
    }),
  ]);

  return {
    userMessage: serializeChatMessage(savedUser),
    assistantMessage: serializeChatMessage(savedAssistant),
    suggestedFollowUps,
  };
}

// ============================================================================
// 3. CLEAR SLIDE CHAT HISTORY
// ============================================================================

export async function clearSlideChatHistory(
  lectureId: string,
  userId: string
): Promise<ClearSlideChatResponse> {
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const deleted = await prisma.slideChatMessage.deleteMany({
    where: { lectureId, userId },
  });

  return {
    ok: true,
    deletedCount: deleted.count,
  };
}
