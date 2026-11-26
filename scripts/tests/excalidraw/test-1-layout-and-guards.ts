import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import {
  checkExcalidrawPlanInvariants,
  chunkExcalidrawStudySlides,
  isLogisticsTopicTitle,
  prepareExcalidrawStudySlides,
  sanitizeExcalidrawPlan,
  sanitizeHandwrittenMath,
  stitchExcalidrawChunkPlans,
  type RawExcalidrawSlideInput,
} from "@/lib/excalidraw/guards";
import {
  allocateQaMarginSlot,
  compileExcalidrawPlan,
} from "@/lib/excalidraw/layout";
import {
  ExcalidrawGradeAiOutputSchema,
  ExcalidrawGradeRequestSchema,
  ExcalidrawQaAiOutputSchema,
  ExcalidrawQaRequestSchema,
  ExcalidrawTeachingPlanSchema,
  GenerateExcalidrawPlanRequestSchema,
  SaveExcalidrawSessionRequestSchema,
} from "@/lib/excalidraw/schema";
import {
  BOARD_GRID,
  EXCALIDRAW_LIMITS,
  EXCALIDRAW_SCHEMA_VERSION,
  VISUAL_PATTERNS,
  type BoardBounds,
  type CompiledExcalidrawElement,
  type ExcalidrawTeachingPlan,
  type ExcalidrawTopicSpec,
  type VisualPattern,
} from "@/lib/excalidraw/types";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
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

function buildTopicFixture(
  topicNumber: number,
  visualPattern: VisualPattern
): ExcalidrawTopicSpec {
  const prefix = `t${topicNumber}`;
  const isCompare = visualPattern === "compare";
  const isFormula = visualPattern === "formula_breakdown";

  const nodesStep1 = [
    {
      id: `${prefix}_n1`,
      label: isFormula ? "V(s) = E[Rₜ₊₁ + γV(Sₜ₊₁)]" : `Root ${visualPattern}`,
      sublabel: isFormula ? "Bellman expectation equation" : "Core anchor concept",
      kind: isFormula ? ("formula_dark" as const) : ("hero" as const),
      color: isFormula ? ("dark" as const) : ("coral" as const),
      ...(isCompare ? { group: "left" as const } : {}),
    },
    {
      id: `${prefix}_n2`,
      label: `Branch A (${visualPattern})`,
      sublabel: "Immediate reward Rₜ₊₁",
      kind: "step" as const,
      color: "mint" as const,
      ...(isCompare ? { group: "right" as const } : {}),
    },
  ];

  const nodesStep2 = [
    {
      id: `${prefix}_n3`,
      label: "Discount Factor γ ∈ [0,1)",
      sublabel: "Weights future value",
      kind: "callout" as const,
      color: "butter" as const,
      ...(isCompare ? { group: "left" as const } : {}),
    },
    {
      id: `${prefix}_n4`,
      label: "Converges?",
      sublabel: "Check γ < 1",
      kind: "decision" as const,
      color: "ochre" as const,
      ...(isCompare ? { group: "right" as const } : {}),
    },
  ];

  const nodesStep3 = [
    {
      id: `${prefix}_n5`,
      label: "Key Note: Markov property",
      sublabel: "Future depends only on Sₜ",
      kind: "free_label" as const,
      color: "lavender" as const,
      ...(isCompare ? { group: "left" as const } : {}),
    },
    {
      id: `${prefix}_n6`,
      label: "Optimal Policy π*",
      sublabel: "Maximizes expected return Gₜ",
      kind: "step" as const,
      color: "rose" as const,
      ...(isCompare ? { group: "right" as const } : {}),
    },
  ];

  return {
    topicNumber,
    title: `Pattern ${topicNumber}: ${visualPattern.replace("_", " ")}`,
    slideNumbers: [topicNumber * 2, topicNumber * 2 + 1],
    visualPattern,
    keyTakeaway: `Takeaway for ${visualPattern}: Sₜ₊₁ and Rₜ₊₁ follow P(s',r|s,a) with discount γ < 1.`,
    guidedCheckPrompt: `Draw the ${visualPattern} diagram showing how Sₜ transitions to Sₜ₊₁.`,
    teachBackPrompt: `Explain ${visualPattern} from scratch on a clean board.`,
    keyCriteria: [
      "Shows primary relationship clearly",
      "Labels discount factor γ and next state Sₜ₊₁",
      "Explains why Markov property matters",
    ],
    quickPopCheck: {
      question: "What happens if γ = 0?",
      options: ["Agent only cares about immediate reward", "Agent values all future rewards equally"],
      correctIndex: 0,
      reactionRight: "Exactly! γ = 0 makes the agent completely myopic.",
      reactionWrong: "Not quite — γ = 0 zeroes out all future rewards after Rₜ₊₁.",
    },
    steps: [
      {
        stepId: `${prefix}_s1`,
        spokenLine: `Let's introduce the anchor concept for ${visualPattern} and its first link.`,
        almyMood: isFormula ? "formula_gold" : "explaining",
        nodes: nodesStep1,
        edges: [
          {
            id: `${prefix}_e1`,
            from: `${prefix}_n1`,
            to: `${prefix}_n2`,
            label: "drives",
            style: "solid",
          },
        ],
      },
      {
        stepId: `${prefix}_s2`,
        spokenLine: "Now we add discounting and check our convergence condition.",
        almyMood: "question",
        nodes: nodesStep2,
        edges: [
          {
            id: `${prefix}_e2`,
            from: `${prefix}_n1`,
            to: `${prefix}_n3`,
            label: "scales by γ",
            style: "solid",
          },
          {
            id: `${prefix}_e3`,
            from: `${prefix}_n2`,
            to: `${prefix}_n4`,
            label: "evaluates",
            style: "dashed",
          },
          // Bidirectional reverse arrow to test bowing logic
          {
            id: `${prefix}_e4`,
            from: `${prefix}_n2`,
            to: `${prefix}_n1`,
            label: "feedback",
            style: "dashed",
          },
        ],
      },
      {
        stepId: `${prefix}_s3`,
        spokenLine: "Finally we tie the Markov note to the optimal policy π*.",
        almyMood: "pop_quiz",
        nodes: nodesStep3,
        edges: [
          {
            id: `${prefix}_e5`,
            from: `${prefix}_n3`,
            to: `${prefix}_n5`,
            style: "dashed",
          },
          {
            id: `${prefix}_e6`,
            from: `${prefix}_n4`,
            to: `${prefix}_n6`,
            label: "yields π*",
            style: "solid",
          },
        ],
      },
    ],
  };
}

