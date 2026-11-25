import type { Prisma } from "@/generated/prisma/client";
import { AIHarness } from "@/lib/ai/harness";
import { recordAiTelemetryNonBlocking } from "@/lib/ai/telemetry";
import { prisma } from "@/lib/db";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/errors";
import {
  autoFlattenSingleModule,
  checkVisualLessonInvariants,
  chunkStudySlides,
  prepareStudySlides,
  sanitizeVisualLessonBlueprint,
  stitchChunkBlueprints,
  type PreparedStudySlide,
} from "@/lib/visual-lesson/guards";
import {
  buildCheckpointGraderUserPrompt,
  buildRemediationPrompt,
  buildVisualLessonChunkContinuationPrompt,
  buildVisualLessonUserPrompt,
  CHECKPOINT_GRADER_PROMPT_VERSION,
  CHECKPOINT_GRADER_SYSTEM_PROMPT,
  MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL,
  VISUAL_LESSON_CHUNK_PROMPT_VERSION,
  VISUAL_LESSON_PROMPT_VERSION,
  VISUAL_LESSON_SCHEMA_VERSION,
  VISUAL_LESSON_SYSTEM_PROMPT,
} from "@/lib/visual-lesson/prompts";
import {
  CheckpointGraderResultSchema,
  VisualLessonBlueprintSchema,
} from "@/lib/visual-lesson/schema";
import {
  makeVisualStepKey,
  serializeVisualLessonProgress,
  VISUAL_LESSON_LIMITS,
  type CheckpointGraderResult,
  type GenerateVisualLessonResponse,
  type GetVisualLessonResponse,
  type SubmitCheckpointRequest,
  type SubmitCheckpointResponse,
  type UpdateVisualLessonProgressRequest,
  type UpdateVisualLessonProgressResponse,
  type VisualLessonBlueprint,
  type VisualLessonMeta,
  type VisualLessonReadyResponse,
} from "@/lib/visual-lesson/types";

interface SavedVisualLessonSummary {
  blueprint: VisualLessonBlueprint;
  schemaVersion: string;
  promptVersion: string;
  modelUsed: string;
  providerUsed: string;
  hasStudyContent: boolean;
  isFlatSingleModule: boolean;
  folderCount: number;
  moduleCount: number;
  totalSteps: number;
  totalFlashcards: number;
  updatedAt: Date;
}

const inFlightGenerations = new Map<string, Promise<SavedVisualLessonSummary>>();

function computeBlueprintStats(blueprint: VisualLessonBlueprint): {
  folderCount: number;
  moduleCount: number;
  totalSteps: number;
  totalFlashcards: number;
} {
  let moduleCount = 0;
  let totalSteps = 0;
  let totalFlashcards = 0;

  for (const folder of blueprint.folders) {
    for (const mod of folder.modules) {
      moduleCount++;
      totalSteps += mod.steps.length;
      totalFlashcards += mod.flashcards.length;
    }
  }

  return {
    folderCount: blueprint.folders.length,
    moduleCount,
    totalSteps,
    totalFlashcards,
  };
}

