import "dotenv/config";
import assert from "node:assert/strict";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/db";
import {
  checkVisualLessonInvariants,
  rejectLogisticsModules,
} from "@/lib/visual-lesson/guards";
import { VisualLessonBlueprintSchema } from "@/lib/visual-lesson/schema";
import {
  makeVisualStepKey,
  VISUAL_LESSON_PROMPT_VERSION,
  VISUAL_LESSON_SCHEMA_VERSION,
  type SubmitCheckpointResponse,
  type UpdateVisualLessonProgressResponse,
  type VisualCheckpoint,
  type VisualLessonBlueprint,
  type VisualLessonReadyResponse,
  type VisualModule,
  type VisualStep,
} from "@/lib/visual-lesson/types";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

interface LocatedCheckpoint {
  mod: VisualModule;
  step: VisualStep;
  checkpoint: VisualCheckpoint;
}

function collectCheckpoints(blueprint: VisualLessonBlueprint): LocatedCheckpoint[] {
  const out: LocatedCheckpoint[] = [];
  for (const folder of blueprint.folders) {
    for (const mod of folder.modules) {
      for (const step of mod.steps) {
        if (step.checkpoint) {
          out.push({ mod, step, checkpoint: step.checkpoint });
        }
      }
    }
  }
  return out;
}

function buildWrongCheckpointPayload(loc: LocatedCheckpoint): Record<string, unknown> {
  const { mod, step, checkpoint } = loc;
  const base = {
    moduleId: mod.moduleId,
    stepIndex: step.stepIndex,
    kind: checkpoint.kind,
  };
  if (checkpoint.kind === "click_node") {
    const wrongNode =
      step.sceneState.nodes.find((n) => n.id !== checkpoint.targetNodeId)?.id ??
      "definitely_wrong_node_id";
    return { ...base, selectedNodeId: wrongNode };
  }
  if (checkpoint.kind === "multiple_choice") {
    const opts = checkpoint.options ?? [];
    const wrongIdx = opts.findIndex((_, idx) => idx !== checkpoint.correctOptionIndex);
    return { ...base, selectedOptionIndex: wrongIdx >= 0 ? wrongIdx : 99 };
  }
  return {
    ...base,
    answerText: "I think this is about unrelated database indexing and HTML colors.",
  };
}

function buildCorrectCheckpointPayload(loc: LocatedCheckpoint): Record<string, unknown> {
  const { mod, step, checkpoint } = loc;
  const base = {
    moduleId: mod.moduleId,
    stepIndex: step.stepIndex,
    kind: checkpoint.kind,
  };
  if (checkpoint.kind === "click_node") {
    return { ...base, selectedNodeId: checkpoint.targetNodeId };
  }
  if (checkpoint.kind === "multiple_choice") {
    return { ...base, selectedOptionIndex: checkpoint.correctOptionIndex };
  }
  return {
    ...base,
    answerText: checkpoint.expectedAnswer ?? checkpoint.explanationOnReveal,
  };
}