function buildEightPatternPlan(): ExcalidrawTeachingPlan {
  return {
    schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
    lectureId: "lec_offline_fixture",
    title: "All 8 Excalidraw Visual Patterns Stress Fixture",
    hasStudyContent: true,
    skippedSlideNumbers: [1, 20],
    topics: VISUAL_PATTERNS.map((pattern, idx) =>
      buildTopicFixture(idx + 1, pattern)
    ),
  };
}

console.log("\n=== Gate 0: $0 Offline Organization, Quality & Performance Suite ===\n");

// ---------------------------------------------------------------------------
// 1. Zod Schemas (LLM Outputs + All HTTP Request Schemas)
// ---------------------------------------------------------------------------
test("ExcalidrawTeachingPlanSchema parses valid plan and applies compact JSON defaults", () => {
  const minimal = {
    title: "MDP Foundations",
    topics: [
      {
        title: "Agent-Environment Loop",
        steps: [
          {
            stepId: "s1",
            spokenLine: "Agent picks action A_t.",
            nodes: [{ id: "n1", label: "Agent" }],
          },
          {
            stepId: "s2",
            spokenLine: "Environment returns state and reward.",
            nodes: [{ id: "n2", label: "Environment" }],
            edges: [{ id: "e1", from: "n1", to: "n2" }],
          },
        ],
      },
    ],
  };

  const parsed = ExcalidrawTeachingPlanSchema.parse(minimal);
  assert.equal(parsed.schemaVersion, EXCALIDRAW_SCHEMA_VERSION);
  assert.equal(parsed.hasStudyContent, true);
  assert.equal(parsed.topics[0].visualPattern, "flow");
  assert.equal(parsed.topics[0].steps[0].nodes[0].kind, "step");
  assert.equal(parsed.topics[0].steps[0].nodes[0].color, "cream");
  assert.equal(parsed.topics[0].quickPopCheck, null);

  // Rejects empty steps array
  assert.throws(() =>
    ExcalidrawTeachingPlanSchema.parse({
      title: "Bad Plan",
      topics: [{ title: "Empty Steps", steps: [] }],
    })
  );
});

