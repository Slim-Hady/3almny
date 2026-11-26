import "dotenv/config";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { AIHarness } from "@/lib/ai/harness";
import { prisma } from "@/lib/db";
import {
  checkExcalidrawPlanInvariants,
  sanitizeExcalidrawPlan,
  sanitizeHandwrittenMath,
} from "@/lib/excalidraw/guards";
import {
  allocateQaMarginSlot,
  compileExcalidrawPlan,
} from "@/lib/excalidraw/layout";
import {
  buildExcalidrawGradeUserPrompt,
  buildExcalidrawPlanRemediationPrompt,
  buildExcalidrawPlanUserPrompt,
  buildExcalidrawQaUserPrompt,
  EXCALIDRAW_GRADE_PROMPT_VERSION,
  EXCALIDRAW_GRADE_SYSTEM_PROMPT,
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
  EXCALIDRAW_LIMITS,
  VISUAL_PATTERNS,
  type BoardBounds,
  type CompiledExcalidrawBundle,
  type CompiledExcalidrawElement,
  type ExcalidrawTeachingPlan,
} from "@/lib/excalidraw/types";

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
// Zero-Dependency Valid RGB PNG Generator (zlib.deflateSync + CRC32 chunks)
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
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbPng(
  width: number,
  height: number,
  rgbPixels: Uint8Array
): Buffer {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // Filter type 0 (None)
    const srcStart = y * stride;
    raw.set(rgbPixels.subarray(srcStart, srcStart + stride), y * (stride + 1) + 1);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", idat),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function drawFilledRect(
  pixels: Uint8Array,
  imgW: number,
  imgH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  rgb: [number, number, number]
): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(imgW, Math.floor(x + w));
  const y1 = Math.min(imgH, Math.floor(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const idx = (py * imgW + px) * 3;
      pixels[idx] = rgb[0];
      pixels[idx + 1] = rgb[1];
      pixels[idx + 2] = rgb[2];
    }
  }
}

function createBlankWhitePngBase64(): string {
  const w = 240;
  const h = 160;
  const pixels = new Uint8Array(w * h * 3);
  pixels.fill(252);
  return encodeRgbPng(w, h, pixels).toString("base64");
}

