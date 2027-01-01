import "dotenv/config";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import zlib from "node:zlib";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/db";
import {
  checkExcalidrawPlanInvariants,
  isLogisticsTopicTitle,
} from "@/lib/excalidraw/guards";
import { ExcalidrawTeachingPlanSchema } from "@/lib/excalidraw/schema";
import {
  EXCALIDRAW_PLAN_PROMPT_VERSION,
  EXCALIDRAW_SCHEMA_VERSION,
  type BoardBounds,
  type CompiledExcalidrawElement,
  type ExcalidrawGradeResponse,
  type ExcalidrawQaResponse,
  type GenerateExcalidrawPlanResponse,
  type GetExcalidrawReadyResponse,
  type SaveExcalidrawSessionResponse,
} from "@/lib/excalidraw/types";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3005";
const PREFERRED_LECTURE_ID = "lec_c8c7a1063f5c536f067497a4";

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

// ---------------------------------------------------------------------------
// Zero-Dependency Valid RGB PNG Generator (for live multimodal POST /grade)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createSketchPngBase64(): string {
  const w = 320;
  const h = 160;
  const pixels = new Uint8Array(w * h * 3);
  const fill = (
    x: number,
    y: number,
    bw: number,
    bh: number,
    rgb: [number, number, number]
  ) => {
    for (let py = y; py < Math.min(h, y + bh); py++) {
      for (let px = x; px < Math.min(w, x + bw); px++) {
        const idx = (py * w + px) * 3;
        pixels[idx] = rgb[0];
        pixels[idx + 1] = rgb[1];
        pixels[idx + 2] = rgb[2];
      }
    }
  };
  fill(0, 0, w, h, [250, 246, 238]);
  fill(20, 44, 96, 68, [232, 111, 81]);
  fill(204, 44, 96, 68, [184, 224, 168]);
  fill(120, 66, 80, 5, [24, 24, 27]);
  fill(120, 92, 80, 5, [24, 24, 27]);

  const stride = w * 3;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(pixels.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", zlib.deflateSync(raw)),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

function getElementBounds(el: CompiledExcalidrawElement): BoardBounds {
  if (el.points && el.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [px, py] of el.points) {
      minX = Math.min(minX, el.x + px);
      minY = Math.min(minY, el.y + py);
      maxX = Math.max(maxX, el.x + px);
      maxY = Math.max(maxY, el.y + py);
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(0, maxX - minX),
      height: Math.max(0, maxY - minY),
    };
  }
  return { x: el.x, y: el.y, width: el.width, height: el.height };
}

function boxesOverlap(a: BoardBounds, b: BoardBounds): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