test("ExcalidrawQaAiOutputSchema & ExcalidrawGradeAiOutputSchema validate outputs and reject bad bounds", () => {
  const qa = ExcalidrawQaAiOutputSchema.parse({
    spokenAnswer: "Gamma below 1 ensures the geometric reward series converges.",
    ccLine: "γ < 1 guarantees Σ γᵏ Rₜ₊ₖ₊₁ converges.",
    miniNodes: [{ label: "Convergence", sublabel: "1 / (1 - γ)", kind: "formula_dark" }],
  });
  assert.equal(qa.miniNodes.length, 1);
  assert.equal(qa.miniNodes[0].kind, "formula_dark");

  assert.throws(() =>
    ExcalidrawQaAiOutputSchema.parse({
      spokenAnswer: "",
      ccLine: "Missing spoken answer",
    })
  );

  const grade = ExcalidrawGradeAiOutputSchema.parse({
    score: "88",
    strengths: ["Clear agent-environment cycle"],
    missingLinks: [],
    gentleHint: "Add γ next to future reward.",
    spokenFeedback: "Great diagram!",
  });
  assert.equal(grade.score, 88);

  assert.throws(() =>
    ExcalidrawGradeAiOutputSchema.parse({
      score: 120,
      spokenFeedback: "Out of range score",
    })
  );
});

test("All HTTP Request Zod schemas enforce strict contract rules", () => {
  assert.deepEqual(GenerateExcalidrawPlanRequestSchema.parse({}), {
    forceRegenerate: false,
  });
  assert.deepEqual(
    GenerateExcalidrawPlanRequestSchema.parse({ forceRegenerate: true }),
    { forceRegenerate: true }
  );

  const qaReq = ExcalidrawQaRequestSchema.parse({
    topicNumber: 2,
    question: "Why must gamma < 1?",
    existingQaBottomY: 540,
  });
  assert.equal(qaReq.topicNumber, 2);
  assert.throws(() =>
    ExcalidrawQaRequestSchema.parse({ topicNumber: 1, question: "   " })
  );

  const gradeReq = ExcalidrawGradeRequestSchema.parse({
    mode: "TEACH_BACK",
    topicNumber: 1,
    transcript: "Agent chooses action.",
  });
  assert.equal(gradeReq.mode, "TEACH_BACK");
  assert.throws(() =>
    ExcalidrawGradeRequestSchema.parse({
      mode: "LIVE_TUTOR",
      topicNumber: 1,
      transcript: "Invalid grade mode",
    })
  );

  assert.throws(() =>
    SaveExcalidrawSessionRequestSchema.parse({ mode: "LIVE_TUTOR" })
  );
  const saveReq = SaveExcalidrawSessionRequestSchema.parse({
    mode: "GUIDED_CHECK",
    lastTopicIndex: 1,
  });
  assert.equal(saveReq.mode, "GUIDED_CHECK");
});

// ---------------------------------------------------------------------------
// 2. Handwritten Math Sanitizer
// ---------------------------------------------------------------------------
test("sanitizeHandwrittenMath converts LaTeX and ASCII math into crisp Unicode without mangling snake_case", () => {
  assert.equal(sanitizeHandwrittenMath("S_{t+1}"), "Sₜ₊₁");
  assert.equal(sanitizeHandwrittenMath("\\gamma"), "γ");
  assert.equal(sanitizeHandwrittenMath("\\sum"), "Σ");
  assert.equal(sanitizeHandwrittenMath("A -> B <= C >= D != E"), "A → B ≤ C ≥ D ≠ E");
  assert.equal(
    sanitizeHandwrittenMath("$G_t = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1}$"),
    "Gₜ = Σₖ₌₀^∞ γᵏ Rₜ₊ₖ₊₁".replace("^∞", "∞")
  );
  const bellman = sanitizeHandwrittenMath(
    "$V^\\pi(s) = \\mathbb{E}[R_{t+1} + \\gamma V^\\pi(S_{t+1})]$"
  );
  assert.ok(!bellman.includes("$"), `Unexpected $ in "${bellman}"`);
  assert.ok(!bellman.includes("\\"), `Unexpected backslash in "${bellman}"`);
  assert.ok(bellman.includes("𝔼"), `Expected 𝔼 in "${bellman}"`);
  assert.ok(bellman.includes("Rₜ₊₁"), `Expected Rₜ₊₁ in "${bellman}"`);
  assert.ok(bellman.includes("γ"), `Expected γ in "${bellman}"`);
  assert.ok(bellman.includes("Sₜ₊₁"), `Expected Sₜ₊₁ in "${bellman}"`);

  // Must not mangle snake_case words
  assert.equal(sanitizeHandwrittenMath("max_steps and learning_rate"), "max_steps and learning_rate");
});