function createMdpDiagramPngBase64(): string {
  const w = 360;
  const h = 180;
  const pixels = new Uint8Array(w * h * 3);
  // Warm paper background (#FAF6EE)
  drawFilledRect(pixels, w, h, 0, 0, w, h, [250, 246, 238]);
  // Left Agent box (coral border + soft fill)
  drawFilledRect(pixels, w, h, 24, 52, 104, 76, [24, 24, 27]);
  drawFilledRect(pixels, w, h, 28, 56, 96, 68, [232, 111, 81]);
  // Right Environment box (mint fill)
  drawFilledRect(pixels, w, h, 232, 52, 104, 76, [24, 24, 27]);
  drawFilledRect(pixels, w, h, 236, 56, 96, 68, [184, 224, 168]);
  // Top forward arrow (Action A_t)
  drawFilledRect(pixels, w, h, 132, 68, 96, 5, [24, 24, 27]);
  drawFilledRect(pixels, w, h, 220, 62, 10, 17, [24, 24, 27]);
  // Bottom return arrow (S_{t+1}, R_{t+1})
  drawFilledRect(pixels, w, h, 132, 108, 96, 5, [24, 24, 27]);
  drawFilledRect(pixels, w, h, 130, 102, 10, 17, [24, 24, 27]);

  return encodeRgbPng(w, h, pixels).toString("base64");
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

// Tiny 3-slide MDP fixture for cheap $0 prompt & harness probing
const MDP_FIXTURE_SLIDES = [
  {
    slideNumbers: [1],
    rawText:
      "Markov Decision Processes (MDPs)\nAn Agent observes state S_t, chooses action A_t, and the Environment transitions to next state S_{t+1} while emitting reward R_{t+1}.\nMarkov Property: P(S_{t+1}, R_{t+1} | S_t, A_t) depends only on the current state and action, not earlier history.",
    equationsLatex: ["P(S_{t+1}, R_{t+1} \\mid S_t, A_t)"],
    diagramDescription:
      "Cycle diagram: Agent sends A_t to Environment; Environment returns S_{t+1} and R_{t+1} back to Agent.",
  },
  {
    slideNumbers: [2],
    rawText:
      "Discounted Return G_t\nIn continuing tasks, total future return is G_t = R_{t+1} + \\gamma R_{t+2} + \\gamma^2 R_{t+3} + ... = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1}.\nThe discount factor \\gamma \\in [0, 1) ensures convergence of the infinite sum and encodes preference for earlier rewards.",
    equationsLatex: ["G_t = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1}"],
    diagramDescription:
      "Formula breakdown highlighting immediate reward R_{t+1}, discount factor gamma in [0,1), and infinite horizon convergence.",
  },
  {
    slideNumbers: [3],
    rawText:
      "Bellman Expectation Equation\nState-value function V^\\pi(s) = \\mathbb{E}_\\pi[R_{t+1} + \\gamma V^\\pi(S_{t+1}) \\mid S_t = s].\nValue decomposes recursively into immediate reward plus discounted value of the successor state.",
    equationsLatex: [
      "V^\\pi(s) = \\mathbb{E}_\\pi[R_{t+1} + \\gamma V^\\pi(S_{t+1}) \\mid S_t = s]",
    ],
    diagramDescription:
      "Backup tree showing current state s branching over actions a and successor states s'.",
  },
];

async function main(): Promise<void> {
  console.log("\n=== Gate 1: $0 Free-Gemini Prompt, Multimodal Vision & Harness Probe ===\n");
  console.log(`DEV_FREE_MODELS=${process.env.DEV_FREE_MODELS ?? "(unset)"}\n`);

  const state: {
    plan: ExcalidrawTeachingPlan | null;
    compiled: CompiledExcalidrawBundle | null;
  } = {
    plan: null,
    compiled: null,
  };

  try {
    // -------------------------------------------------------------------------
    // 1. excalidraw_plan Probe
    // -------------------------------------------------------------------------
    await test("AIHarness excalidraw_plan generates valid MDP plan, passes quality audit, and compiles with 0 overlaps & strict 3-col bounds", async () => {
      const userPrompt = buildExcalidrawPlanUserPrompt({
        lectureId: "probe_mdp_3slides",
        lectureTitle: "Markov Decision Processes (3-Slide Probe)",
        totalSlides: 3,
        skippedSlideNumbers: [],
        slidesPayload: MDP_FIXTURE_SLIDES,
      });

      const res = await AIHarness.run<ExcalidrawTeachingPlan>({
        task: "excalidraw_plan",
        promptVersion: EXCALIDRAW_PLAN_PROMPT_VERSION,
        systemPrompt: EXCALIDRAW_PLAN_SYSTEM_PROMPT,
        userPrompt,
        schema: ExcalidrawTeachingPlanSchema,
        invariants: [(p) => checkExcalidrawPlanInvariants(p, 3)],
        buildRemediationPrompt: buildExcalidrawPlanRemediationPrompt,
        temperature: 0.25,
        timeoutMs: 90_000,
        allowBestEffortAfterRetry: true,
      });

      console.log(
        `        [excalidraw_plan] provider=${res.provider} model=${res.model} latency=${res.latencyMs}ms retries=${res.retries} rawViolations=${res.invariantViolations.length}`
      );

      const sanitizedPlan = sanitizeExcalidrawPlan(res.data, {
        lectureId: "probe_mdp_3slides",
        lectureTitle: "Markov Decision Processes (3-Slide Probe)",
        totalSlides: 3,
        skippedSlideNumbers: [],
        studySlides: MDP_FIXTURE_SLIDES.map((s) => ({
          slideNumbers: s.slideNumbers,
          rawText: s.rawText,
          equationsLatex: s.equationsLatex,
          tablesMarkdown: [],
          diagramDescription: s.diagramDescription,
        })),
      });
      state.plan = sanitizedPlan;

      assert.equal(sanitizedPlan.hasStudyContent, true);
      assert.ok(sanitizedPlan.topics.length >= 1, "Expected >= 1 topic");
      assert.deepEqual(checkExcalidrawPlanInvariants(sanitizedPlan, 3), []);

      // Pedagogical quality audit
      let maxWordsInSpokenLine = 0;
      let popCheckCount = 0;
      for (const t of sanitizedPlan.topics) {
        assert.ok(VISUAL_PATTERNS.includes(t.visualPattern), `Invalid pattern: ${t.visualPattern}`);
        assert.ok(t.keyTakeaway.length >= 12, `keyTakeaway too short: "${t.keyTakeaway}"`);
        assert.ok(t.guidedCheckPrompt.length >= 12, "Missing guidedCheckPrompt");
        assert.ok(t.teachBackPrompt.length >= 12, "Missing teachBackPrompt");
        assert.ok(
          t.keyCriteria.length >= EXCALIDRAW_LIMITS.MIN_KEY_CRITERIA,
          "Expected >= 2 keyCriteria"
        );
        if (t.quickPopCheck) {
          popCheckCount++;
          assert.equal(t.quickPopCheck.options.length, 2);
        }
        for (const s of t.steps) {
          const words = s.spokenLine.trim().split(/\s+/).length;
          maxWordsInSpokenLine = Math.max(maxWordsInSpokenLine, words);
          assert.ok(words >= 4 && words <= 55, `spokenLine length out of sane range (${words} words): "${s.spokenLine}"`);
        }
      }

      console.log(
        `        [audit] topics=${sanitizedPlan.topics.length} patterns=[${sanitizedPlan.topics.map((t) => t.visualPattern).join(", ")}] popChecks=${popCheckCount} maxSpokenWords=${maxWordsInSpokenLine}`
      );

      // Compile with compileExcalidrawPlan & verify 0 overlaps + strict 3-col bounds
      const compiledBundle = compileExcalidrawPlan(sanitizedPlan);
      state.compiled = compiledBundle;
      const byId = new Map(compiledBundle.elements.map((e) => [e.id, e]));

      for (const el of compiledBundle.elements) {
        const b = getElementBounds(el);
        const src = el.customData?.source;
        if (src === "ai_spine") {
          assert.ok(b.x >= 0 && b.x + b.width <= 145, `Col 1 OOB: ${el.id}`);
        } else if (src === "ai_frame" || src === "ai_plan" || src === "ai_takeaway") {
          assert.ok(b.x >= 180 && b.x + b.width <= 1365, `Col 2 OOB: ${el.id}`);
        }
      }

      for (const ct of compiledBundle.topics) {
        const stepIds = new Set(ct.steps.flatMap((s) => s.elementIds));
        const nodes = Array.from(stepIds)
          .map((id) => byId.get(id)!)
          .filter((el) => el && el.id === el.customData?.nodeId);
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            assert.equal(
              boxesOverlap(getElementBounds(nodes[i]), getElementBounds(nodes[j])),
              false,
              `Node overlap in topic ${ct.topicNumber}: ${nodes[i].id} vs ${nodes[j].id}`
            );
          }
        }
      }
    });

    // -------------------------------------------------------------------------
    // 2. excalidraw_qa Probe
    // -------------------------------------------------------------------------
    await test("AIHarness excalidraw_qa returns crisp spokenAnswer + ccLine and compiles strictly inside Col 3 (x >= 1480)", async () => {
      assert.ok(state.plan && state.compiled, "Plan probe must succeed before QA probe");
      const topic = state.plan.topics[0];
      const compiledTopic = state.compiled.topics[0];
      const question = "Why does gamma need to be strictly less than 1 for infinite horizons?";

      const qaRes = await AIHarness.run<ExcalidrawQaAiOutput>({
        task: "excalidraw_qa",
        promptVersion: EXCALIDRAW_QA_PROMPT_VERSION,
        systemPrompt: EXCALIDRAW_QA_SYSTEM_PROMPT,
        userPrompt: buildExcalidrawQaUserPrompt({
          lectureTitle: "Markov Decision Processes (3-Slide Probe)",
          topic,
          currentStepId: topic.steps[0]?.stepId,
          question,
          relevantSlidesPayload: MDP_FIXTURE_SLIDES,
        }),
        schema: ExcalidrawQaAiOutputSchema,
        temperature: 0.2,
        timeoutMs: 45_000,
      });

      console.log(
        `        [excalidraw_qa] provider=${qaRes.provider} model=${qaRes.model} latency=${qaRes.latencyMs}ms miniNodes=${qaRes.data.miniNodes.length}`
      );
      console.log(`        [excalidraw_qa] ccLine="${sanitizeHandwrittenMath(qaRes.data.ccLine)}"`);

      assert.ok(qaRes.data.spokenAnswer.trim().length >= 15);
      assert.ok(qaRes.data.ccLine.trim().length >= 10);

      const slot = allocateQaMarginSlot({
        qaId: "qa_probe_1",
        topicNumber: topic.topicNumber,
        question,
        ccLine: sanitizeHandwrittenMath(qaRes.data.ccLine),
        miniNodes: qaRes.data.miniNodes.slice(0, 3),
        topicFrameBounds: compiledTopic.frameBounds,
        existingQaBottomY: 0,
      });

      assert.ok(
        slot.marginBounds.x >= 1480 &&
          slot.marginBounds.x + slot.marginBounds.width <= 1930,
        `Col 3 OOB: [${slot.marginBounds.x}..${slot.marginBounds.x + slot.marginBounds.width}]`
      );
      assert.equal(boxesOverlap(slot.marginBounds, compiledTopic.frameBounds), false);
    });

    // -------------------------------------------------------------------------
    // 3. excalidraw_grade Multimodal Vision Probe (Case A & Case B)
    // -------------------------------------------------------------------------
    const mdpTopicForGrading = state.plan?.topics[0] ?? {
      topicNumber: 1,
      title: "Agent-Environment MDP Loop",
      slideNumbers: [1],
      visualPattern: "cycle" as const,
      keyTakeaway:
        "Agent chooses Aₜ; Environment returns next state Sₜ₊₁ and reward Rₜ₊₁ depending only on current (Sₜ, Aₜ).",
      guidedCheckPrompt:
        "Draw the Agent-Environment interaction loop labeling Aₜ, Sₜ₊₁, and Rₜ₊₁ and explain the Markov property.",
      teachBackPrompt: "Teach the MDP interaction loop from scratch.",
      keyCriteria: [
        "Shows Agent sending Action Aₜ to Environment",
        "Shows Environment returning next state Sₜ₊₁ and reward Rₜ₊₁ to Agent",
        "Explains Markov property: next state and reward depend only on current state and action",
      ],
      quickPopCheck: null,
      steps: [],
    };

    // Use canonical MDP rubric for deterministic vision-grading probe consistency
    const gradingTopic = {
      ...mdpTopicForGrading,
      title: "Agent-Environment MDP Loop & Markov Property",
      guidedCheckPrompt:
        "Draw the Agent-Environment feedback loop with Action Aₜ, next state Sₜ₊₁, and reward Rₜ₊₁, and state the Markov property.",
      keyCriteria: [
        "Agent sends action Aₜ to the Environment",
        "Environment transitions to next state Sₜ₊₁ and emits reward Rₜ₊₁",
        "Markov property: transition depends only on current state Sₜ and action Aₜ",
      ],
    };

    await test("AIHarness excalidraw_grade Multimodal Vision Case A (blank PNG + vague transcript) => passed=false & score < 60", async () => {
      const blankPngBase64 = createBlankWhitePngBase64();
      assert.ok(Buffer.from(blankPngBase64, "base64").subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));

      const gradeRes = await AIHarness.run<ExcalidrawGradeAiOutput>({
        task: "excalidraw_grade",
        promptVersion: EXCALIDRAW_GRADE_PROMPT_VERSION,
        systemPrompt: EXCALIDRAW_GRADE_SYSTEM_PROMPT,
        userPrompt: buildExcalidrawGradeUserPrompt({
          mode: "GUIDED_CHECK",
          lectureTitle: "Markov Decision Processes (3-Slide Probe)",
          topics: [gradingTopic],
          transcript: "idk something moves",
          elementSummary: [{ type: "freedraw" }],
          hasBoardImage: true,
          relevantSlidesPayload: [MDP_FIXTURE_SLIDES[0]],
        }),
        images: [{ mimeType: "image/png", dataBase64: blankPngBase64 }],
        schema: ExcalidrawGradeAiOutputSchema,
        temperature: 0.15,
        timeoutMs: 60_000,
      });

      const score = Math.round(gradeRes.data.score);
      const passedGrade = score >= EXCALIDRAW_LIMITS.GUIDED_CHECK_PASS_SCORE;
      console.log(
        `        [grade Case A] provider=${gradeRes.provider} model=${gradeRes.model} latency=${gradeRes.latencyMs}ms score=${score} passed=${passedGrade} missing=${gradeRes.data.missingLinks.length}`
      );

      assert.equal(passedGrade, false, `Case A should fail, got score=${score}`);
      assert.ok(score < 60, `Case A expected score < 60, got ${score}`);
      assert.ok(gradeRes.data.missingLinks.length >= 1, "Case A should list missingLinks");
      assert.ok(gradeRes.data.gentleHint.trim().length > 0, "Case A should provide gentleHint");
    });

    await test("AIHarness excalidraw_grade Multimodal Vision Case B (valid MDP diagram PNG + clear transcript) => passed=true & score >= 70", async () => {
      const diagramPngBase64 = createMdpDiagramPngBase64();

      const gradeRes = await AIHarness.run<ExcalidrawGradeAiOutput>({
        task: "excalidraw_grade",
        promptVersion: EXCALIDRAW_GRADE_PROMPT_VERSION,
        systemPrompt: EXCALIDRAW_GRADE_SYSTEM_PROMPT,
        userPrompt: buildExcalidrawGradeUserPrompt({
          mode: "GUIDED_CHECK",
          lectureTitle: "Markov Decision Processes (3-Slide Probe)",
          topics: [gradingTopic],
          transcript:
            "Agent picks action A_t, Environment transitions to S_{t+1} and emits reward R_{t+1} depending only on current state and action",
          elementSummary: [
            { type: "rectangle", text: "Agent" },
            { type: "arrow", text: "Action A_t" },
            { type: "rectangle", text: "Environment" },
            { type: "arrow", text: "S_{t+1}, R_{t+1} (depends only on S_t, A_t)" },
          ],
          hasBoardImage: true,
          relevantSlidesPayload: [MDP_FIXTURE_SLIDES[0]],
        }),
        images: [{ mimeType: "image/png", dataBase64: diagramPngBase64 }],
        schema: ExcalidrawGradeAiOutputSchema,
        temperature: 0.15,
        timeoutMs: 60_000,
      });

      const score = Math.round(gradeRes.data.score);
      const passedGrade = score >= EXCALIDRAW_LIMITS.GUIDED_CHECK_PASS_SCORE;
      console.log(
        `        [grade Case B] provider=${gradeRes.provider} model=${gradeRes.model} latency=${gradeRes.latencyMs}ms score=${score} passed=${passedGrade} strengths=${gradeRes.data.strengths.length}`
      );

      assert.equal(passedGrade, true, `Case B should pass, got score=${score}`);
      assert.ok(score >= 70, `Case B expected score >= 70, got ${score}`);
      assert.ok(gradeRes.data.strengths.length >= 1, "Case B should cite specific strengths");
    });
  } finally {
    // Allow non-blocking telemetry writes to flush before closing Prisma pool
    await new Promise((r) => setTimeout(r, 400));
    await prisma.$disconnect();
  }

  console.log(`\nGate 1 Summary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal Gate 1 error:", err);
  process.exit(1);
});