async function main(): Promise<void> {
  console.log(`\n=== Gate 2: Real Lecture 4 End-to-End API, Caching & Mode Isolation (${BASE_URL}) ===\n`);

  // Locate target Lecture 4 (Adv. ML, 29 slides, lec_c8c7a1063f5c536f067497a4) and owning user
  let lecture = await prisma.lecture.findUnique({
    where: { id: PREFERRED_LECTURE_ID },
    include: {
      user: { select: { id: true, email: true, username: true } },
    },
  });

  if (!lecture) {
    const readyLectures = await prisma.lecture.findMany({
      where: { processingStatus: "ready" },
      include: {
        user: { select: { id: true, email: true, username: true } },
      },
      orderBy: [{ totalSlides: "desc" }, { createdAt: "desc" }],
    });
    lecture =
      readyLectures.find((l) => /lecture\s*4/i.test(`${l.title} ${l.originalFileName}`)) ??
      readyLectures[0] ??
      null;
  }

  assert.ok(lecture, "Target Lecture 4 not found in PostgreSQL.");
  assert.equal(lecture.processingStatus, "ready", "Target lecture must be ready.");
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

  const state: {
    planResp: GenerateExcalidrawPlanResponse | null;
    generationMs: number;
    getCacheMs: number;
    postCacheMs: number;
  } = {
    planResp: null,
    generationMs: 0,
    getCacheMs: 0,
    postCacheMs: 0,
  };

  // Start with clean ExcalidrawSession rows for this lecture/user so mode isolation checks are deterministic
  await prisma.excalidrawSession.deleteMany({
    where: { lectureId: lecture.id, userId: lecture.user.id },
  });

  try {
    // -------------------------------------------------------------------------
    // 1. Auth & Ownership Guards (401 UNAUTHORIZED, 404 NOT_FOUND)
    // -------------------------------------------------------------------------
    await test("GET /excalidraw without cookie returns 401 UNAUTHORIZED", async () => {
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw`);
      assert.equal(res.status, 401);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.equal(json.error?.code, "UNAUTHORIZED");
    });

    await test("GET /excalidraw with nonexistent lectureId returns 404 NOT_FOUND", async () => {
      const res = await fetch(`${BASE_URL}/api/v1/lectures/nonexistent_lec_id/excalidraw`, {
        headers: authHeaders,
      });
      assert.equal(res.status, 404);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.equal(json.error?.code, "NOT_FOUND");
    });

    // -------------------------------------------------------------------------
    // 2. POST /plan on Real Lecture 4 (Adv. ML, 29 slides)
    // -------------------------------------------------------------------------
    await test("POST /plan generates (or serves cached) Lecture 4 plan with 0 logistics topics, pattern diversity, 0 overlaps, and strict 3-col bounds", async () => {
      const t0 = performance.now();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw/plan`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      state.generationMs = Math.round(performance.now() - t0);

      if (res.status !== 200) {
        const errBody = await res.text();
        assert.fail(`POST /plan returned ${res.status}: ${errBody}`);
      }

      const body = (await res.json()) as GenerateExcalidrawPlanResponse;
      state.planResp = body;

      assert.equal(body.status, "ready");
      assert.equal(body.plan.hasStudyContent, true);
      assert.equal(body.plan.schemaVersion, EXCALIDRAW_SCHEMA_VERSION);
      assert.equal(body.meta.promptVersion, EXCALIDRAW_PLAN_PROMPT_VERSION);
      assert.ok(body.plan.topics.length >= 2 && body.plan.topics.length <= 8, `Unexpected topic count: ${body.plan.topics.length}`);

      // Zod validation
      ExcalidrawTeachingPlanSchema.parse(body.plan);

      // Zero logistics topics
      for (const topic of body.plan.topics) {
        assert.equal(
          isLogisticsTopicTitle(topic.title),
          false,
          `Logistics topic leaked: "${topic.title}"`
        );
      }

      // Pattern diversity
      const distinctPatterns = new Set(body.plan.topics.map((t) => t.visualPattern));
      assert.ok(
        distinctPatterns.size >= 2,
        `Expected >= 2 distinct visual patterns across ${body.plan.topics.length} topics, got [${Array.from(distinctPatterns).join(", ")}]`
      );

      // Domain invariant check
      const inv = checkExcalidrawPlanInvariants(body.plan, lecture!.totalSlides);
      assert.deepEqual(inv, [], `Invariant violations: ${inv.join("; ")}`);

      // Strict 3-column bounds, 0 node-node overlaps, 100% valid bindings, takeaway strips
      const byId = new Map(body.compiled.elements.map((e) => [e.id, e]));
      for (const el of body.compiled.elements) {
        const b = getElementBounds(el);
        const src = el.customData?.source;
        if (src === "ai_spine") {
          assert.ok(
            b.x >= 0 && b.x + b.width <= 145,
            `Col 1 OOB on ${el.id}: [${b.x}..${b.x + b.width}]`
          );
        } else if (src === "ai_frame" || src === "ai_plan" || src === "ai_takeaway") {
          assert.ok(
            b.x >= 180 && b.x + b.width <= 1365,
            `Col 2 OOB on ${el.id}: [${b.x}..${b.x + b.width}]`
          );
        }
        if (el.type === "arrow") {
          if (el.startBinding) {
            assert.ok(byId.has(el.startBinding.elementId), `Dangling startBinding on ${el.id}`);
          }
          if (el.endBinding) {
            assert.ok(byId.has(el.endBinding.elementId), `Dangling endBinding on ${el.id}`);
          }
        }
      }

      let totalCollisions = 0;
      for (const ct of body.compiled.topics) {
        assert.ok(ct.takeawayElementIds.length >= 2, `Topic ${ct.topicNumber} missing takeaway strip`);
        const stepIds = new Set(ct.steps.flatMap((s) => s.elementIds));
        const nodes = Array.from(stepIds)
          .map((id) => byId.get(id)!)
          .filter((el) => el && el.id === el.customData?.nodeId);
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            if (boxesOverlap(getElementBounds(nodes[i]), getElementBounds(nodes[j]))) {
              totalCollisions++;
            }
          }
        }
      }
      assert.equal(totalCollisions, 0, `Detected ${totalCollisions} node-node overlaps in Lecture 4 plan`);

      // Verify PostgreSQL ExcalidrawPlan row exists
      const dbPlan = await prisma.excalidrawPlan.findUnique({
        where: { lectureId: lecture!.id },
      });
      assert.ok(dbPlan, "ExcalidrawPlan row missing in PostgreSQL");
      assert.equal(dbPlan.topicCount, body.plan.topics.length);

      console.log("\n  --- Real Lecture 4 Plan Quality Stats ---");
      console.log(`  Title:             ${body.plan.title}`);
      console.log(`  Model / Provider:  ${body.meta.modelUsed} / ${body.meta.providerUsed} (cached=${body.cached})`);
      console.log(`  POST Latency:      ${state.generationMs}ms`);
      console.log(`  Topics / Elements: ${body.plan.topics.length} topics, ${body.compiled.elements.length} elements, 0 collisions`);
      console.log(`  Patterns Used:     [${Array.from(distinctPatterns).join(", ")}]`);
      for (const t of body.plan.topics) {
        const nodeCount = t.steps.reduce((acc, s) => acc + s.nodes.length, 0);
        console.log(
          `    [${String(t.topicNumber).padStart(2, "0")}] ${t.title} | pattern=${t.visualPattern} | slides=${JSON.stringify(t.slideNumbers)} | steps=${t.steps.length} | nodes=${nodeCount} | popCheck=${t.quickPopCheck ? "yes" : "no"}`
        );
      }
      console.log("  -----------------------------------------\n");
    });

    // -------------------------------------------------------------------------
    // 3. Instant $0 Cache Hits: Repeat GET /excalidraw & Repeat POST /plan (< 80ms)
    // -------------------------------------------------------------------------
    await test("Repeat GET /excalidraw returns cached=true in < 80ms ($0)", async () => {
      // Warm up single GET if Next.js hasn't JIT'd the ready branch yet
      const warm = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw`, {
        headers: authHeaders,
      });
      assert.equal(warm.status, 200);

      const t0 = performance.now();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw`, {
        headers: authHeaders,
      });
      state.getCacheMs = Math.round(performance.now() - t0);
      assert.equal(res.status, 200);
      const body = (await res.json()) as GetExcalidrawReadyResponse;
      assert.equal(body.status, "ready");
      assert.equal(body.cached, true);
      assert.equal(body.meta.cached, true);
      console.log(`        (GET /excalidraw cache hit latency: ${state.getCacheMs}ms)`);
      assert.ok(
        state.getCacheMs < 80,
        `Expected cached GET /excalidraw < 80ms, got ${state.getCacheMs}ms`
      );
    });

    await test("Repeat POST /plan returns cached=true in < 80ms ($0)", async () => {
      const t0 = performance.now();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw/plan`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ forceRegenerate: false }),
      });
      state.postCacheMs = Math.round(performance.now() - t0);
      assert.equal(res.status, 200);
      const body = (await res.json()) as GenerateExcalidrawPlanResponse;
      assert.equal(body.status, "ready");
      assert.equal(body.cached, true);
      assert.equal(body.meta.cached, true);
      console.log(`        (POST /plan cache hit latency: ${state.postCacheMs}ms)`);
      assert.ok(
        state.postCacheMs < 80,
        `Expected cached POST /plan < 80ms, got ${state.postCacheMs}ms`
      );
    });

    // -------------------------------------------------------------------------
    // 4. Zero-Spend Empty Grade Guard (400 EMPTY_SUBMISSION, 0 AI calls)
    // -------------------------------------------------------------------------
    await test("POST /grade with empty transcript and no PNG returns 400 EMPTY_SUBMISSION (0 AI calls)", async () => {
      const t0 = performance.now();
      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw/grade`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "GUIDED_CHECK",
          topicNumber: 1,
          transcript: "   ",
        }),
      });
      const elapsed = Math.round(performance.now() - t0);
      assert.equal(res.status, 400);
      const json = (await res.json()) as { error?: { code?: string } };
      assert.equal(json.error?.code, "EMPTY_SUBMISSION");
      console.log(`        (Empty submission rejected in ${elapsed}ms with 400 EMPTY_SUBMISSION)`);
    });

    // -------------------------------------------------------------------------
    // 5. Mode Isolation across LIVE_TUTOR, GUIDED_CHECK, TEACH_BACK (PUT /session)
    // -------------------------------------------------------------------------
    await test("PUT /session isolates LIVE_TUTOR, GUIDED_CHECK, and TEACH_BACK cleanly across follow-up GET", async () => {
      const saveMode = async (
        mode: "LIVE_TUTOR" | "GUIDED_CHECK" | "TEACH_BACK",
        markerId: string,
        topicIdx: number,
        stepIdx: number
      ) => {
        const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw/session`, {
          method: "PUT",
          headers: {
            ...authHeaders,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode,
            elements: [
              {
                id: markerId,
                type: "rectangle",
                x: 100,
                y: 100,
                width: 120,
                height: 60,
                customData: { source: "student", topicNumber: topicIdx + 1 },
              },
            ],
            transcript: [
              {
                id: `tr_${mode}`,
                role: "student",
                text: `Marker transcript for ${mode}`,
                timestamp: new Date().toISOString(),
              },
            ],
            lastTopicIndex: topicIdx,
            lastStepIndex: stepIdx,
          }),
        });
        assert.equal(res.status, 200);
        const body = (await res.json()) as SaveExcalidrawSessionResponse;
        assert.equal(body.saved, true);
        assert.equal(body.session.mode, mode);
      };

      await saveMode("LIVE_TUTOR", "el_live_only", 0, 1);
      await saveMode("GUIDED_CHECK", "el_guided_only", 1, 0);
      await saveMode("TEACH_BACK", "el_teach_only", 2, 0);

      const getRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw`, {
        headers: authHeaders,
      });
      assert.equal(getRes.status, 200);
      const getData = (await getRes.json()) as GetExcalidrawReadyResponse;

      assert.equal(getData.sessions.LIVE_TUTOR.elements[0]?.id, "el_live_only");
      assert.equal(getData.sessions.LIVE_TUTOR.lastStepIndex, 1);
      assert.equal(getData.sessions.GUIDED_CHECK.elements[0]?.id, "el_guided_only");
      assert.equal(getData.sessions.GUIDED_CHECK.lastTopicIndex, 1);
      assert.equal(getData.sessions.TEACH_BACK.elements[0]?.id, "el_teach_only");
      assert.equal(getData.sessions.TEACH_BACK.lastTopicIndex, 2);
    });

    // -------------------------------------------------------------------------
    // 6. Live POST /qa -> Valid Col 3 qaEntry & Persistence in LIVE_TUTOR
    // -------------------------------------------------------------------------
    await test("Live POST /qa returns valid Col 3 qaEntry (x >= 1480) and persists to LIVE_TUTOR session", async () => {
      assert.ok(state.planResp, "Plan must be ready before POST /qa");
      const firstTopic = state.planResp.plan.topics[0];
      const firstCompiledTopic = state.planResp.compiled.topics[0];
      const firstNodeId = firstTopic.steps.flatMap((s) => s.nodes)[0]?.id;

      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw/qa`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topicNumber: firstTopic.topicNumber,
          question: `What is the main intuition behind ${firstTopic.title} and why does it matter for exams?`,
          currentStepId: firstTopic.steps[0]?.stepId,
          existingQaCount: 0,
          existingQaBottomY: 0,
          anchorNodeId: firstNodeId,
        }),
      });

      if (res.status !== 200) {
        assert.fail(`POST /qa returned ${res.status}: ${await res.text()}`);
      }
      const body = (await res.json()) as ExcalidrawQaResponse;
      assert.ok(body.qaEntry.qaId.startsWith("qa_"));
      assert.ok(body.spokenAnswer.trim().length >= 15);
      assert.ok(body.ccLine.trim().length >= 10);
      assert.ok(
        body.marginBounds.x >= 1480 &&
          body.marginBounds.x + body.marginBounds.width <= 1930,
        `Q&A marginBounds OOB: [${body.marginBounds.x}..${body.marginBounds.x + body.marginBounds.width}]`
      );
      assert.equal(boxesOverlap(body.marginBounds, firstCompiledTopic.frameBounds), false);

      console.log(
        `        [POST /qa] provider=${body.meta.providerUsed} model=${body.meta.modelUsed} latency=${body.meta.latencyMs}ms x=${body.marginBounds.x} y=${body.marginBounds.y}`
      );

      // Verify persistence in LIVE_TUTOR session without touching GUIDED_CHECK or TEACH_BACK
      const getRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw`, {
        headers: authHeaders,
      });
      const getData = (await getRes.json()) as GetExcalidrawReadyResponse;
      assert.ok(
        getData.sessions.LIVE_TUTOR.qaBoxes.some((q) => q.qaId === body.qaEntry.qaId),
        "Persisted qaEntry not found in LIVE_TUTOR session"
      );
      assert.equal(getData.sessions.TEACH_BACK.qaBoxes.length, 0);
    });

    // -------------------------------------------------------------------------
    // 7. Live POST /grade (with real PNG + transcript) -> Valid Grade & Persistence
    // -------------------------------------------------------------------------
    await test("Live POST /grade (PNG + transcript) returns valid multimodal grade and persists lastGrade cleanly", async () => {
      assert.ok(state.planResp, "Plan must be ready before POST /grade");
      const firstTopic = state.planResp.plan.topics[0];
      const pngBase64 = createSketchPngBase64();

      const res = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw/grade`, {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "GUIDED_CHECK",
          topicNumber: firstTopic.topicNumber,
          boardPngBase64: `data:image/png;base64,${pngBase64}`,
          transcript: `In ${firstTopic.title}: ${firstTopic.keyTakeaway}. Key criteria include ${firstTopic.keyCriteria.join("; ")}.`,
          elementSummary: firstTopic.steps.flatMap((s) =>
            s.nodes.map((n) => ({ type: "rectangle", text: n.label }))
          ),
        }),
      });

      if (res.status !== 200) {
        assert.fail(`POST /grade returned ${res.status}: ${await res.text()}`);
      }
      const body = (await res.json()) as ExcalidrawGradeResponse;
      assert.equal(body.grade.mode, "GUIDED_CHECK");
      assert.equal(body.grade.topicNumber, firstTopic.topicNumber);
      assert.ok(
        Number.isInteger(body.grade.score) && body.grade.score >= 0 && body.grade.score <= 100,
        `Invalid score: ${body.grade.score}`
      );
      assert.ok(Array.isArray(body.grade.strengths));
      assert.ok(Array.isArray(body.grade.missingLinks));
      assert.ok(body.grade.gentleHint.trim().length > 0);
      assert.ok(body.grade.spokenFeedback.trim().length > 0);
      assert.ok(body.grade.almyMood === "cheering" || body.grade.almyMood === "hint");

      console.log(
        `        [POST /grade] provider=${body.meta.providerUsed} model=${body.meta.modelUsed} latency=${body.meta.latencyMs}ms score=${body.grade.score} passed=${body.grade.passed} mood=${body.grade.almyMood}`
      );

      // Verify persistence in GUIDED_CHECK while LIVE_TUTOR remains untouched
      const getRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture!.id}/excalidraw`, {
        headers: authHeaders,
      });
      const getData = (await getRes.json()) as GetExcalidrawReadyResponse;
      assert.equal(getData.sessions.GUIDED_CHECK.lastGrade?.score, body.grade.score);
      assert.equal(getData.sessions.GUIDED_CHECK.examReadinessScore, body.grade.score);
      assert.equal(getData.sessions.LIVE_TUTOR.lastGrade, null);
    });
  } finally {
    // Cleanup ONLY temporary ExcalidrawSession rows; KEEP cached ExcalidrawPlan for instant load!
    const deleted = await prisma.excalidrawSession.deleteMany({
      where: { lectureId: lecture.id, userId: lecture.user.id },
    });
    console.log(
      `  CLEAN Deleted ${deleted.count} temporary ExcalidrawSession row(s); preserved cached ExcalidrawPlan for Lecture 4.`
    );
    await prisma.$disconnect();
  }

  console.log(`\nGate 2 Summary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal Gate 2 error:", err);
  process.exit(1);
});