// ---------------------------------------------------------------------------
// 3. Deterministic Guards
// ---------------------------------------------------------------------------
test("prepareExcalidrawStudySlides filters logistics/blank slides, merges incremental reveals, and enforces per-PDF isolation", () => {
  const rawSlides: RawExcalidrawSlideInput[] = [
    {
      lectureId: "lec_1",
      slideNumber: 1,
      rawText: "Course Overview & Grading",
      slideCategory: "logistics",
      isBlank: false,
      isIncrementalReveal: false,
      equationsLatex: [],
      tablesMarkdown: [],
      diagramDescription: "",
    },
    {
      lectureId: "lec_1",
      slideNumber: 2,
      rawText: "",
      slideCategory: "study_content",
      isBlank: true,
      isIncrementalReveal: false,
      equationsLatex: [],
      tablesMarkdown: [],
      diagramDescription: "",
    },
    {
      lectureId: "lec_1",
      slideNumber: 3,
      rawText: "Markov Decision Process\nAgent picks action A_t",
      slideCategory: "study_content",
      isBlank: false,
      isIncrementalReveal: false,
      equationsLatex: ["P(S_{t+1}|S_t,A_t)"],
      tablesMarkdown: [],
      diagramDescription: "Agent box",
    },
    {
      lectureId: "lec_1",
      slideNumber: 4,
      rawText: "Markov Decision Process\nAgent picks action A_t\nEnvironment returns R_{t+1}",
      slideCategory: "study_content",
      isBlank: false,
      isIncrementalReveal: true,
      equationsLatex: ["G_t = \\sum \\gamma^k R_{t+k+1}"],
      tablesMarkdown: [],
      diagramDescription: "Agent -> Environment loop",
    },
  ];

  const prepared = prepareExcalidrawStudySlides("lec_1", rawSlides);
  assert.deepEqual(prepared.skippedSlideNumbers, [1, 2]);
  assert.equal(prepared.mergedSlides.length, 1);
  assert.deepEqual(prepared.mergedSlides[0].slideNumbers, [3, 4]);
  assert.equal(prepared.mergedSlides[0].equationsLatex.length, 2);

  // Per-PDF isolation violation must throw
  assert.throws(() =>
    prepareExcalidrawStudySlides("lec_1", [
      ...rawSlides,
      { ...rawSlides[2], lectureId: "lec_OTHER", slideNumber: 5 },
    ])
  );
});