async function main(): Promise<void> {
  console.log(`\n=== Test 3: Live API, PostgreSQL & Real-PDF Integration (${BASE_URL}) ===\n`);

  // Locate existing ready real lecture ("Lecture 4 (Adv. ML)") and owning user
  const readyLectures = await prisma.lecture.findMany({
    where: { processingStatus: "ready" },
    include: {
      user: { select: { id: true, email: true, username: true } },
    },
    orderBy: [{ totalSlides: "desc" }, { createdAt: "desc" }],
  });

  const lecture =
    readyLectures.find((l) => /lecture\s*4/i.test(`${l.title} ${l.originalFileName}`)) ??
    readyLectures.find((l) => /adv.*ml/i.test(`${l.title} ${l.originalFileName}`)) ??
    readyLectures[0];

  assert.ok(lecture, "No ready Lecture found in PostgreSQL to run real-PDF verification.");
  console.log(
    `Target Lecture: "${lecture.title}" (id=${lecture.id}, totalSlides=${lecture.totalSlides}, skippedLogisticsSlides=${lecture.skippedLogisticsSlides})\n`
  );

  const sessionToken = await signSessionToken({
    sub: lecture.user.id,
    email: lecture.user.email,
    username: lecture.user.username,
  });
  const authHeaders = {
    Cookie: `${SESSION_COOKIE_NAME}=${sessionToken}`,
  };

  let generatedPayload: VisualLessonReadyResponse | null = null;
  let generationLatencyMs = 0;

  try {
    // -----------------------------------------------------------------------
    // 1. Auth, Ownership & Validation Guards
    // -----------------------------------------------------------------------
    await test("GET /visual-lesson without session cookie returns 401 UNAUTHORIZED", async () => {
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson`);
      assert.equal(res.status, 401);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.equal(json.error?.code, "UNAUTHORIZED");
    });

    await test("GET /visual-lesson for nonexistent lectureId with valid cookie returns 404 NOT_FOUND", async () => {
      const res = await fetch(`${BASE_URL}/api/v1/lectures/nonexistent_id/visual-lesson`, {
        headers: authHeaders,
      });
      assert.equal(res.status, 404);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.equal(json.error?.code, "NOT_FOUND");
    });

    await test("PATCH /visual-lesson/progress with invalid/empty body returns 400 VALIDATION_ERROR", async () => {
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/progress`, {
        method: "PATCH",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 400);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.equal(json.error?.code, "VALIDATION_ERROR");
    });

    await test("POST /visual-lesson/progress returns 405 (method restricted to PATCH per contract)", async () => {
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/progress`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 405);
    });

    // -----------------------------------------------------------------------
    // 2. Real-PDF Visual Lesson Generation (POST /visual-lesson)
    // -----------------------------------------------------------------------
    await test("POST /visual-lesson generates valid Adv. ML blueprint and persists VisualLesson + AiTelemetry rows", async () => {
      const t0 = Date.now();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      generationLatencyMs = Date.now() - t0;

      if (res.status !== 200) {
        const errText = await res.text();
        assert.fail(
          `Expected 200 from POST /visual-lesson, got ${res.status}: ${errText}`
        );
      }
      const body = (await res.json()) as VisualLessonReadyResponse;
      generatedPayload = body;

      assert.equal(body.status, "ready");
      assert.equal(body.blueprint.hasStudyContent, true);
      assert.ok(body.blueprint.folders.length >= 1, "Expected >= 1 folder in Adv. ML blueprint");
      assert.equal(body.blueprint.schemaVersion, VISUAL_LESSON_SCHEMA_VERSION);
      assert.equal(body.meta.promptVersion, VISUAL_LESSON_PROMPT_VERSION);

      // Zod schema verification
      const parsed = VisualLessonBlueprintSchema.parse(body.blueprint);
      assert.equal(parsed.pdfId, lecture.id);

      // Zero logistics modules & zero invariant violations
      const logisticsCheck = rejectLogisticsModules(body.blueprint);
      assert.equal(
        logisticsCheck.violations.length,
        0,
        `Logistics modules leaked: ${logisticsCheck.violations.join("; ")}`
      );
      const invariantViolations = checkVisualLessonInvariants(
        body.blueprint,
        lecture.totalSlides
      );
      assert.deepEqual(
        invariantViolations,
        [],
        `Invariant violations in persisted blueprint: ${invariantViolations.join("; ")}`
      );

      // Verify PostgreSQL VisualLesson row
      const dbLesson = await prisma.visualLesson.findUnique({
        where: { lectureId: lecture.id },
      });
      assert.ok(dbLesson, "VisualLesson row missing in PostgreSQL");
      assert.equal(dbLesson.hasStudyContent, true);
      assert.equal(dbLesson.folderCount, body.blueprint.folders.length);
      assert.ok(dbLesson.moduleCount >= 1);
      assert.ok(dbLesson.totalSteps + dbLesson.totalFlashcards >= 2);

      // Verify PostgreSQL AiTelemetry row
      const telemetryRow = await prisma.aiTelemetry.findFirst({
        where: {
          lectureId: lecture.id,
          task: "visual_lesson",
          success: true,
        },
        orderBy: { createdAt: "desc" },
      });
      assert.ok(telemetryRow, "AiTelemetry row for visual_lesson missing in PostgreSQL");
    });

    if (generatedPayload) {
      const bp = (generatedPayload as VisualLessonReadyResponse).blueprint;
      const meta = (generatedPayload as VisualLessonReadyResponse).meta;
      const engineCounts: Record<string, number> = {};
      const cpKindCounts: Record<string, number> = {};
      for (const f of bp.folders) {
        for (const m of f.modules) {
          engineCounts[m.visualType] = (engineCounts[m.visualType] ?? 0) + 1;
          for (const s of m.steps) {
            if (s.checkpoint) {
              cpKindCounts[s.checkpoint.kind] = (cpKindCounts[s.checkpoint.kind] ?? 0) + 1;
            }
          }
        }
      }

      console.log("\n  --- Real-PDF Quality Summary (Adv. ML) ---");
      console.log(`  Title:             ${bp.title}`);
      console.log(`  Model / Provider:  ${meta.modelUsed} / ${meta.providerUsed} (cached=${meta.cached})`);
      console.log(`  POST Latency:      ${generationLatencyMs}ms`);
      console.log(`  Folders / Modules: ${meta.folderCount} folders, ${meta.moduleCount} modules`);
      console.log(`  Steps / Cards:     ${meta.totalSteps} steps, ${meta.totalFlashcards} flashcards`);
      console.log(`  Skipped Logistics: ${bp.skippedLogisticsCount}`);
      console.log(`  Visual Engines:    ${JSON.stringify(engineCounts)}`);
      console.log(`  Checkpoints:       ${JSON.stringify(cpKindCounts)}`);
      for (const f of bp.folders) {
        console.log(
          `    [${f.folderId}] ${f.folderTitle} -> ${f.modules.map((m) => `${m.title} (${m.visualType})`).join(", ")}`
        );
      }
      console.log("  ------------------------------------------\n");
    }

    // -----------------------------------------------------------------------
    // 3. Instant $0 Cache Hit (GET & repeat POST)
    // -----------------------------------------------------------------------
    await test("GET /visual-lesson returns cached=true in <500ms", async () => {
      const t0 = Date.now();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson`, {
        headers: authHeaders,
      });
      const elapsed = Date.now() - t0;
      assert.equal(res.status, 200);
      const body = (await res.json()) as VisualLessonReadyResponse;
      assert.equal(body.status, "ready");
      assert.equal(body.meta.cached, true);
      assert.ok(elapsed < 500, `Expected GET cache hit < 500ms, got ${elapsed}ms`);
      console.log(`        (GET cache hit latency: ${elapsed}ms)`);
    });

    await test("GET /visual-lesson records AiTelemetry row with cacheHit=true", async () => {
      const beforeGet = new Date();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson`, {
        headers: authHeaders,
      });
      assert.equal(res.status, 200);
      // Small grace wait for non-blocking fire-and-forget telemetry write
      await new Promise((r) => setTimeout(r, 250));

      const cacheHitRow = await prisma.aiTelemetry.findFirst({
        where: {
          lectureId: lecture.id,
          task: "visual_lesson",
          cacheHit: true,
          createdAt: { gte: beforeGet },
        },
        orderBy: { createdAt: "desc" },
      });
      assert.ok(
        cacheHitRow,
        "Expected GET /visual-lesson to log an AiTelemetry row with cacheHit: true (see src/lib/visual-lesson/service.ts:getVisualLessonForUser)"
      );
    });

    await test("Repeat POST /visual-lesson (without force) returns cached=true in <500ms and logs AiTelemetry cacheHit=true", async () => {
      const beforePost = new Date();
      const t0 = Date.now();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const elapsed = Date.now() - t0;
      assert.equal(res.status, 200);
      const body = (await res.json()) as VisualLessonReadyResponse;
      assert.equal(body.meta.cached, true);
      assert.ok(elapsed < 500, `Expected POST cache hit < 500ms, got ${elapsed}ms`);

      await new Promise((r) => setTimeout(r, 250));
      const cacheHitRow = await prisma.aiTelemetry.findFirst({
        where: {
          lectureId: lecture.id,
          task: "visual_lesson",
          cacheHit: true,
          createdAt: { gte: beforePost },
        },
        orderBy: { createdAt: "desc" },
      });
      assert.ok(cacheHitRow, "Expected cached POST /visual-lesson to log AiTelemetry cacheHit: true");
      console.log(`        (POST cache hit latency: ${elapsed}ms)`);
    });

    // -----------------------------------------------------------------------
    // 4. Checkpoint & Progress Persistence
    // -----------------------------------------------------------------------
    assert.ok(generatedPayload, "Cannot run checkpoint/progress tests without generated blueprint");
    const blueprint = (generatedPayload as VisualLessonReadyResponse).blueprint;

    // Start from a clean VisualLessonProgress state for this user
    await prisma.visualLessonProgress.deleteMany({
      where: { lectureId: lecture.id, userId: lecture.user.id },
    });

    const checkpoints = collectCheckpoints(blueprint);
    const deterministicCps = checkpoints.filter(
      (c) => c.checkpoint.kind === "click_node" || c.checkpoint.kind === "multiple_choice"
    );
    const primaryCp = deterministicCps[0] ?? checkpoints[0];

    await test("Checkpoint wrong answers increment attempts, block premature reveal, and unlock safety valve after 3 attempts", async () => {
      assert.ok(primaryCp, "Generated Adv. ML blueprint contains no checkpoints to test");
      const wrongPayload = buildWrongCheckpointPayload(primaryCp);
      const stepKey = makeVisualStepKey(primaryCp.mod.moduleId, primaryCp.step.stepIndex);

      // Attempt 1 (wrong)
      const r1 = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/checkpoint`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(wrongPayload),
      });
      assert.equal(r1.status, 200);
      const d1 = (await r1.json()) as SubmitCheckpointResponse;
      assert.equal(d1.passed, false);
      assert.equal(d1.attempts, 1);
      assert.equal(d1.unlocked, false);
      assert.equal(d1.canRevealSolution, false);
      assert.ok(d1.hint.trim().length > 0, "Expected non-empty neutral hint on wrong answer");
      assert.equal(d1.explanation, undefined, "Explanation must not leak before unlock");
      assert.equal(d1.progress.checkpointAttempts[stepKey], 1);

      // Premature revealSolution before 3 attempts -> 400 REVEAL_NOT_UNLOCKED
      const rPremature = await fetch(
        `${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/checkpoint`,
        {
          method: "POST",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({
            moduleId: primaryCp.mod.moduleId,
            stepIndex: primaryCp.step.stepIndex,
            kind: primaryCp.checkpoint.kind,
            revealSolution: true,
          }),
        }
      );
      assert.equal(rPremature.status, 400);
      const prematureErr = (await rPremature.json()) as { error?: { code?: string } };
      assert.equal(prematureErr.error?.code, "REVEAL_NOT_UNLOCKED");

      // Attempt 2 (wrong)
      const r2 = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/checkpoint`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(wrongPayload),
      });
      assert.equal(r2.status, 200);
      const d2 = (await r2.json()) as SubmitCheckpointResponse;
      assert.equal(d2.attempts, 2);
      assert.equal(d2.canRevealSolution, false);

      // Attempt 3 (wrong) -> unlocks canRevealSolution
      const r3 = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/checkpoint`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(wrongPayload),
      });
      assert.equal(r3.status, 200);
      const d3 = (await r3.json()) as SubmitCheckpointResponse;
      assert.equal(d3.attempts, 3);
      assert.equal(d3.canRevealSolution, true);
      assert.equal(d3.unlocked, false);

      // Safety valve revealSolution: true
      const rReveal = await fetch(
        `${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/checkpoint`,
        {
          method: "POST",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({
            moduleId: primaryCp.mod.moduleId,
            stepIndex: primaryCp.step.stepIndex,
            kind: primaryCp.checkpoint.kind,
            revealSolution: true,
          }),
        }
      );
      assert.equal(rReveal.status, 200);
      const dReveal = (await rReveal.json()) as SubmitCheckpointResponse;
      assert.equal(dReveal.unlocked, true);
      assert.equal(dReveal.canRevealSolution, false);
      assert.ok(
        typeof dReveal.explanation === "string" && dReveal.explanation.trim().length > 0,
        "Expected explanationOnReveal when revealSolution succeeds"
      );
      assert.ok(dReveal.progress.unlockedCheckpoints.includes(stepKey));
    });

    // Test a second checkpoint with a correct answer if one exists
    const secondaryCp = checkpoints.find(
      (c) =>
        c.mod.moduleId !== primaryCp?.mod.moduleId ||
        c.step.stepIndex !== primaryCp?.step.stepIndex
    );
    if (secondaryCp) {
      await test(`Checkpoint correct answer (${secondaryCp.checkpoint.kind}) passes and unlocks immediately`, async () => {
        const payload = buildCorrectCheckpointPayload(secondaryCp);
        const stepKey = makeVisualStepKey(secondaryCp.mod.moduleId, secondaryCp.step.stepIndex);
        const res = await fetch(
          `${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/checkpoint`,
          {
            method: "POST",
            headers: { ...authHeaders, "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        assert.equal(res.status, 200);
        const data = (await res.json()) as SubmitCheckpointResponse;
        assert.equal(data.passed, true);
        assert.equal(data.unlocked, true);
        assert.ok(data.score >= 70);
        assert.ok(typeof data.explanation === "string" && data.explanation.length > 0);
        assert.ok(data.progress.unlockedCheckpoints.includes(stepKey));
      });
    }

    await test("PATCH /visual-lesson/progress persists completedStepKey and flashcardUpdate across follow-up GET", async () => {
      const firstMod = blueprint.folders[0]?.modules[0];
      assert.ok(firstMod, "Blueprint missing first module");

      const firstCardId =
        blueprint.folders
          .flatMap((f) => f.modules)
          .flatMap((m) => m.flashcards)[0]?.cardId ?? "fc_integration_test_1";

      const completedStepKey = makeVisualStepKey(firstMod.moduleId, 0);

      const patchRes = await fetch(
        `${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson/progress`,
        {
          method: "PATCH",
          headers: { ...authHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({
            lastModuleId: firstMod.moduleId,
            lastStepIndex: 1,
            completedStepKey,
            flashcardUpdate: {
              cardId: firstCardId,
              state: "got_it",
            },
          }),
        }
      );
      assert.equal(patchRes.status, 200);
      const patchData = (await patchRes.json()) as UpdateVisualLessonProgressResponse;
      assert.equal(patchData.progress.lastModuleId, firstMod.moduleId);
      assert.equal(patchData.progress.lastStepIndex, 1);
      assert.ok(patchData.progress.completedStepKeys.includes(completedStepKey));
      assert.equal(patchData.progress.flashcardStates[firstCardId], "got_it");

      // Follow-up GET verifies PostgreSQL persistence
      const getRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/visual-lesson`, {
        headers: authHeaders,
      });
      assert.equal(getRes.status, 200);
      const getData = (await getRes.json()) as VisualLessonReadyResponse;
      assert.equal(getData.progress.lastModuleId, firstMod.moduleId);
      assert.equal(getData.progress.lastStepIndex, 1);
      assert.ok(getData.progress.completedStepKeys.includes(completedStepKey));
      assert.equal(getData.progress.flashcardStates[firstCardId], "got_it");
    });
  } finally {
    // Always reset the user's VisualLessonProgress row so the browser opens fresh!
    await prisma.visualLessonProgress.deleteMany({
      where: { lectureId: lecture.id, userId: lecture.user.id },
    });
    console.log("  CLEAN Reset VisualLessonProgress row for owning user.");
    await prisma.$disconnect();
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});