function buildLessonMeta(
  record: {
    schemaVersion: string;
    promptVersion: string;
    modelUsed: string;
    providerUsed: string;
    hasStudyContent: boolean;
    isFlatSingleModule: boolean;
    folderCount: number;
    moduleCount: number;
    totalSteps: number;
    totalFlashcards: number;
    updatedAt: Date;
  },
  cached: boolean
): VisualLessonMeta {
  return {
    cached,
    schemaVersion: record.schemaVersion,
    promptVersion: record.promptVersion,
    modelUsed: record.modelUsed,
    providerUsed: record.providerUsed,
    hasStudyContent: record.hasStudyContent,
    isFlatSingleModule: record.isFlatSingleModule,
    folderCount: record.folderCount,
    moduleCount: record.moduleCount,
    totalSteps: record.totalSteps,
    totalFlashcards: record.totalFlashcards,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toPromptSlidePayload(slides: PreparedStudySlide[]): unknown[] {
  return slides.map((slide) => ({
    slideNumbers: slide.slideNumbers,
    rawText: slide.rawText.slice(0, 950),
    ...(slide.equationsLatex.length > 0
      ? { equationsLatex: slide.equationsLatex.slice(0, 8) }
      : {}),
    ...(slide.tablesMarkdown.length > 0
      ? { tablesMarkdown: slide.tablesMarkdown.slice(0, 3) }
      : {}),
    ...(slide.diagramDescription
      ? { diagramDescription: slide.diagramDescription.slice(0, 750) }
      : {}),
  }));
}

function buildGenerationChunks(
  mergedSlides: PreparedStudySlide[]
): PreparedStudySlide[][] {
  if (mergedSlides.length > VISUAL_LESSON_LIMITS.CHUNK_STUDY_SLIDE_THRESHOLD) {
    return chunkStudySlides(mergedSlides);
  }
  // For dense 17..35-slide decks (rich OCR diagrams + equations), split into
  // ~14-slide chapter chunks so each non-streaming JSON call stays fast & complete.
  if (mergedSlides.length > 16) {
    const mid = Math.ceil(mergedSlides.length / 2);
    return [mergedSlides.slice(0, mid), mergedSlides.slice(mid)];
  }
  return [mergedSlides];
}

async function persistVisualLesson(params: {
  lectureId: string;
  blueprint: VisualLessonBlueprint;
  modelUsed: string;
  providerUsed: string;
}): Promise<SavedVisualLessonSummary> {
  const stats = computeBlueprintStats(params.blueprint);
  const saved = await prisma.visualLesson.upsert({
    where: { lectureId: params.lectureId },
    create: {
      lectureId: params.lectureId,
      schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
      promptVersion: VISUAL_LESSON_PROMPT_VERSION,
      modelUsed: params.modelUsed,
      providerUsed: params.providerUsed,
      hasStudyContent: params.blueprint.hasStudyContent,
      isFlatSingleModule: params.blueprint.isFlatSingleModule,
      folderCount: stats.folderCount,
      moduleCount: stats.moduleCount,
      totalSteps: stats.totalSteps,
      totalFlashcards: stats.totalFlashcards,
      blueprintJson: params.blueprint as unknown as Prisma.InputJsonValue,
    },
    update: {
      schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
      promptVersion: VISUAL_LESSON_PROMPT_VERSION,
      modelUsed: params.modelUsed,
      providerUsed: params.providerUsed,
      hasStudyContent: params.blueprint.hasStudyContent,
      isFlatSingleModule: params.blueprint.isFlatSingleModule,
      folderCount: stats.folderCount,
      moduleCount: stats.moduleCount,
      totalSteps: stats.totalSteps,
      totalFlashcards: stats.totalFlashcards,
      blueprintJson: params.blueprint as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    blueprint: params.blueprint,
    schemaVersion: saved.schemaVersion,
    promptVersion: saved.promptVersion,
    modelUsed: saved.modelUsed,
    providerUsed: saved.providerUsed,
    hasStudyContent: saved.hasStudyContent,
    isFlatSingleModule: saved.isFlatSingleModule,
    folderCount: saved.folderCount,
    moduleCount: saved.moduleCount,
    totalSteps: saved.totalSteps,
    totalFlashcards: saved.totalFlashcards,
    updatedAt: saved.updatedAt,
  };
}

/**
 * GET /api/v1/lectures/:id/visual-lesson
 * Never triggers an LLM call ($0, < 50ms).
 */
export async function getVisualLessonForUser(
  lectureId: string,
  userId: string
): Promise<GetVisualLessonResponse> {
  const startedAt = Date.now();
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const existing = await prisma.visualLesson.findUnique({
    where: { lectureId },
  });

  if (!existing) {
    return { status: "not_generated" };
  }

  const progressRecord = await prisma.visualLessonProgress.findUnique({
    where: { lectureId_userId: { lectureId, userId } },
  });

  recordAiTelemetryNonBlocking({
    lectureId,
    task: "visual_lesson",
    promptVersion: existing.promptVersion,
    model: existing.modelUsed,
    provider: existing.providerUsed,
    cacheHit: true,
    retries: 0,
    latencyMs: Date.now() - startedAt,
    success: true,
  });

  const blueprint = existing.blueprintJson as unknown as VisualLessonBlueprint;

  return {
    status: "ready",
    blueprint,
    progress: serializeVisualLessonProgress(progressRecord),
    meta: buildLessonMeta(existing, true),
  };
}

/**
 * POST /api/v1/lectures/:id/visual-lesson
 * Returns cached lesson unless `force: true`, deduplicates concurrent in-flight
 * generations per lecture, short-circuits 0-study-slide PDFs at $0, and runs
 * chunked generation for > 35 study slides.
 */
export async function generateVisualLessonForUser(
  lectureId: string,
  userId: string,
  options: { force?: boolean } = {}
): Promise<GenerateVisualLessonResponse> {
  const startedAt = Date.now();
  const force = Boolean(options.force);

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

  if (lecture.processingStatus !== "ready") {
    throw new ConflictError(
      "This lecture is still being prepared. Please wait until slide extraction finishes.",
      "LECTURE_NOT_READY"
    );
  }

  if (!force) {
    const cachedLesson = await prisma.visualLesson.findUnique({
      where: { lectureId },
    });

    if (
      cachedLesson &&
      cachedLesson.promptVersion === VISUAL_LESSON_PROMPT_VERSION
    ) {
      recordAiTelemetryNonBlocking({
        lectureId,
        task: "visual_lesson",
        promptVersion: cachedLesson.promptVersion,
        model: cachedLesson.modelUsed,
        provider: cachedLesson.providerUsed,
        cacheHit: true,
        retries: 0,
        latencyMs: Date.now() - startedAt,
        success: true,
      });

      const progressRecord = await prisma.visualLessonProgress.findUnique({
        where: { lectureId_userId: { lectureId, userId } },
      });

      return {
        status: "ready",
        blueprint: cachedLesson.blueprintJson as unknown as VisualLessonBlueprint,
        progress: serializeVisualLessonProgress(progressRecord),
        meta: buildLessonMeta(cachedLesson, true),
      };
    }
  }

  // Per-lecture concurrency guard: share any active in-flight generation
  let generationPromise = inFlightGenerations.get(lectureId);
  const joinedExistingRun = Boolean(generationPromise);

  if (!generationPromise) {
    generationPromise = (async (): Promise<SavedVisualLessonSummary> => {
      const totalSlides = Math.max(
        1,
        lecture.totalSlides || lecture.slides.length
      );
      const prepared = prepareStudySlides(lecture.id, lecture.slides);
      const totalSkippedLogistics = Math.max(
        prepared.skippedLogisticsCount,
        lecture.skippedLogisticsSlides
      );

      // Zero-Study Short-Circuit: 0 LLM calls, $0
      if (prepared.mergedSlides.length === 0) {
        const emptyBlueprint: VisualLessonBlueprint = {
          pdfId: lecture.id,
          schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
          title: lecture.title
            .trim()
            .slice(0, VISUAL_LESSON_LIMITS.MAX_TITLE_LENGTH),
          isFlatSingleModule: false,
          hasStudyContent: false,
          skippedLogisticsCount: totalSkippedLogistics,
          folders: [],
        };

        recordAiTelemetryNonBlocking({
          lectureId: lecture.id,
          task: "visual_lesson",
          promptVersion: VISUAL_LESSON_PROMPT_VERSION,
          model: "none",
          provider: "short_circuit",
          cacheHit: false,
          retries: 0,
          latencyMs: Date.now() - startedAt,
          success: true,
        });

        return persistVisualLesson({
          lectureId: lecture.id,
          blueprint: emptyBlueprint,
          modelUsed: "none",
          providerUsed: "short_circuit",
        });
      }

      const chunks = buildGenerationChunks(prepared.mergedSlides);
      let finalBlueprint: VisualLessonBlueprint;
      let modelUsed = "unknown";
      let providerUsed = "unknown";

      if (chunks.length === 1) {
        const userPrompt = buildVisualLessonUserPrompt({
          lectureId: lecture.id,
          lectureTitle: lecture.title,
          totalSlides,
          studySlideCount: prepared.mergedSlides.length,
          skippedLogisticsCount: totalSkippedLogistics,
          slidesPayload: toPromptSlidePayload(chunks[0]),
        });

        const aiResult = await AIHarness.run<VisualLessonBlueprint>({
          task: "visual_lesson",
          promptVersion: VISUAL_LESSON_PROMPT_VERSION,
          lectureId: lecture.id,
          systemPrompt: VISUAL_LESSON_SYSTEM_PROMPT,
          userPrompt,
          schema: VisualLessonBlueprintSchema,
          invariants: [(bp) => checkVisualLessonInvariants(bp, totalSlides)],
          buildRemediationPrompt,
          temperature: 0.25,
          timeoutMs: 150_000,
          allowBestEffortAfterRetry: true,
        });

        modelUsed = aiResult.model;
        providerUsed = aiResult.provider;

        finalBlueprint = sanitizeVisualLessonBlueprint(aiResult.data, {
          lectureId: lecture.id,
          totalSlides,
          skippedLogisticsCount: totalSkippedLogistics,
          studySlides: prepared.mergedSlides,
        });
      } else {
        // Sequential chapter chunking for > 35 study slides
        const chunkBlueprints: VisualLessonBlueprint[] = [];
        const existingFoldersSummary: Array<{
          folderId: string;
          folderTitle: string;
          moduleTitles: string[];
        }> = [];
        const usedModuleIds: string[] = [];
        let nextFolderNumber = 1;
        let lastSlideProcessed = 0;

        for (let idx = 0; idx < chunks.length; idx++) {
          const chunkSlides = chunks[idx];
          const isFirstChunk = idx === 0;

          const userPrompt = isFirstChunk
            ? buildVisualLessonUserPrompt({
                lectureId: lecture.id,
                lectureTitle: lecture.title,
                totalSlides,
                studySlideCount: prepared.mergedSlides.length,
                skippedLogisticsCount: totalSkippedLogistics,
                slidesPayload: toPromptSlidePayload(chunkSlides),
                chunkIndex: 1,
                totalChunks: chunks.length,
              })
            : buildVisualLessonChunkContinuationPrompt({
                lectureId: lecture.id,
                lectureTitle: lecture.title,
                totalSlides,
                studySlideCount: prepared.mergedSlides.length,
                skippedLogisticsCount: totalSkippedLogistics,
                chunkIndex: idx + 1,
                totalChunks: chunks.length,
                existingFoldersSummary,
                nextFolderNumber,
                usedModuleIds,
                lastSlideProcessed,
                chunkSlidesPayload: toPromptSlidePayload(chunkSlides),
              });

          const aiResult = await AIHarness.run<VisualLessonBlueprint>({
            task: "visual_lesson",
            promptVersion: isFirstChunk
              ? VISUAL_LESSON_PROMPT_VERSION
              : VISUAL_LESSON_CHUNK_PROMPT_VERSION,
            lectureId: lecture.id,
            systemPrompt: VISUAL_LESSON_SYSTEM_PROMPT,
            userPrompt,
            schema: VisualLessonBlueprintSchema,
            invariants: [(bp) => checkVisualLessonInvariants(bp, totalSlides)],
            buildRemediationPrompt,
            temperature: 0.25,
            timeoutMs: 150_000,
            allowBestEffortAfterRetry: true,
          });

          modelUsed = aiResult.model;
          providerUsed = aiResult.provider;

          const sanitizedChunk = sanitizeVisualLessonBlueprint(aiResult.data, {
            lectureId: lecture.id,
            totalSlides,
            skippedLogisticsCount: totalSkippedLogistics,
            studySlides: chunkSlides,
          });

          chunkBlueprints.push(sanitizedChunk);

          for (const folder of sanitizedChunk.folders) {
            existingFoldersSummary.push({
              folderId: folder.folderId,
              folderTitle: folder.folderTitle,
              moduleTitles: folder.modules.map((m) => m.title),
            });
            for (const mod of folder.modules) {
              usedModuleIds.push(mod.moduleId);
            }
            nextFolderNumber++;
          }

          const lastSlideInChunk = chunkSlides[chunkSlides.length - 1];
          if (lastSlideInChunk && lastSlideInChunk.slideNumbers.length > 0) {
            lastSlideProcessed =
              lastSlideInChunk.slideNumbers[
                lastSlideInChunk.slideNumbers.length - 1
              ];
          }
        }

        const stitched = stitchChunkBlueprints({
          lectureId: lecture.id,
          lectureTitle: lecture.title,
          skippedLogisticsCount: totalSkippedLogistics,
          chunks: chunkBlueprints,
        });

        finalBlueprint = autoFlattenSingleModule(
          sanitizeVisualLessonBlueprint(stitched, {
            lectureId: lecture.id,
            totalSlides,
            skippedLogisticsCount: totalSkippedLogistics,
            studySlides: prepared.mergedSlides,
          })
        );
      }

      return persistVisualLesson({
        lectureId: lecture.id,
        blueprint: finalBlueprint,
        modelUsed,
        providerUsed,
      });
    })();

    inFlightGenerations.set(lectureId, generationPromise);
  }

  let savedLesson: SavedVisualLessonSummary;
  try {
    savedLesson = await generationPromise;
  } finally {
    if (
      !joinedExistingRun &&
      inFlightGenerations.get(lectureId) === generationPromise
    ) {
      inFlightGenerations.delete(lectureId);
    }
  }
  const progressRecord = await prisma.visualLessonProgress.findUnique({
    where: { lectureId_userId: { lectureId, userId } },
  });

  const response: VisualLessonReadyResponse = {
    status: "ready",
    blueprint: savedLesson.blueprint,
    progress: serializeVisualLessonProgress(progressRecord),
    meta: buildLessonMeta(savedLesson, joinedExistingRun),
  };

  return response;
}

/**
 * POST /api/v1/lectures/:id/visual-lesson/checkpoint
 * Evaluates deterministic (`click_node`, `multiple_choice`) or AI-graded
 * (`short_answer`) Draw-to-Unlock checkpoints and handles the 3-attempt
 * `revealSolution` safety valve.
 */
export async function submitCheckpointForUser(
  lectureId: string,
  userId: string,
  body: SubmitCheckpointRequest
): Promise<SubmitCheckpointResponse> {
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const lesson = await prisma.visualLesson.findUnique({
    where: { lectureId },
  });

  if (!lesson) {
    throw new NotFoundError(
      "Visual lesson has not been generated for this lecture yet."
    );
  }

  const blueprint = lesson.blueprintJson as unknown as VisualLessonBlueprint;

  let targetModule = null;
  for (const folder of blueprint.folders) {
    const found = folder.modules.find((m) => m.moduleId === body.moduleId);
    if (found) {
      targetModule = found;
      break;
    }
  }

  const targetStep =
    targetModule?.steps.find((s) => s.stepIndex === body.stepIndex) ??
    targetModule?.steps[body.stepIndex] ??
    null;

  const checkpoint = targetStep?.checkpoint ?? null;
  if (!targetModule || !targetStep || !checkpoint) {
    throw new NotFoundError("Checkpoint not found.");
  }

  if (!body.revealSolution && body.kind !== checkpoint.kind) {
    throw new BadRequestError("Checkpoint type mismatch.");
  }

  const existingProgressRecord = await prisma.visualLessonProgress.findUnique({
    where: { lectureId_userId: { lectureId, userId } },
  });
  const currentProgress = serializeVisualLessonProgress(existingProgressRecord);

  const stepKey = makeVisualStepKey(body.moduleId, body.stepIndex);
  const prevAttempts = currentProgress.checkpointAttempts[stepKey] ?? 0;
  const alreadyUnlocked = currentProgress.unlockedCheckpoints.includes(stepKey);

  // Safety Valve: revealSolution === true
  if (body.revealSolution) {
    if (
      !alreadyUnlocked &&
      prevAttempts < MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL
    ) {
      throw new BadRequestError(
        "Try answering at least 3 times before revealing the solution.",
        "REVEAL_NOT_UNLOCKED"
      );
    }

    const updatedUnlocked = alreadyUnlocked
      ? currentProgress.unlockedCheckpoints
      : [...currentProgress.unlockedCheckpoints, stepKey];

    const savedProgress = await prisma.visualLessonProgress.upsert({
      where: { lectureId_userId: { lectureId, userId } },
      create: {
        lectureId,
        userId,
        lastModuleId: body.moduleId,
        lastStepIndex: body.stepIndex,
        completedStepKeys:
          currentProgress.completedStepKeys as unknown as Prisma.InputJsonValue,
        unlockedCheckpoints:
          updatedUnlocked as unknown as Prisma.InputJsonValue,
        checkpointAttempts:
          currentProgress.checkpointAttempts as unknown as Prisma.InputJsonValue,
        flashcardStates:
          currentProgress.flashcardStates as unknown as Prisma.InputJsonValue,
      },
      update: {
        unlockedCheckpoints:
          updatedUnlocked as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      passed: false,
      score: 0,
      feedback: "Solution revealed — you can continue to the next step.",
      hint: "",
      attempts: prevAttempts,
      canRevealSolution: false,
      unlocked: true,
      explanation: checkpoint.explanationOnReveal,
      progress: serializeVisualLessonProgress(savedProgress),
    };
  }

  // Standard Grading
  const nextAttempt = prevAttempts + 1;
  let passed = false;
  let score = 0;
  let feedback = "";
  let hint = "";

  if (checkpoint.kind === "click_node") {
    if (!body.selectedNodeId) {
      throw new BadRequestError(
        "Please click a block on the diagram to submit your answer."
      );
    }
    passed = body.selectedNodeId === checkpoint.targetNodeId;
    score = passed ? 100 : 0;
    feedback = passed
      ? "Spot on — you identified the exact block for this step."
      : "That block isn't the target for this check. Re-read how each block participates in this step.";
    hint = passed ? "" : checkpoint.hint;
  } else if (checkpoint.kind === "multiple_choice") {
    if (body.selectedOptionIndex === undefined) {
      throw new BadRequestError(
        "Please choose an option before submitting your answer."
      );
    }
    passed = body.selectedOptionIndex === checkpoint.correctOptionIndex;
    score = passed ? 100 : 0;
    feedback = passed
      ? "Correct — you nailed the underlying mechanism."
      : "Not quite. Check the key idea for this step and try another option.";
    hint = passed ? "" : checkpoint.hint;
  } else {
    // short_answer via neutral rubric AI grader (checkpoint_grade_v2)
    const answerText = body.answerText?.trim() ?? "";
    if (!answerText) {
      throw new BadRequestError("Please write a short answer before submitting.");
    }

    const graderUserPrompt = buildCheckpointGraderUserPrompt({
      slideNumber: checkpoint.slideNumber,
      moduleTitle: targetModule.title,
      stepHeading: targetStep.heading,
      stepExplanation: targetStep.explanation,
      prompt: checkpoint.prompt,
      expectedAnswer:
        checkpoint.expectedAnswer ?? checkpoint.explanationOnReveal,
      defaultHint: checkpoint.hint,
      attemptNumber: nextAttempt,
      studentSubmission: answerText,
    });

    const graded = await AIHarness.run<CheckpointGraderResult>({
      task: "checkpoint_grade",
      promptVersion: CHECKPOINT_GRADER_PROMPT_VERSION,
      lectureId,
      slideNumber: checkpoint.slideNumber,
      systemPrompt: CHECKPOINT_GRADER_SYSTEM_PROMPT,
      userPrompt: graderUserPrompt,
      schema: CheckpointGraderResultSchema,
      temperature: 0.05,
      timeoutMs: 45_000,
    });

    score = Math.max(0, Math.min(100, Math.round(graded.data.score)));
    passed =
      graded.data.passed &&
      score >= VISUAL_LESSON_LIMITS.SHORT_ANSWER_PASS_SCORE;
    feedback = graded.data.feedback;
    hint = passed ? "" : graded.data.hint.trim() || checkpoint.hint;
  }

  const updatedAttempts: Record<string, number> = {
    ...currentProgress.checkpointAttempts,
    [stepKey]: nextAttempt,
  };

  const unlocked = passed || alreadyUnlocked;
  const updatedUnlocked =
    unlocked && !alreadyUnlocked
      ? [...currentProgress.unlockedCheckpoints, stepKey]
      : currentProgress.unlockedCheckpoints;

  const savedProgress = await prisma.visualLessonProgress.upsert({
    where: { lectureId_userId: { lectureId, userId } },
    create: {
      lectureId,
      userId,
      lastModuleId: body.moduleId,
      lastStepIndex: body.stepIndex,
      completedStepKeys:
        currentProgress.completedStepKeys as unknown as Prisma.InputJsonValue,
      unlockedCheckpoints:
        updatedUnlocked as unknown as Prisma.InputJsonValue,
      checkpointAttempts:
        updatedAttempts as unknown as Prisma.InputJsonValue,
      flashcardStates:
        currentProgress.flashcardStates as unknown as Prisma.InputJsonValue,
    },
    update: {
      checkpointAttempts:
        updatedAttempts as unknown as Prisma.InputJsonValue,
      unlockedCheckpoints:
        updatedUnlocked as unknown as Prisma.InputJsonValue,
    },
  });

  const canRevealSolution =
    !unlocked && nextAttempt >= MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL;

  return {
    passed,
    score,
    feedback,
    hint,
    attempts: nextAttempt,
    canRevealSolution,
    unlocked,
    ...(unlocked ? { explanation: checkpoint.explanationOnReveal } : {}),
    progress: serializeVisualLessonProgress(savedProgress),
  };
}

/**
 * PATCH /api/v1/lectures/:id/visual-lesson/progress
 * Upserts mutable student progress (`lastModuleId`, `lastStepIndex`,
 * deduplicated `completedStepKeys`, and `flashcardStates`).
 */
export async function updateVisualLessonProgressForUser(
  lectureId: string,
  userId: string,
  body: UpdateVisualLessonProgressRequest
): Promise<UpdateVisualLessonProgressResponse> {
  const lecture = await prisma.lecture.findFirst({
    where: { id: lectureId, userId },
    select: { id: true },
  });

  if (!lecture) {
    throw new NotFoundError("Lecture not found.");
  }

  const existingRecord = await prisma.visualLessonProgress.findUnique({
    where: { lectureId_userId: { lectureId, userId } },
  });
  const current = serializeVisualLessonProgress(existingRecord);

  const nextLastModuleId =
    body.lastModuleId !== undefined ? body.lastModuleId : current.lastModuleId;
  const nextLastStepIndex =
    body.lastStepIndex !== undefined
      ? body.lastStepIndex
      : current.lastStepIndex;

  const nextCompletedStepKeys = [...current.completedStepKeys];
  if (
    body.completedStepKey &&
    !nextCompletedStepKeys.includes(body.completedStepKey)
  ) {
    nextCompletedStepKeys.push(body.completedStepKey);
  }

  const nextFlashcardStates = { ...current.flashcardStates };
  if (body.flashcardUpdate) {
    nextFlashcardStates[body.flashcardUpdate.cardId] =
      body.flashcardUpdate.state;
  }

  const saved = await prisma.visualLessonProgress.upsert({
    where: { lectureId_userId: { lectureId, userId } },
    create: {
      lectureId,
      userId,
      lastModuleId: nextLastModuleId,
      lastStepIndex: nextLastStepIndex,
      completedStepKeys:
        nextCompletedStepKeys as unknown as Prisma.InputJsonValue,
      unlockedCheckpoints:
        current.unlockedCheckpoints as unknown as Prisma.InputJsonValue,
      checkpointAttempts:
        current.checkpointAttempts as unknown as Prisma.InputJsonValue,
      flashcardStates:
        nextFlashcardStates as unknown as Prisma.InputJsonValue,
    },
    update: {
      lastModuleId: nextLastModuleId,
      lastStepIndex: nextLastStepIndex,
      completedStepKeys:
        nextCompletedStepKeys as unknown as Prisma.InputJsonValue,
      flashcardStates:
        nextFlashcardStates as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    progress: serializeVisualLessonProgress(saved),
  };
}