test("sanitizeExcalidrawPlan rejects logistics topics, clamps slides, caps <=6 nodes, removes dangling edges, and namespaces IDs", () => {
  assert.equal(isLogisticsTopicTitle("Syllabus"), true);
  assert.equal(isLogisticsTopicTitle("01 · Office Hours"), true);
  assert.equal(isLogisticsTopicTitle("Bellman Optimality"), false);

  const messyPlan: ExcalidrawTeachingPlan = {
    schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
    lectureId: "wrong_id",
    title: "Lecture 4: $MDP$ \\gamma",
    hasStudyContent: true,
    skippedSlideNumbers: [0, 99],
    topics: [
      {
        topicNumber: 1,
        title: "Course Overview",
        slideNumbers: [1],
        visualPattern: "flow",
        keyTakeaway: "Grading policy",
        guidedCheckPrompt: "x",
        teachBackPrompt: "y",
        keyCriteria: ["a", "b"],
        steps: [
          {
            stepId: "bad1",
            spokenLine: "Welcome",
            almyMood: "explaining",
            nodes: [
              { id: "a", label: "Syllabus", kind: "step", color: "cream" },
              { id: "b", label: "Exams", kind: "step", color: "cream" },
            ],
            edges: [],
          },
        ],
      },
      {
        topicNumber: 2,
        title: "Bellman Equation",
        slideNumbers: [-5, 3, 999],
        visualPattern: "flow",
        keyTakeaway: "V(s) = E[R_{t+1} + \\gamma V(S_{t+1})]",
        guidedCheckPrompt: "Draw Bellman backup",
        teachBackPrompt: "Teach Bellman backup",
        keyCriteria: ["Single criterion"],
        steps: [
          {
            stepId: "raw_s1",
            spokenLine: "Intro with $S_{t+1}$ and \\gamma",
            almyMood: "explaining",
            nodes: [
              { id: "n1", label: "Node 1", kind: "hero", color: "coral" },
              { id: "n2", label: "Node 2", kind: "step", color: "mint" },
              { id: "n3", label: "Node 3", kind: "step", color: "butter" },
              { id: "n4", label: "Node 4", kind: "step", color: "cream" },
            ],
            edges: [
              { id: "e_good", from: "n1", to: "n2", label: "->", style: "solid" },
              { id: "e_future", from: "n1", to: "n5", label: "dangling future", style: "solid" },
              { id: "e_self", from: "n1", to: "n1", label: "self loop", style: "solid" },
              { id: "e_ghost", from: "ghost", to: "n2", label: "ghost", style: "solid" },
            ],
          },
          {
            stepId: "raw_s2",
            spokenLine: "Overflow nodes beyond 6 cap",
            almyMood: "formula_gold",
            nodes: [
              { id: "n5", label: "Node 5", kind: "formula_dark", color: "coral" },
              { id: "n6", label: "Node 6", kind: "callout", color: "lavender" },
              { id: "n7", label: "Node 7 (must be dropped)", kind: "step", color: "cream" },
              { id: "n8", label: "Node 8 (must be dropped)", kind: "step", color: "cream" },
            ],
            edges: [
              { id: "e_ok2", from: "n4", to: "n6", style: "dashed" },
              { id: "e_dropped_node", from: "n6", to: "n7", style: "solid" },
            ],
          },
        ],
      },
    ],
  };

  // Phase A invariant check catches violations before Phase B sanitization
  const preViolations = checkExcalidrawPlanInvariants(messyPlan, 12);
  assert.ok(preViolations.length >= 4, `Expected >=4 invariant violations, got ${preViolations.length}`);

  const clean = sanitizeExcalidrawPlan(messyPlan, {
    lectureId: "lec_real",
    lectureTitle: "Adv ML",
    totalSlides: 12,
    skippedSlideNumbers: [1],
    studySlides: [
      {
        slideNumbers: [3],
        rawText: "Bellman Equation",
        equationsLatex: [],
        tablesMarkdown: [],
        diagramDescription: "",
      },
    ],
  });

  assert.equal(clean.lectureId, "lec_real");
  assert.equal(clean.topics.length, 1, "Logistics topic should be stripped");
  const topic = clean.topics[0];
  assert.equal(topic.topicNumber, 1);
  assert.deepEqual(topic.slideNumbers, [1, 3, 12]);
  assert.ok(topic.keyCriteria.length >= EXCALIDRAW_LIMITS.MIN_KEY_CRITERIA);

  const allNodes = topic.steps.flatMap((s) => s.nodes);
  assert.equal(allNodes.length, EXCALIDRAW_LIMITS.MAX_NODES_PER_TOPIC);
  // Unique namespaced IDs
  const nodeIds = new Set(allNodes.map((n) => n.id));
  assert.equal(nodeIds.size, allNodes.length);
  for (const n of allNodes) {
    assert.match(n.id, /^t1_n\d+$/);
  }
  const formulaNode = allNodes.find((n) => n.kind === "formula_dark");
  assert.equal(formulaNode?.color, "dark");

  // Dangling edges (e_future, e_self, e_ghost, e_dropped_node) must all be removed
  const allEdges = topic.steps.flatMap((s) => s.edges);
  assert.equal(allEdges.length, 2);
  for (const e of allEdges) {
    assert.match(e.id, /^t1_e\d+$/);
    assert.ok(nodeIds.has(e.from));
    assert.ok(nodeIds.has(e.to));
    assert.notEqual(e.from, e.to);
  }

  // Post-sanitization invariant check must have 0 violations
  assert.deepEqual(checkExcalidrawPlanInvariants(clean, 12), []);
});

