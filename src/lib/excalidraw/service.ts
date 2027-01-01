import type { Prisma } from "@/generated/prisma/client";
import { AIHarness } from "@/lib/ai/harness";
import { recordAiTelemetryNonBlocking } from "@/lib/ai/telemetry";
import { prisma } from "@/lib/db";
import {
  AppError,
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  checkExcalidrawPlanInvariants,
  chunkExcalidrawStudySlides,
  prepareExcalidrawStudySlides,
  sanitizeExcalidrawPlan,
  sanitizeHandwrittenMath,
  stitchExcalidrawChunkPlans,
  type PreparedExcalidrawSlide,
} from "@/lib/excalidraw/guards";
import {
  allocateQaMarginSlot,
  compileExcalidrawPlan,
} from "@/lib/excalidraw/layout";
import {
  buildExcalidrawGradeUserPrompt,
  buildExcalidrawPlanChunkContinuationPrompt,
  buildExcalidrawPlanRemediationPrompt,
  buildExcalidrawPlanUserPrompt,
  buildExcalidrawQaUserPrompt,
  EXCALIDRAW_GRADE_PROMPT_VERSION,
  EXCALIDRAW_GRADE_SYSTEM_PROMPT,
  EXCALIDRAW_PLAN_CHUNK_PROMPT_VERSION,
  EXCALIDRAW_PLAN_PROMPT_VERSION,
  EXCALIDRAW_PLAN_SYSTEM_PROMPT,
  EXCALIDRAW_QA_PROMPT_VERSION,
  EXCALIDRAW_QA_SYSTEM_PROMPT,
} from "@/lib/excalidraw/prompts";
import {
  ExcalidrawGradeAiOutputSchema,
  ExcalidrawQaAiOutputSchema,
  ExcalidrawTeachingPlanSchema,
  type ExcalidrawGradeAiOutput,
  type ExcalidrawQaAiOutput,
} from "@/lib/excalidraw/schema";
import {
  createEmptyExcalidrawSession,
  EXCALIDRAW_LAYOUT_VERSION,
  EXCALIDRAW_LIMITS,
  EXCALIDRAW_MODES,
  EXCALIDRAW_SCHEMA_VERSION,
  serializeExcalidrawSession,
  type BoardBounds,
  type CompiledExcalidrawBundle,
  type ExcalidrawGradeRequest,
  type ExcalidrawGradeResponse,
  type ExcalidrawGradeResult,
  type ExcalidrawModeKey,
  type ExcalidrawPlanMeta,
  type ExcalidrawQaEntry,
  type ExcalidrawQaRequest,
  type ExcalidrawQaResponse,
  type ExcalidrawSessionsMap,
  type ExcalidrawTeachingPlan,
  type GenerateExcalidrawPlanResponse,
  type GetExcalidrawResponse,
  type SaveExcalidrawSessionRequest,
  type SaveExcalidrawSessionResponse,
} from "@/lib/excalidraw/types";

interface StoredExcalidrawPlanPayload {
  plan: ExcalidrawTeachingPlan;
  compiled: CompiledExcalidrawBundle;
}

interface SavedExcalidrawPlanSummary {
  plan: ExcalidrawTeachingPlan;
  compiled: CompiledExcalidrawBundle;
  schemaVersion: string;
  promptVersion: string;
  modelUsed: string;
  providerUsed: string;
  sourceSlideCount: number;
  skippedSlideNumbers: number[];
  topicCount: number;
  updatedAt: Date;
}

const inFlightExcalidrawPlans = new Map<
  string,
  Promise<SavedExcalidrawPlanSummary>
>();

// ---------------------------------------------------------------------------
// Internal Serialization & Helpers
// ---------------------------------------------------------------------------

function extractPlanAndCompiled(
  planJson: unknown
): StoredExcalidrawPlanPayload {
  if (
    planJson !== null &&
    typeof planJson === "object" &&
    "plan" in planJson
  ) {
    const wrapped = planJson as {
      plan: ExcalidrawTeachingPlan;
      compiled?: CompiledExcalidrawBundle;
    };
    const compiled =
      wrapped.compiled &&
      Array.isArray(wrapped.compiled.elements) &&
      wrapped.compiled.layoutVersion === EXCALIDRAW_LAYOUT_VERSION
        ? wrapped.compiled
        : compileExcalidrawPlan(wrapped.plan);
    return { plan: wrapped.plan, compiled };
  }

  const rawPlan = planJson as ExcalidrawTeachingPlan;
  return {
    plan: rawPlan,
    compiled: compileExcalidrawPlan(rawPlan),
  };
}

function parseSkippedSlides(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b);
}