test("chunkExcalidrawStudySlides & stitchExcalidrawChunkPlans handle >22 slides cleanly", () => {
  const slides = Array.from({ length: 28 }, (_, i) => ({
    slideNumbers: [i + 1],
    rawText: i % 9 === 0 ? `Section ${i / 9 + 1}\nCore ML topic` : `Detail slide ${i + 1} content`,
    equationsLatex: [],
    tablesMarkdown: [],
    diagramDescription: "",
  }));

  const chunks = chunkExcalidrawStudySlides(slides);
  assert.equal(chunks.length, 2, `Expected 2 chunks for 28 slides, got ${chunks.length}`);
  assert.equal(chunks[0].length + chunks[1].length, 28);

  const stitched = stitchExcalidrawChunkPlans({
    lectureId: "lec_chunked",
    lectureTitle: "Big Deck",
    totalSlides: 28,
    skippedSlideNumbers: [],
    studySlides: slides,
    chunks: [
      {
        schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
        lectureId: "lec_chunked",
        title: "Big Deck",
        hasStudyContent: true,
        skippedSlideNumbers: [],
        topics: [buildTopicFixture(1, "flow"), buildTopicFixture(2, "cycle")],
      },
      {
        schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
        lectureId: "lec_chunked",
        title: "Big Deck",
        hasStudyContent: true,
        skippedSlideNumbers: [],
        topics: [buildTopicFixture(2, "cycle"), buildTopicFixture(3, "compare")],
      },
    ],
  });
  assert.equal(stitched.topics.length, 3, "Duplicate topic title across chunks must be deduplicated");
  assert.deepEqual(
    stitched.topics.map((t) => t.topicNumber),
    [1, 2, 3]
  );
});

// ---------------------------------------------------------------------------
// 4. All 8 Visual Patterns — Strict 3-Column Bounds, 0 Overlaps, 100% Bindings
// ---------------------------------------------------------------------------
const eightPatternPlan = buildEightPatternPlan();

test("All 8 visual patterns compile with strict 3-column bounds, 0 node overlaps, 100% valid arrow bindings, and bottom Key Takeaway strips", () => {
  const bundle = compileExcalidrawPlan(eightPatternPlan);
  assert.equal(bundle.topics.length, 8);

  const elementById = new Map<string, CompiledExcalidrawElement>();
  for (const el of bundle.elements) {
    assert.ok(!elementById.has(el.id), `Duplicate element id: ${el.id}`);
    elementById.set(el.id, el);
  }

  // Verify non-overlapping topic frames stacked vertically with proper gap
  for (let i = 1; i < bundle.topics.length; i++) {
    const prev = bundle.topics[i - 1].frameBounds;
    const curr = bundle.topics[i].frameBounds;
    const gap = curr.y - (prev.y + prev.height);
    assert.ok(
      gap >= BOARD_GRID.col2.topicGapY - 1,
      `Topic ${i + 1} frame gap ${gap}px < ${BOARD_GRID.col2.topicGapY}px`
    );
  }

  // Strict 3-column bounds on every compiled element
  for (const el of bundle.elements) {
    const src = el.customData?.source;
    assert.ok(src, `Element ${el.id} missing customData.source`);
    const b = getElementBounds(el);

    if (src === "ai_spine") {
      assert.ok(
        b.x >= 0 && b.x + b.width <= 145,
        `Col 1 spine element ${el.id} out of x-bounds [0..145]: [${b.x}..${b.x + b.width}]`
      );
    } else if (src === "ai_frame" || src === "ai_plan" || src === "ai_takeaway") {
      assert.ok(
        b.x >= 180 && b.x + b.width <= 1365,
        `Col 2 element ${el.id} (${src}) out of x-bounds [180..1365]: [${b.x}..${b.x + b.width}]`
      );
    }
  }

  // Per-topic invariants across all 8 patterns
  for (const compiledTopic of bundle.topics) {
    const pattern = compiledTopic.visualPattern;
    const fb = compiledTopic.frameBounds;

    // 1. Key Takeaway strip present & inside frame
    assert.ok(
      compiledTopic.takeawayElementIds.length >= 2,
      `[${pattern}] Missing Key Takeaway strip elements`
    );
    const takeawayBox = elementById.get(compiledTopic.takeawayElementIds[0]);
    assert.ok(takeawayBox, `[${pattern}] Takeaway box missing`);
    assert.equal(takeawayBox.customData?.source, "ai_takeaway");
    assert.ok(
      takeawayBox.y + takeawayBox.height <= fb.y + fb.height,
      `[${pattern}] Takeaway strip exceeds frame bottom`
    );

    // 2. Collect primary node boxes inside this topic (shapes or free_label text with customData.nodeId, excluding timeline dots)
    const stepElIds = new Set(compiledTopic.steps.flatMap((s) => s.elementIds));
    const nodeElements = Array.from(stepElIds)
      .map((id) => elementById.get(id)!)
      .filter(
        (el) =>
          el &&
          el.customData?.source === "ai_plan" &&
          Boolean(el.customData?.nodeId) &&
          el.id === el.customData?.nodeId
      );

    assert.equal(
      nodeElements.length,
      6,
      `[${pattern}] Expected 6 compiled primary nodes, got ${nodeElements.length}`
    );

    // Check 0 node-node AABB overlaps + minimum clearance >= 96px X or >= 72px Y
    for (let i = 0; i < nodeElements.length; i++) {
      const a = getElementBounds(nodeElements[i]);
      // Inside frame bounds vertically (below header and above takeaway)
      assert.ok(
        a.y >= fb.y + BOARD_GRID.col2.headerHeight,
        `[${pattern}] Node ${nodeElements[i].id} overlaps header (y=${a.y} < ${fb.y + BOARD_GRID.col2.headerHeight})`
      );
      assert.ok(
        a.y + a.height <= takeawayBox.y,
        `[${pattern}] Node ${nodeElements[i].id} overlaps takeaway strip`
      );

      for (let j = i + 1; j < nodeElements.length; j++) {
        const b = getElementBounds(nodeElements[j]);
        assert.equal(
          boxesOverlap(a, b),
          false,
          `[${pattern}] AABB overlap between ${nodeElements[i].id} and ${nodeElements[j].id}`
        );

        const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
        const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
        assert.ok(
          gapX >= BOARD_GRID.col2.minNodeGapX - 16 ||
            gapY >= BOARD_GRID.col2.minNodeGapY - 12,
          `[${pattern}] Insufficient clearance between ${nodeElements[i].id} and ${nodeElements[j].id}: gapX=${gapX}, gapY=${gapY}`
        );
      }
    }

    // 3. 100% valid startBinding & endBinding on every arrow
    const arrows = Array.from(stepElIds)
      .map((id) => elementById.get(id)!)
      .filter((el) => el && el.type === "arrow");
    assert.ok(arrows.length >= 4, `[${pattern}] Expected arrows in compiled topic`);

    for (const arrow of arrows) {
      if (arrow.startBinding) {
        const target = elementById.get(arrow.startBinding.elementId);
        assert.ok(
          target,
          `[${pattern}] Arrow ${arrow.id} has dangling startBinding: ${arrow.startBinding.elementId}`
        );
        assert.ok(
          target.boundElements?.some((be) => be.id === arrow.id && be.type === "arrow"),
          `[${pattern}] Target ${target.id} missing back-reference to arrow ${arrow.id}`
        );
      }
      if (arrow.endBinding) {
        const target = elementById.get(arrow.endBinding.elementId);
        assert.ok(
          target,
          `[${pattern}] Arrow ${arrow.id} has dangling endBinding: ${arrow.endBinding.elementId}`
        );
        assert.ok(
          target.boundElements?.some((be) => be.id === arrow.id && be.type === "arrow"),
          `[${pattern}] Target ${target.id} missing back-reference to arrow ${arrow.id}`
        );
      }
    }
  }
});

// ---------------------------------------------------------------------------
// 5. Performance Benchmark: compileExcalidrawPlan across 8-topic plan (< 50ms)
// ---------------------------------------------------------------------------
let compilerColdMs = 0;
let compilerAvgMs = 0;

test("Performance Benchmark: compileExcalidrawPlan on 8-topic plan executes in < 50ms", () => {
  const t0 = performance.now();
  const cold = compileExcalidrawPlan(eightPatternPlan);
  compilerColdMs = performance.now() - t0;
  assert.ok(cold.elements.length > 100);

  const runs = 10;
  const t1 = performance.now();
  for (let i = 0; i < runs; i++) {
    compileExcalidrawPlan(eightPatternPlan);
  }
  compilerAvgMs = (performance.now() - t1) / runs;

  console.log(
    `        (8-topic compile: cold=${compilerColdMs.toFixed(2)}ms, warm avg=${compilerAvgMs.toFixed(2)}ms, elements=${cold.elements.length})`
  );
  assert.ok(
    compilerColdMs < 50,
    `Expected cold compileExcalidrawPlan < 50ms, got ${compilerColdMs.toFixed(2)}ms`
  );
  assert.ok(
    compilerAvgMs < 50,
    `Expected warm compileExcalidrawPlan < 50ms, got ${compilerAvgMs.toFixed(2)}ms`
  );
});