function buildPlanMeta(
  record: {
    schemaVersion: string;
    promptVersion: string;
    modelUsed: string;
    providerUsed: string;
    sourceSlideCount: number;
    skippedSlideNumbers: unknown;
    topicCount: number;
    updatedAt: Date;
  },
  cached: boolean,
  latencyMs?: number
): ExcalidrawPlanMeta {
  return {
    cached,
    schemaVersion: record.schemaVersion,
    promptVersion: record.promptVersion,
    // Stale when built with older tutor rules (prompt or layout): the board
    // still works, but Rebuild unlocks the newest voice+drawing quality.
    stale:
      record.promptVersion !== EXCALIDRAW_PLAN_PROMPT_VERSION ||
      record.schemaVersion !== EXCALIDRAW_SCHEMA_VERSION,
    modelUsed: record.modelUsed,
    providerUsed: record.providerUsed,
    sourceSlideCount: record.sourceSlideCount,
    skippedSlideNumbers: parseSkippedSlides(record.skippedSlideNumbers),
    topicCount: record.topicCount,
    ...(latencyMs !== undefined ? { latencyMs } : {}),
    updatedAt: record.updatedAt.toISOString(),
  };
}

async function loadUserSessionsMap(
  lectureId: string,
  userId: string
): Promise<ExcalidrawSessionsMap> {
  const rows = await prisma.excalidrawSession.findMany({
    where: { lectureId, userId },
  });

  const byMode = new Map<ExcalidrawModeKey, (typeof rows)[number]>();
  for (const row of rows) {
    byMode.set(row.mode as ExcalidrawModeKey, row);
  }

  return {
    LIVE_TUTOR: serializeExcalidrawSession("LIVE_TUTOR", byMode.get("LIVE_TUTOR")),
    GUIDED_CHECK: serializeExcalidrawSession(
      "GUIDED_CHECK",
      byMode.get("GUIDED_CHECK")
    ),
    TEACH_BACK: serializeExcalidrawSession("TEACH_BACK", byMode.get("TEACH_BACK")),
  };
}

function toPromptSlidePayload(slides: PreparedExcalidrawSlide[]): unknown[] {
  return slides.map((slide) => ({
    slideNumbers: slide.slideNumbers,
    rawText: slide.rawText.slice(0, 1800),
    ...(slide.equationsLatex.length > 0
      ? { equationsLatex: slide.equationsLatex.slice(0, 12) }
      : {}),
    ...(slide.tablesMarkdown.length > 0
      ? { tablesMarkdown: slide.tablesMarkdown.slice(0, 5) }
      : {}),
    ...(slide.diagramDescription
      ? { diagramDescription: slide.diagramDescription.slice(0, 1000) }
      : {}),
  }));
}

function selectRelevantSlides(
  allSlides: Array<{
    lectureId: string;
    slideNumber: number;
    rawText: string;
    slideCategory: string;
    isBlank: boolean;
    isIncrementalReveal: boolean;
    equationsLatex: unknown;
    tablesMarkdown: unknown;
    diagramDescription: string;
  }>,
  lectureId: string,
  topicSlideNumbers: number[]
): unknown[] {
  const prepared = prepareExcalidrawStudySlides(lectureId, allSlides);
  const wanted = new Set(topicSlideNumbers);
  const matched = prepared.mergedSlides.filter((s) =>
    s.slideNumbers.some((num) => wanted.has(num))
  );
  const chosen =
    matched.length > 0 ? matched.slice(0, 8) : prepared.mergedSlides.slice(0, 6);
  return toPromptSlidePayload(chosen);
}

function decodeAndValidatePngBase64(raw?: string): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  let cleaned = raw.trim();
  const prefixMatch = cleaned.match(/^data:image\/(?:png|jpeg|webp);base64,/i);
  if (prefixMatch) {
    cleaned = cleaned.slice(prefixMatch[0].length);
  }
  cleaned = cleaned.replace(/\s+/g, "");
  if (!cleaned) return undefined;

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new ValidationError(
      "boardPngBase64 must be a valid base64-encoded PNG image.",
      { boardPngBase64: ["Malformed base64 payload."] }
    );
  }

  const decodedBytes = Buffer.byteLength(cleaned, "base64");
  if (decodedBytes > EXCALIDRAW_LIMITS.MAX_BOARD_PNG_BYTES) {
    throw new ValidationError(
      "Board image exceeds the 4 MB size limit. Try zooming in or clearing extra strokes.",
      { boardPngBase64: ["Image exceeds 4 MB limit."] }
    );
  }

  return cleaned;
}