// ---------------------------------------------------------------------------
// 6. Margin Allocator (`allocateQaMarginSlot`): 5 Sequential Q&As, 0 Overlaps
// ---------------------------------------------------------------------------
test("allocateQaMarginSlot spawns 5 sequential Q&As for same topic with 0 Col 2 overlap and 0 Q&A-Q&A overlap", () => {
  const topicFrameBounds: BoardBounds = {
    x: BOARD_GRID.col2.x,
    y: 120,
    width: BOARD_GRID.col2.width,
    height: 620,
  };

  const anchorBounds: BoardBounds = {
    x: 920,
    y: 260,
    width: 240,
    height: 92,
  };

  const spawnedBounds: BoardBounds[] = [];
  let bottomY = 0;

  for (let i = 1; i <= 5; i++) {
    const miniNodes = Array.from({ length: Math.min(3, i - 1) }, (_, idx) => ({
      label: `Mini Note ${idx + 1}`,
      sublabel: idx === 0 ? "G_t = \\sum \\gamma^k R_{t+k+1}" : "Converges for γ < 1",
      kind: idx === 0 ? ("formula_dark" as const) : ("callout" as const),
    }));

    const slot = allocateQaMarginSlot({
      qaId: `qa_t1_${i}`,
      topicNumber: 1,
      question: `Question #${i}: Why does \\gamma < 1 guarantee finite return for S_{t+1}?`,
      ccLine: `Answer #${i}: For \\gamma < 1, \\sum_{k=0}^{\\infty} \\gamma^k = 1/(1-\\gamma) < \\infty.`,
      miniNodes,
      topicFrameBounds,
      existingQaBottomY: bottomY,
      anchorBounds: i % 2 === 1 ? anchorBounds : null,
    });

    // Strict Col 3 bounds for the card
    assert.ok(
      slot.marginBounds.x >= 1480 &&
        slot.marginBounds.x + slot.marginBounds.width <= 1930,
      `Q&A #${i} card out of Col 3 bounds [1480..1930]: [${slot.marginBounds.x}..${slot.marginBounds.x + slot.marginBounds.width}]`
    );

    // Zero overlap with Col 2 frame
    assert.equal(
      boxesOverlap(slot.marginBounds, topicFrameBounds),
      false,
      `Q&A #${i} overlaps Col 2 topic frame`
    );

    // Every non-arrow element inside Q&A entry strictly stays within Col 3 [1480..1930]
    const cardEl = slot.elements.find((e) => e.id === `qa_t1_${i}_card`);
    assert.ok(cardEl, `Q&A #${i} missing card element`);

    for (const el of slot.elements) {
      assert.equal(el.customData?.source, "ai_qa");
      assert.equal(el.customData?.qaId, `qa_t1_${i}`);
      if (el.type === "arrow") {
        assert.equal(el.endBinding?.elementId, cardEl.id);
      } else {
        const b = getElementBounds(el);
        assert.ok(
          b.x >= 1480 && b.x + b.width <= 1930,
          `Q&A #${i} element ${el.id} out of Col 3 bounds: [${b.x}..${b.x + b.width}]`
        );
      }
    }

    // Zero overlap with all previous Q&A boxes & >= qaGapY separation
    for (let prevIdx = 0; prevIdx < spawnedBounds.length; prevIdx++) {
      const prev = spawnedBounds[prevIdx];
      assert.equal(
        boxesOverlap(slot.marginBounds, prev),
        false,
        `Q&A #${i} overlaps Q&A #${prevIdx + 1}`
      );
      const gapY = slot.marginBounds.y - (prev.y + prev.height);
      assert.ok(
        gapY >= BOARD_GRID.col3.qaGapY,
        `Q&A #${i} gap from Q&A #${prevIdx + 1} is ${gapY}px < ${BOARD_GRID.col3.qaGapY}px`
      );
    }

    spawnedBounds.push(slot.marginBounds);
    bottomY = slot.marginBounds.y + slot.marginBounds.height;
  }
});

console.log(`\nGate 0 Summary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.exit(1);
}