async function persistExcalidrawPlan(params: {
  lectureId: string;
  plan: ExcalidrawTeachingPlan;
  compiled: CompiledExcalidrawBundle;
  sourceSlideCount: number;
  modelUsed: string;
  providerUsed: string;
}): Promise<SavedExcalidrawPlanSummary> {
  const storedPayload: StoredExcalidrawPlanPayload = {
    plan: params.plan,
    compiled: params.compiled,
  };

  const saved = await prisma.excalidrawPlan.upsert({
    where: { lectureId: params.lectureId },
    create: {
      lectureId: params.lectureId,
      schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
      promptVersion: EXCALIDRAW_PLAN_PROMPT_VERSION,
      sourceSlideCount: params.sourceSlideCount,
      skippedSlideNumbers:
        params.plan.skippedSlideNumbers as unknown as Prisma.InputJsonValue,
      modelUsed: params.modelUsed,
      providerUsed: params.providerUsed,
      topicCount: params.plan.topics.length,
      planJson: storedPayload as unknown as Prisma.InputJsonValue,
    },
    update: {
      schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
      promptVersion: EXCALIDRAW_PLAN_PROMPT_VERSION,
      sourceSlideCount: params.sourceSlideCount,
      skippedSlideNumbers:
        params.plan.skippedSlideNumbers as unknown as Prisma.InputJsonValue,
      modelUsed: params.modelUsed,
      providerUsed: params.providerUsed,
      topicCount: params.plan.topics.length,
      planJson: storedPayload as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    plan: params.plan,
    compiled: params.compiled,
    schemaVersion: saved.schemaVersion,
    promptVersion: saved.promptVersion,
    modelUsed: saved.modelUsed,
    providerUsed: saved.providerUsed,
    sourceSlideCount: saved.sourceSlideCount,
    skippedSlideNumbers: parseSkippedSlides(saved.skippedSlideNumbers),
    topicCount: saved.topicCount,
    updatedAt: saved.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// 1. GET /api/v1/lectures/[id]/excalidraw ($0, zero AI calls)
// ---------------------------------------------------------------------------

export async function getExcalidrawStateForUser(
  lectureId: string,
  userId: string
): Promise<GetExcalidrawResponse> {
  const startedAt = Date.now();
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const [existingPlan, sessions] = await Promise.all([
    prisma.excalidrawPlan.findUnique({ where: { lectureId } }),
    loadUserSessionsMap(lectureId, userId),
  ]);

  if (!existingPlan) {
    return {
      status: "not_generated",
      cached: false,
      plan: null,
      compiled: null,
      sessions,
      meta: null,
    };
  }

  const { plan, compiled } = extractPlanAndCompiled(existingPlan.planJson);

  recordAiTelemetryNonBlocking({
    lectureId,
    task: "excalidraw_plan",
    promptVersion: existingPlan.promptVersion,
    model: existingPlan.modelUsed,
    provider: existingPlan.providerUsed,
    cacheHit: true,
    retries: 0,
    latencyMs: Date.now() - startedAt,
    success: true,
  });

  return {
    status: "ready",
    cached: true,
    plan,
    compiled,
    sessions,
    meta: buildPlanMeta(existingPlan, true),
  };
}

// ---------------------------------------------------------------------------
// 2. POST /api/v1/lectures/[id]/excalidraw/plan
// ---------------------------------------------------------------------------

export async function generateExcalidrawPlanForUser(
  lectureId: string,
  userId: string,
  options: { forceRegenerate?: boolean } = {}
): Promise<GenerateExcalidrawPlanResponse> {
  const startedAt = Date.now();
  const forceRegenerate = Boolean(options.forceRegenerate);

  const [lecture, cachedPlan] = await Promise.all([
    prisma.lecture.findFirst({
      where: { id: lectureId, userId },
      select: {
        id: true,
        title: true,
        processingStatus: true,
        totalSlides: true,
      },
    }),
    forceRegenerate
      ? Promise.resolve(null)
      : prisma.excalidrawPlan.findUnique({
          where: { lectureId },
        }),
  ]);

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  if (lecture.processingStatus !== "ready") {
    throw new ConflictError(
      "This lecture is still being prepared. Please wait until slide extraction finishes.",
      "LECTURE_NOT_READY"
    );
  }

  // Return cached plan at $0 without ever querying the slides table
  if (
    !forceRegenerate &&
    cachedPlan &&
    cachedPlan.promptVersion === EXCALIDRAW_PLAN_PROMPT_VERSION
  ) {
    const { plan, compiled } = extractPlanAndCompiled(cachedPlan.planJson);
    const sessions = await loadUserSessionsMap(lectureId, userId);
    const latencyMs = Date.now() - startedAt;

    recordAiTelemetryNonBlocking({
      lectureId,
      task: "excalidraw_plan",
      promptVersion: cachedPlan.promptVersion,
      model: cachedPlan.modelUsed,
      provider: cachedPlan.providerUsed,
      cacheHit: true,
      retries: 0,
      latencyMs,
      success: true,
    });

    return {
      status: "ready",
      cached: true,
      plan,
      compiled,
      sessions,
      meta: buildPlanMeta(cachedPlan, true, latencyMs),
    };
  }

  // Per-lecture in-flight concurrency guard
  let generationPromise = inFlightExcalidrawPlans.get(lectureId);
  const joinedExistingRun = Boolean(generationPromise);

  if (!generationPromise) {
    generationPromise = (async (): Promise<SavedExcalidrawPlanSummary> => {
      const slides = await prisma.slide.findMany({
        where: { lectureId: lecture.id },
        orderBy: { slideNumber: "asc" },
      });
      const totalSlides = Math.max(
        1,
        lecture.totalSlides || slides.length
      );
      const prepared = prepareExcalidrawStudySlides(lecture.id, slides);

      // Zero-Study Short-Circuit: $0, 0 LLM calls
      if (prepared.mergedSlides.length === 0) {
        const emptyPlan: ExcalidrawTeachingPlan = {
          schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
          lectureId: lecture.id,
          title: sanitizeHandwrittenMath(lecture.title).slice(0, 120) || "Lecture Whiteboard",
          hasStudyContent: false,
          skippedSlideNumbers: prepared.skippedSlideNumbers,
          topics: [],
        };
        const compiled = compileExcalidrawPlan(emptyPlan);

        recordAiTelemetryNonBlocking({
          lectureId: lecture.id,
          task: "excalidraw_plan",
          promptVersion: EXCALIDRAW_PLAN_PROMPT_VERSION,
          model: "none",
          provider: "short_circuit",
          cacheHit: false,
          retries: 0,
          latencyMs: Date.now() - startedAt,
          success: true,
        });

        return persistExcalidrawPlan({
          lectureId: lecture.id,
          plan: emptyPlan,
          compiled,
          sourceSlideCount: totalSlides,
          modelUsed: "none",
          providerUsed: "short_circuit",
        });
      }

      const chunks = chunkExcalidrawStudySlides(prepared.mergedSlides);
      // Calculation coverage: if slides show numbers/formulas, force worked
      // examples that actually compute them (never skip "how to calculate").
      const studyHasNumbers = prepared.mergedSlides.some((s) =>
        /\d/.test(
          `${s.rawText} ${(s.equationsLatex ?? []).join(" ")} ${(s.tablesMarkdown ?? []).join(" ")}`
        )
      );
      let finalPlan: ExcalidrawTeachingPlan;
      let modelUsed = "unknown";
      let providerUsed = "unknown";

      if (chunks.length === 1) {
        const expectedStudySlideNumbers = Array.from(
          new Set(chunks[0].flatMap((s) => s.slideNumbers))
        ).sort((a, b) => a - b);
        const userPrompt = buildExcalidrawPlanUserPrompt({
          lectureId: lecture.id,
          lectureTitle: lecture.title,
          totalSlides,
          skippedSlideNumbers: prepared.skippedSlideNumbers,
          slidesPayload: toPromptSlidePayload(chunks[0]),
        });

        const aiResult = await AIHarness.run<ExcalidrawTeachingPlan>({
          task: "excalidraw_plan",
          promptVersion: EXCALIDRAW_PLAN_PROMPT_VERSION,
          lectureId: lecture.id,
          systemPrompt: EXCALIDRAW_PLAN_SYSTEM_PROMPT,
          userPrompt,
          schema: ExcalidrawTeachingPlanSchema,
          invariants: [
            (p) =>
              checkExcalidrawPlanInvariants(p, totalSlides, {
                studyHasNumbers,
                expectedStudySlideNumbers,
              }),
          ],
          buildRemediationPrompt: buildExcalidrawPlanRemediationPrompt,
          temperature: 0.25,
          timeoutMs: 150_000,
          allowBestEffortAfterRetry: true,
        });

        modelUsed = aiResult.model;
        providerUsed = aiResult.provider;

        finalPlan = sanitizeExcalidrawPlan(aiResult.data, {
          lectureId: lecture.id,
          lectureTitle: lecture.title,
          totalSlides,
          skippedSlideNumbers: prepared.skippedSlideNumbers,
          studySlides: prepared.mergedSlides,
        });
      } else {
        // Sequential chunking for > 22 study slides
        const chunkPlans: ExcalidrawTeachingPlan[] = [];
        const previousTopicsSummary: Array<{
          topicNumber: number;
          title: string;
          visualPattern: string;
        }> = [];
        let nextTopicNumber = 1;

        for (let idx = 0; idx < chunks.length; idx++) {
          const chunkSlides = chunks[idx];
          const isFirst = idx === 0;

          const userPrompt = isFirst
            ? buildExcalidrawPlanUserPrompt({
                lectureId: lecture.id,
                lectureTitle: lecture.title,
                totalSlides,
                skippedSlideNumbers: prepared.skippedSlideNumbers,
                slidesPayload: toPromptSlidePayload(chunkSlides),
                chunkIndex: 1,
                totalChunks: chunks.length,
              })
            : buildExcalidrawPlanChunkContinuationPrompt({
                lectureId: lecture.id,
                lectureTitle: lecture.title,
                totalSlides,
                skippedSlideNumbers: prepared.skippedSlideNumbers,
                chunkIndex: idx + 1,
                totalChunks: chunks.length,
                previousTopicsSummary,
                nextTopicNumber,
                chunkSlidesPayload: toPromptSlidePayload(chunkSlides),
              });

          const chunkExpectedSlideNumbers = Array.from(
            new Set(chunkSlides.flatMap((s) => s.slideNumbers))
          ).sort((a, b) => a - b);

          const aiResult = await AIHarness.run<ExcalidrawTeachingPlan>({
            task: "excalidraw_plan",
            promptVersion: isFirst
              ? EXCALIDRAW_PLAN_PROMPT_VERSION
              : EXCALIDRAW_PLAN_CHUNK_PROMPT_VERSION,
            lectureId: lecture.id,
            systemPrompt: EXCALIDRAW_PLAN_SYSTEM_PROMPT,
            userPrompt,
            schema: ExcalidrawTeachingPlanSchema,
            invariants: [
              (p) =>
                checkExcalidrawPlanInvariants(p, totalSlides, {
                  studyHasNumbers,
                  expectedStudySlideNumbers: chunkExpectedSlideNumbers,
                }),
            ],
            buildRemediationPrompt: buildExcalidrawPlanRemediationPrompt,
            temperature: 0.25,
            timeoutMs: 150_000,
            allowBestEffortAfterRetry: true,
          });

          modelUsed = aiResult.model;
          providerUsed = aiResult.provider;

          const sanitizedChunk = sanitizeExcalidrawPlan(aiResult.data, {
            lectureId: lecture.id,
            lectureTitle: lecture.title,
            totalSlides,
            skippedSlideNumbers: prepared.skippedSlideNumbers,
            studySlides: chunkSlides,
          });

          chunkPlans.push(sanitizedChunk);
          for (const topic of sanitizedChunk.topics) {
            previousTopicsSummary.push({
              topicNumber: nextTopicNumber,
              title: topic.title,
              visualPattern: topic.visualPattern,
            });
            nextTopicNumber++;
          }
        }

        finalPlan = stitchExcalidrawChunkPlans({
          lectureId: lecture.id,
          lectureTitle: lecture.title,
          totalSlides,
          skippedSlideNumbers: prepared.skippedSlideNumbers,
          studySlides: prepared.mergedSlides,
          chunks: chunkPlans,
        });
      }

      const compiled = compileExcalidrawPlan(finalPlan);

      return persistExcalidrawPlan({
        lectureId: lecture.id,
        plan: finalPlan,
        compiled,
        sourceSlideCount: totalSlides,
        modelUsed,
        providerUsed,
      });
    })();

    inFlightExcalidrawPlans.set(lectureId, generationPromise);
  }

  let savedPlan: SavedExcalidrawPlanSummary;
  try {
    savedPlan = await generationPromise;
  } finally {
    if (
      !joinedExistingRun &&
      inFlightExcalidrawPlans.get(lectureId) === generationPromise
    ) {
      inFlightExcalidrawPlans.delete(lectureId);
    }
  }

  if (forceRegenerate) {
    await prisma.excalidrawSession.updateMany({
      where: {
        lectureId,
        userId,
        mode: { in: ["LIVE_TUTOR", "GUIDED_CHECK"] },
      },
      data: {
        lastTopicIndex: 0,
        lastStepIndex: 0,
        qaBoxesJson: [],
        elementsJson: [],
      },
    });
  }

  const sessions = await loadUserSessionsMap(lectureId, userId);
  const latencyMs = Date.now() - startedAt;

  return {
    status: "ready",
    cached: joinedExistingRun,
    plan: savedPlan.plan,
    compiled: savedPlan.compiled,
    sessions,
    meta: buildPlanMeta(savedPlan, joinedExistingRun, latencyMs),
  };
}

// ---------------------------------------------------------------------------
// 3. POST /api/v1/lectures/[id]/excalidraw/qa (Pause & Ask -> Col 3 Lavender Card)
// ---------------------------------------------------------------------------

export async function answerExcalidrawQaForUser(
  lectureId: string,
  userId: string,
  body: ExcalidrawQaRequest
): Promise<ExcalidrawQaResponse> {
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    include: {
      slides: {
        orderBy: { slideNumber: "asc" },
      },
    },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const planRecord = await prisma.excalidrawPlan.findUnique({
    where: { lectureId },
  });

  if (!planRecord) {
    throw new AppError({
      code: "PLAN_NOT_FOUND",
      status: 404,
      message:
        "Generate the Excalidraw teaching plan for this lecture before asking a question.",
    });
  }

  const { plan, compiled } = extractPlanAndCompiled(planRecord.planJson);
  const topic = plan.topics.find((t) => t.topicNumber === body.topicNumber);
  const compiledTopic = compiled.topics.find(
    (t) => t.topicNumber === body.topicNumber
  );

  if (!topic || !compiledTopic) {
    throw new NotFoundError(
      `Topic ${body.topicNumber} was not found in this lecture plan.`
    );
  }

  const relevantSlidesPayload = selectRelevantSlides(
    lecture.slides,
    lecture.id,
    topic.slideNumbers
  );

  const userPrompt = buildExcalidrawQaUserPrompt({
    lectureTitle: lecture.title,
    topic,
    currentStepId: body.currentStepId,
    question: body.question,
    relevantSlidesPayload,
  });

  const aiResult = await AIHarness.run<ExcalidrawQaAiOutput>({
    task: "excalidraw_qa",
    promptVersion: EXCALIDRAW_QA_PROMPT_VERSION,
    lectureId: lecture.id,
    systemPrompt: EXCALIDRAW_QA_SYSTEM_PROMPT,
    userPrompt,
    schema: ExcalidrawQaAiOutputSchema,
    temperature: 0.2,
    timeoutMs: 45_000,
  });

  const spokenAnswer = sanitizeHandwrittenMath(aiResult.data.spokenAnswer);
  const ccLine = sanitizeHandwrittenMath(aiResult.data.ccLine);
  const miniNodes = (aiResult.data.miniNodes ?? []).slice(
    0,
    EXCALIDRAW_LIMITS.MAX_QA_MINI_NODES
  );

  // Compute safe non-overlapping Y slot in Col 3 against both client hint and DB state
  const existingSessionRecord = await prisma.excalidrawSession.findUnique({
    where: {
      lectureId_userId_mode: {
        lectureId,
        userId,
        mode: "LIVE_TUTOR",
      },
    },
  });
  const currentSession = serializeExcalidrawSession(
    "LIVE_TUTOR",
    existingSessionRecord
  );

  const storedMaxBottomY = currentSession.qaBoxes.reduce(
    (maxY, entry) =>
      Math.max(maxY, entry.marginBounds.y + entry.marginBounds.height),
    0
  );
  const effectiveBottomY = Math.max(
    body.existingQaBottomY ?? 0,
    storedMaxBottomY
  );

  // Locate optional anchor node bounds inside Col 2
  let anchorBounds: BoardBounds | null = null;
  if (body.anchorNodeId) {
    const anchorEl = compiled.elements.find(
      (el) =>
        el.id === body.anchorNodeId ||
        el.customData?.nodeId === body.anchorNodeId
    );
    if (anchorEl) {
      anchorBounds = {
        x: anchorEl.x,
        y: anchorEl.y,
        width: anchorEl.width,
        height: anchorEl.height,
      };
    }
  }

  const qaId = `qa_${body.topicNumber}_${Date.now()}`;
  const allocated = allocateQaMarginSlot({
    qaId,
    topicNumber: body.topicNumber,
    question: body.question,
    ccLine,
    miniNodes,
    topicFrameBounds: compiledTopic.frameBounds,
    existingQaBottomY: effectiveBottomY,
    anchorBounds,
  });

  const qaEntry: ExcalidrawQaEntry = {
    qaId,
    topicNumber: body.topicNumber,
    question: body.question,
    spokenAnswer,
    ccLine,
    elements: allocated.elements,
    marginBounds: allocated.marginBounds,
    createdAt: new Date().toISOString(),
  };

  const updatedQaBoxes = [...currentSession.qaBoxes, qaEntry];
  const defaultSession = createEmptyExcalidrawSession("LIVE_TUTOR");

  await prisma.excalidrawSession.upsert({
    where: {
      lectureId_userId_mode: {
        lectureId,
        userId,
        mode: "LIVE_TUTOR",
      },
    },
    create: {
      lectureId,
      userId,
      mode: "LIVE_TUTOR",
      elementsJson: defaultSession.elements as unknown as Prisma.InputJsonValue,
      appStateJson: defaultSession.appState as unknown as Prisma.InputJsonValue,
      qaBoxesJson: updatedQaBoxes as unknown as Prisma.InputJsonValue,
      transcriptJson:
        defaultSession.transcript as unknown as Prisma.InputJsonValue,
      lastTopicIndex: Math.max(0, body.topicNumber - 1),
      lastStepIndex: 0,
    },
    update: {
      qaBoxesJson: updatedQaBoxes as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    qaEntry,
    spokenAnswer,
    ccLine,
    elements: allocated.elements,
    marginBounds: allocated.marginBounds,
    meta: {
      modelUsed: aiResult.model,
      providerUsed: aiResult.provider,
      latencyMs: aiResult.latencyMs,
    },
  };
}

// ---------------------------------------------------------------------------
// 4. POST /api/v1/lectures/[id]/excalidraw/grade (Multimodal Vision Grader)
// ---------------------------------------------------------------------------

export async function gradeExcalidrawSubmissionForUser(
  lectureId: string,
  userId: string,
  body: ExcalidrawGradeRequest
): Promise<ExcalidrawGradeResponse> {
  const cleanedPngBase64 = decodeAndValidatePngBase64(body.boardPngBase64);
  const trimmedTranscript = (body.transcript ?? "").trim();

  // Zero-spend Empty Submission Guard ($0 tokens)
  const hasExplicitEmptySummary =
    Array.isArray(body.elementSummary) && body.elementSummary.length === 0;
  if (
    trimmedTranscript.length === 0 &&
    (!cleanedPngBase64 || hasExplicitEmptySummary)
  ) {
    throw new BadRequestError(
      "Draw a quick sketch or tell 3almny your idea first!",
      "EMPTY_SUBMISSION"
    );
  }

  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    include: {
      slides: {
        orderBy: { slideNumber: "asc" },
      },
    },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const planRecord = await prisma.excalidrawPlan.findUnique({
    where: { lectureId },
  });

  if (!planRecord) {
    throw new AppError({
      code: "PLAN_NOT_FOUND",
      status: 404,
      message:
        "Generate the Excalidraw teaching plan before submitting for grading.",
    });
  }

  const { plan } = extractPlanAndCompiled(planRecord.planJson);

  // Resolve target topic(s) based on scope / topicNumbers (supports Whole Lecture & Specific Parts)
  const resolvedScope =
    body.scope ??
    (body.topicNumbers && body.topicNumbers.length > 1
      ? "selected_topics"
      : "single_topic");

  let targetTopics = plan.topics;
  if (resolvedScope === "whole_lecture") {
    targetTopics = plan.topics;
  } else if (body.topicNumbers && body.topicNumbers.length > 0) {
    const wantedSet = new Set(body.topicNumbers);
    targetTopics = plan.topics.filter((t) => wantedSet.has(t.topicNumber));
  } else {
    targetTopics = plan.topics.filter((t) => t.topicNumber === body.topicNumber);
  }

  if (targetTopics.length === 0) {
    throw new NotFoundError(
      `Topic ${body.topicNumber} was not found in this lecture plan.`
    );
  }

  const primaryTopic = targetTopics[0]!;
  const allTopicSlides = Array.from(
    new Set(targetTopics.flatMap((t) => t.slideNumbers))
  ).sort((a, b) => a - b);

  const relevantSlidesPayload = selectRelevantSlides(
    lecture.slides,
    lecture.id,
    allTopicSlides
  );

  const userPrompt = buildExcalidrawGradeUserPrompt({
    mode: body.mode,
    scope: resolvedScope,
    checkQuestion: body.checkQuestion,
    lectureTitle: lecture.title,
    topics: targetTopics,
    transcript: trimmedTranscript,
    elementSummary: body.elementSummary,
    hasBoardImage: Boolean(cleanedPngBase64),
    relevantSlidesPayload,
  });

  const aiResult = await AIHarness.run<ExcalidrawGradeAiOutput>({
    task: "excalidraw_grade",
    promptVersion: EXCALIDRAW_GRADE_PROMPT_VERSION,
    lectureId: lecture.id,
    systemPrompt: EXCALIDRAW_GRADE_SYSTEM_PROMPT,
    userPrompt,
    images: cleanedPngBase64
      ? [{ mimeType: "image/png", dataBase64: cleanedPngBase64 }]
      : undefined,
    schema: ExcalidrawGradeAiOutputSchema,
    temperature: 0.15,
    timeoutMs: 90_000,
  });

  const score = Math.max(0, Math.min(100, Math.round(aiResult.data.score)));
  const passed = score >= EXCALIDRAW_LIMITS.GUIDED_CHECK_PASS_SCORE;
  const examReady =
    body.mode === "TEACH_BACK"
      ? score >= EXCALIDRAW_LIMITS.TEACH_BACK_EXAM_READY_SCORE
      : passed;
  const almyMood: "cheering" | "hint" = passed ? "cheering" : "hint";
  const scopeTitle =
    resolvedScope === "whole_lecture"
      ? lecture.title
      : targetTopics.length > 1
        ? `${targetTopics.length} selected topics`
        : primaryTopic.title;

  const strengths = (aiResult.data.strengths ?? [])
    .map((s) => sanitizeHandwrittenMath(s))
    .filter(Boolean)
    .slice(0, 5);
  const missingLinks = (aiResult.data.missingLinks ?? [])
    .map((s) => sanitizeHandwrittenMath(s))
    .filter(Boolean)
    .slice(0, 5);
  const gentleHint =
    sanitizeHandwrittenMath(aiResult.data.gentleHint || "") ||
    (passed
      ? "Great work! Try adding one quick example next to your explanation to lock it in."
      : `Revisit how ${scopeTitle} connects its key parts and explain the main cause-and-effect link.`);
  const spokenFeedback =
    sanitizeHandwrittenMath(aiResult.data.spokenFeedback) ||
    (passed
      ? `Awesome job on ${scopeTitle}! Your explanation captured the core intuition clearly.`
      : `Good start on ${scopeTitle}! Check the hint below to fill in the missing link.`);

  const grade: ExcalidrawGradeResult = {
    mode: body.mode,
    topicNumber: primaryTopic.topicNumber,
    topicNumbers: targetTopics.map((t) => t.topicNumber),
    scope: resolvedScope,
    score,
    passed,
    examReady,
    strengths,
    missingLinks,
    gentleHint,
    spokenFeedback,
    almyMood,
    gradedAt: new Date().toISOString(),
  };

  const defaultSession = createEmptyExcalidrawSession(body.mode);
  const savedSession = await prisma.excalidrawSession.upsert({
    where: {
      lectureId_userId_mode: {
        lectureId,
        userId,
        mode: body.mode,
      },
    },
    create: {
      lectureId,
      userId,
      mode: body.mode,
      elementsJson: defaultSession.elements as unknown as Prisma.InputJsonValue,
      appStateJson: defaultSession.appState as unknown as Prisma.InputJsonValue,
      qaBoxesJson: defaultSession.qaBoxes as unknown as Prisma.InputJsonValue,
      transcriptJson:
        defaultSession.transcript as unknown as Prisma.InputJsonValue,
      lastTopicIndex: Math.max(0, body.topicNumber - 1),
      lastStepIndex: 0,
      examReadinessScore: score,
      lastGradeJson: grade as unknown as Prisma.InputJsonValue,
    },
    update: {
      examReadinessScore: score,
      lastGradeJson: grade as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    grade,
    session: serializeExcalidrawSession(body.mode, savedSession),
    meta: {
      modelUsed: aiResult.model,
      providerUsed: aiResult.provider,
      latencyMs: aiResult.latencyMs,
    },
  };
}

// ---------------------------------------------------------------------------
// 5. PUT /api/v1/lectures/[id]/excalidraw/session (Per-mode auto-save)
// ---------------------------------------------------------------------------

export async function saveExcalidrawSessionForUser(
  lectureId: string,
  userId: string,
  body: SaveExcalidrawSessionRequest
): Promise<SaveExcalidrawSessionResponse> {
  if (!EXCALIDRAW_MODES.includes(body.mode)) {
    throw new ValidationError("Invalid Excalidraw session mode.");
  }

  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const defaultSession = createEmptyExcalidrawSession(body.mode);

  const updateData: Prisma.ExcalidrawSessionUpdateInput = {};
  if (body.elements !== undefined) {
    updateData.elementsJson =
      body.elements as unknown as Prisma.InputJsonValue;
  }
  if (body.appState !== undefined) {
    updateData.appStateJson =
      body.appState as unknown as Prisma.InputJsonValue;
  }
  if (body.qaBoxes !== undefined) {
    updateData.qaBoxesJson =
      body.qaBoxes as unknown as Prisma.InputJsonValue;
  }
  if (body.transcript !== undefined) {
    updateData.transcriptJson =
      body.transcript as unknown as Prisma.InputJsonValue;
  }
  if (body.lastTopicIndex !== undefined) {
    updateData.lastTopicIndex = body.lastTopicIndex;
  }
  if (body.lastStepIndex !== undefined) {
    updateData.lastStepIndex = body.lastStepIndex;
  }

  const saved = await prisma.excalidrawSession.upsert({
    where: {
      lectureId_userId_mode: {
        lectureId,
        userId,
        mode: body.mode,
      },
    },
    create: {
      lectureId,
      userId,
      mode: body.mode,
      elementsJson: (body.elements ??
        defaultSession.elements) as unknown as Prisma.InputJsonValue,
      appStateJson: (body.appState ??
        defaultSession.appState) as unknown as Prisma.InputJsonValue,
      qaBoxesJson: (body.qaBoxes ??
        defaultSession.qaBoxes) as unknown as Prisma.InputJsonValue,
      transcriptJson: (body.transcript ??
        defaultSession.transcript) as unknown as Prisma.InputJsonValue,
      lastTopicIndex: body.lastTopicIndex ?? 0,
      lastStepIndex: body.lastStepIndex ?? 0,
    },
    update: updateData,
  });

  return {
    saved: true,
    session: serializeExcalidrawSession(body.mode, saved),
    updatedAt: saved.updatedAt.toISOString(),
  };
}
