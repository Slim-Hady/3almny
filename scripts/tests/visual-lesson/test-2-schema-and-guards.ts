import assert from "node:assert/strict";
import {
  autoFlattenSingleModule,
  checkVisualLessonInvariants,
  chunkStudySlides,
  clampSlideNumbers,
  enforceCanvasClutterCap,
  enforceNoNodeCollisions,
  enforceStepOrCardIntegrity,
  prepareStudySlides,
  rejectLogisticsModules,
  sanitizeMathSpecDelimiters,
  sanitizeVisualLessonBlueprint,
  singleModuleFlashcardFallback,
  stitchChunkBlueprints,
  validateSvgGraphLinks,
  type PreparedStudySlide,
  type RawLectureSlideInput,
} from "@/lib/visual-lesson/guards";
import {
  CheckpointGraderResultSchema,
  GenerateVisualLessonBodySchema,
  SubmitCheckpointBodySchema,
  UpdateProgressBodySchema,
  VisualLessonBlueprintSchema,
  VisualPacketSchema,
} from "@/lib/visual-lesson/schema";
import {
  VISUAL_LESSON_LIMITS,
  VISUAL_LESSON_SCHEMA_VERSION,
  type VisualLessonBlueprint,
  type VisualModule,
  type VisualStep,
} from "@/lib/visual-lesson/types";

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

function makeStep(overrides: Partial<VisualStep> = {}): VisualStep {
  return {
    stepIndex: 0,
    badge: "STEP",
    heading: "Agent selects action",
    explanation: "The agent inspects state S_t and chooses action A_t.",
    callout: null,
    codeLines: ["action = policy(state)"],
    activeCodeLine: 0,
    sceneState: {
      nodes: [
        {
          id: "agent",
          label: "Agent",
          gridX: 0,
          gridY: 1,
          gridZ: 0,
          style: "coral_hatch",
          emphasis: "active",
        },
        {
          id: "env",
          label: "Environment",
          gridX: 3,
          gridY: 1,
          gridZ: 0,
          style: "mint",
          emphasis: "normal",
        },
      ],
      arrows: [
        {
          id: "act_arrow",
          from: "agent",
          to: "env",
          label: "A_t",
          style: "coral",
        },
      ],
      packets: [
        {
          id: "pkt_1",
          arrowId: "act_arrow",
          label: "a",
          color: "coral",
        },
      ],
      callouts: [
        {
          targetNodeId: "agent",
          text: "Policy step",
          tone: "dark",
        },
      ],
      mathSpec: null,
    },
    checkpoint: null,
    ...overrides,
  };
}

function makeModule(overrides: Partial<VisualModule> = {}): VisualModule {
  return {
    moduleId: "mod_1_1",
    title: "Agent-Environment Loop",
    summary: "How an RL agent interacts with its environment across time steps.",
    slideNumbers: [2, 3],
    visualType: "isometric_flow",
    steps: [
      makeStep({ stepIndex: 0, heading: "Step 1: Choose action" }),
      makeStep({ stepIndex: 1, heading: "Step 2: Receive reward" }),
    ],
    flashcards: [],
    ...overrides,
  };
}

function makeBlueprint(
  overrides: Partial<VisualLessonBlueprint> = {}
): VisualLessonBlueprint {
  return {
    pdfId: "lec_test_1",
    schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
    title: "Reinforcement Learning Fundamentals",
    isFlatSingleModule: false,
    hasStudyContent: true,
    skippedLogisticsCount: 1,
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Core MDP Loop",
        modules: [
          makeModule({ moduleId: "mod_1_1" }),
          makeModule({ moduleId: "mod_1_2", title: "Reward Signal" }),
        ],
      },
    ],
    ...overrides,
  };
}

console.log("\n=== Test 2: Schema Validation, 9 Guards & Chunking ===\n");

// ---------------------------------------------------------------------------
// 1. Schema Validation & Legacy Preprocessing
// ---------------------------------------------------------------------------

test("VisualLessonBlueprintSchema parses valid v1.2 blueprint and tolerates legacy pathId -> arrowId & v1.1 -> v1.2", () => {
  const rawPacket = VisualPacketSchema.parse({
    id: "pkt_legacy",
    pathId: "arr_1",
    label: "x",
    color: "butter",
  });
  assert.equal(rawPacket.arrowId, "arr_1");
  assert.equal("pathId" in rawPacket, false);

  const rawBlueprint = makeBlueprint();
  const legacyJson = JSON.parse(JSON.stringify(rawBlueprint)) as Record<string, unknown>;
  legacyJson.schemaVersion = "1.1";
  const folders = legacyJson.folders as Array<{
    modules: Array<{ steps: Array<{ sceneState: { packets: Array<Record<string, unknown>> } }> }>;
  }>;
  folders[0].modules[0].steps[0].sceneState.packets = [
    { id: "pkt_old", pathId: "act_arrow", label: null, color: "mint" },
  ];

  const parsed = VisualLessonBlueprintSchema.parse(legacyJson);
  assert.equal(parsed.schemaVersion, "1.2");
  assert.equal(parsed.folders[0].modules[0].steps[0].sceneState.packets[0].arrowId, "act_arrow");
  assert.equal(parsed.folders[0].modules[0].steps[0].sceneState.packets[0].label, undefined);
});

test("API request & grader Zod schemas validate correctly", () => {
  assert.deepEqual(GenerateVisualLessonBodySchema.parse({}), { force: false });
  assert.deepEqual(GenerateVisualLessonBodySchema.parse({ force: true }), { force: true });

  const cp = SubmitCheckpointBodySchema.parse({
    moduleId: "mod_1_1",
    stepIndex: 0,
    kind: "click_node",
    selectedNodeId: "agent",
  });
  assert.equal(cp.revealSolution, false);

  assert.throws(() => UpdateProgressBodySchema.parse({}));
  const prog = UpdateProgressBodySchema.parse({
    completedStepKey: "mod_1_1:0",
    flashcardUpdate: { cardId: "fc_1", state: "got_it" },
  });
  assert.equal(prog.flashcardUpdate?.state, "got_it");

  const graded = CheckpointGraderResultSchema.parse({
    score: 85,
    passed: true,
    feedback: "Clear explanation of the discount factor.",
    hint: "",
  });
  assert.equal(graded.passed, true);
});

// ---------------------------------------------------------------------------
// 2. Guard #1: validateSvgGraphLinks
// ---------------------------------------------------------------------------

test("Guard #1 (validateSvgGraphLinks) detects & strips orphan arrows, packets, callouts, mathSpec linkedNodeId, and click_node checkpoints", () => {
  const bp = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Links",
        modules: [
          makeModule({
            visualType: "math_intuition",
            steps: [
              makeStep({
                stepIndex: 0,
                sceneState: {
                  nodes: [
                    { id: "n1", label: "Node 1", gridX: 0, gridY: 0, style: "cream" },
                    { id: "n2", label: "Node 2", gridX: 2, gridY: 0, style: "mint" },
                  ],
                  arrows: [
                    { id: "good_arr", from: "n1", to: "n2" },
                    { id: "orphan_to", from: "n1", to: "missing_node" },
                    { id: "bad_self", from: "n1", to: "n1", curved: false },
                    { id: "good_self", from: "n1", to: "n1", curved: true },
                  ],
                  packets: [
                    { id: "p_ok", arrowId: "good_arr" },
                    { id: "p_bad", arrowId: "nonexistent_arr" },
                    { id: "p_cascade", arrowId: "orphan_to" },
                  ],
                  callouts: [
                    { targetNodeId: "n1", text: "Valid" },
                    { targetNodeId: "ghost_node", text: "Broken" },
                  ],
                  mathSpec: {
                    equationLatex: "G_t = R_{t+1} + \\gamma G_{t+1}",
                    tokens: [
                      {
                        symbolLatex: "G_t",
                        name: "Return",
                        meaning: "Total discounted reward",
                        color: "coral",
                        linkedNodeId: "n1",
                      },
                      {
                        symbolLatex: "\\gamma",
                        name: "Discount",
                        meaning: "Future weight",
                        color: "butter",
                        linkedNodeId: "missing_token_node",
                      },
                    ],
                  },
                },
                checkpoint: {
                  checkpointId: "chk_broken",
                  kind: "click_node",
                  prompt: "Click missing block",
                  targetNodeId: "ghost_target",
                  hint: "Look closely",
                  explanationOnReveal: "Explanation",
                  slideNumber: 2,
                },
              }),
              makeStep({ stepIndex: 1 }),
            ],
          }),
        ],
      },
    ],
  });

  const res = validateSvgGraphLinks(bp);
  assert.ok(res.violations.length >= 6, `Expected >= 6 violations, got ${res.violations.length}`);
  assert.ok(
    res.violations.some((v) => v.includes("missing_node") && v.includes('"n1"') && v.includes('"n2"')),
    "Orphan arrow violation must list valid node IDs"
  );

  const step0 = res.blueprint.folders[0].modules[0].steps[0];
  assert.deepEqual(
    step0.sceneState.arrows.map((a) => a.id),
    ["good_arr", "good_self"]
  );
  assert.deepEqual(
    step0.sceneState.packets.map((p) => p.id),
    ["p_ok"]
  );
  assert.deepEqual(
    step0.sceneState.callouts.map((c) => c.targetNodeId),
    ["n1"]
  );
  assert.equal(step0.sceneState.mathSpec?.tokens[0].linkedNodeId, "n1");
  assert.equal(step0.sceneState.mathSpec?.tokens[1].linkedNodeId, undefined);
  assert.equal(step0.checkpoint, null);
});

// ---------------------------------------------------------------------------
// 3. Guard #2: enforceNoNodeCollisions
// ---------------------------------------------------------------------------

test("Guard #2 (enforceNoNodeCollisions) detects overlapping coords and nudges into free slots respecting compare halves", () => {
  const bp = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Compare",
        modules: [
          makeModule({
            visualType: "isometric_compare",
            steps: [
              makeStep({
                stepIndex: 0,
                sceneState: {
                  nodes: [
                    { id: "l1", label: "Left 1", gridX: 0, gridY: 1, gridZ: 0, group: "left", style: "mint" },
                    { id: "l2", label: "Left 2", gridX: 0, gridY: 1, gridZ: 0, group: "left", style: "mint" },
                    { id: "r1", label: "Right 1", gridX: 4, gridY: 2, gridZ: 0, group: "right", style: "coral_hatch" },
                    { id: "r2", label: "Right 2", gridX: 4, gridY: 2, gridZ: 0, group: "right", style: "coral_hatch" },
                  ],
                  arrows: [],
                  packets: [],
                  callouts: [],
                },
              }),
              makeStep({ stepIndex: 1 }),
            ],
          }),
        ],
      },
    ],
  });

  const res = enforceNoNodeCollisions(bp);
  assert.equal(res.violations.length, 2);
  assert.ok(res.violations[0].includes('"l1"') && res.violations[0].includes('"l2"'));
  assert.ok(res.violations[1].includes('"r1"') && res.violations[1].includes('"r2"'));

  const nodes = res.blueprint.folders[0].modules[0].steps[0].sceneState.nodes;
  const keys = new Set(nodes.map((n) => `${n.gridX},${n.gridY},${n.gridZ ?? 0}`));
  assert.equal(keys.size, 4, "All 4 nodes must occupy distinct (x,y,z) slots after nudge");

  const left2 = nodes.find((n) => n.id === "l2")!;
  const right2 = nodes.find((n) => n.id === "r2")!;
  assert.ok(left2.gridX >= 0 && left2.gridX <= 1, `Left compare node nudged out of left zone: gridX=${left2.gridX}`);
  assert.ok(right2.gridX >= 3 && right2.gridX <= 4, `Right compare node nudged out of right zone: gridX=${right2.gridX}`);
});

// ---------------------------------------------------------------------------
// 4. Guard #3: enforceCanvasClutterCap
// ---------------------------------------------------------------------------

test("Guard #3 (enforceCanvasClutterCap) caps >6 nodes (preserving active & checkpoint target), >28-char labels, and out-of-range coords", () => {
  const nineNodes = Array.from({ length: 9 }, (_, i) => ({
    id: `n_${i}`,
    label: i === 0 ? "A".repeat(60) : `Node ${i}`,
    gridX: i === 1 ? 99 : i % 5,
    gridY: i === 2 ? -5 : Math.floor(i / 5),
    gridZ: i === 3 ? 12 : 0,
    style: "cream" as const,
    emphasis: i === 7 ? ("active" as const) : ("normal" as const),
  }));

  const bp = makeBlueprint({
    title: "T".repeat(110),
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Clutter",
        modules: [
          makeModule({
            title: "M".repeat(85),
            steps: [
              makeStep({
                stepIndex: 0,
                heading: "H".repeat(85),
                sceneState: {
                  nodes: nineNodes,
                  arrows: [],
                  packets: [],
                  callouts: [{ targetNodeId: "n_0", text: "C".repeat(55) }],
                },
                checkpoint: {
                  checkpointId: "chk_keep",
                  kind: "click_node",
                  prompt: "Click node 8",
                  targetNodeId: "n_8",
                  hint: "Pick n_8",
                  explanationOnReveal: "Because n_8 is target",
                  slideNumber: 2,
                },
              }),
              makeStep({ stepIndex: 1 }),
            ],
          }),
        ],
      },
    ],
  });

  const res = enforceCanvasClutterCap(bp);
  assert.ok(res.violations.length >= 3, "Expected violations for >6 nodes, >28-char label, and out-of-range coords");

  assert.ok(res.blueprint.title.length <= VISUAL_LESSON_LIMITS.MAX_TITLE_LENGTH);
  const mod = res.blueprint.folders[0].modules[0];
  assert.ok(mod.title.length <= VISUAL_LESSON_LIMITS.MAX_MODULE_TITLE_LENGTH);
  const step0 = mod.steps[0];
  assert.ok(step0.heading.length <= VISUAL_LESSON_LIMITS.MAX_HEADING_LENGTH);
  assert.equal(step0.sceneState.nodes.length, VISUAL_LESSON_LIMITS.MAX_NODES_PER_STEP);

  // Checkpoint target (n_8) and active node (n_7) must survive trimming
  const keptIds = new Set(step0.sceneState.nodes.map((n) => n.id));
  assert.ok(keptIds.has("n_8"), "Checkpoint target node must be prioritized");
  assert.ok(keptIds.has("n_7"), "Active emphasis node must be prioritized");

  for (const node of step0.sceneState.nodes) {
    assert.ok(node.label.length <= VISUAL_LESSON_LIMITS.MAX_NODE_LABEL_LENGTH);
    assert.ok(node.gridX >= 0 && node.gridX <= 4);
    assert.ok(node.gridY >= 0 && node.gridY <= 3);
    assert.ok((node.gridZ ?? 0) >= 0 && (node.gridZ ?? 0) <= 4);
  }
  assert.ok(step0.sceneState.callouts[0].text.length <= VISUAL_LESSON_LIMITS.MAX_CALLOUT_TEXT_LENGTH);
});

// ---------------------------------------------------------------------------
// 5. Guard #4: rejectLogisticsModules
// ---------------------------------------------------------------------------

test("Guard #4 (rejectLogisticsModules) strips logistics folders and modules and increments skippedLogisticsCount", () => {
  const bp = makeBlueprint({
    skippedLogisticsCount: 2,
    folders: [
      {
        folderId: "topic_00",
        folderTitle: "01 · Course Overview",
        modules: [makeModule({ moduleId: "mod_log_1", title: "Welcome" })],
      },
      {
        folderId: "topic_01",
        folderTitle: "02 · Markov Decision Processes",
        modules: [
          makeModule({ moduleId: "mod_log_2", title: "Office Hours" }),
          makeModule({ moduleId: "mod_real_1", title: "Bellman Equation" }),
          makeModule({ moduleId: "mod_log_3", title: "03 · References" }),
        ],
      },
      {
        folderId: "topic_02",
        folderTitle: "03 · Empty After Strip",
        modules: [makeModule({ moduleId: "mod_log_4", title: "Grading" })],
      },
    ],
  });

  const res = rejectLogisticsModules(bp);
  assert.equal(res.violations.length, 4);
  assert.equal(res.blueprint.folders.length, 1);
  assert.equal(res.blueprint.folders[0].modules.length, 1);
  assert.equal(res.blueprint.folders[0].modules[0].moduleId, "mod_real_1");
  assert.equal(res.blueprint.skippedLogisticsCount, 2 + 4);
});

// ---------------------------------------------------------------------------
// 6. Guard #5: clampSlideNumbers
// ---------------------------------------------------------------------------

test("Guard #5 (clampSlideNumbers) clamps out-of-range slide numbers on modules, checkpoints, and flashcards", () => {
  const bp = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Slides",
        modules: [
          makeModule({
            slideNumbers: [0, -2, 5, 999, 500],
            steps: [
              makeStep({
                stepIndex: 0,
                checkpoint: {
                  checkpointId: "chk_1",
                  kind: "short_answer",
                  prompt: "Explain gamma",
                  expectedAnswer: "Discount factor",
                  hint: "Between 0 and 1",
                  explanationOnReveal: "Weights future rewards",
                  slideNumber: 999,
                },
              }),
              makeStep({ stepIndex: 1 }),
            ],
          }),
          makeModule({
            moduleId: "mod_fc",
            visualType: "flashcard_deck",
            slideNumbers: [3, 120],
            steps: [],
            flashcards: [
              {
                cardId: "fc_1",
                frontQuestion: "Q1?",
                backAnswer: "A1",
                slideNumber: -4,
              },
              {
                cardId: "fc_2",
                frontQuestion: "Q2?",
                backAnswer: "A2",
                slideNumber: 42,
              },
            ],
          }),
        ],
      },
    ],
  });

  const res = clampSlideNumbers(bp, 29);
  assert.ok(res.violations.length >= 6);
  const mod0 = res.blueprint.folders[0].modules[0];
  assert.deepEqual(mod0.slideNumbers, [1, 5, 29]);
  assert.equal(mod0.steps[0].checkpoint?.slideNumber, 29);

  const mod1 = res.blueprint.folders[0].modules[1];
  assert.deepEqual(mod1.slideNumbers, [3, 29]);
  assert.equal(mod1.flashcards[0].slideNumber, 1);
  assert.equal(mod1.flashcards[1].slideNumber, 29);
});

// ---------------------------------------------------------------------------
// 7. Guard #6: sanitizeMathSpecDelimiters
// ---------------------------------------------------------------------------

test("Guard #6 (sanitizeMathSpecDelimiters) flags and strips $ and $$ wrappers from equationLatex and symbolLatex", () => {
  const bp = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Math",
        modules: [
          makeModule({
            visualType: "math_intuition",
            steps: [
              makeStep({
                stepIndex: 0,
                sceneState: {
                  nodes: [
                    { id: "n1", label: "Gamma", gridX: 0, gridY: 0, style: "butter" },
                    { id: "n2", label: "Return", gridX: 2, gridY: 0, style: "coral_hatch" },
                  ],
                  arrows: [],
                  packets: [],
                  callouts: [],
                  mathSpec: {
                    equationLatex: "$$ G_t = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1} $$",
                    tokens: [
                      {
                        symbolLatex: "$\\gamma$",
                        name: "Discount factor",
                        meaning: "Weights future rewards",
                        color: "butter",
                        linkedNodeId: "n1",
                      },
                      {
                        symbolLatex: "G_t",
                        name: "Return",
                        meaning: "Cumulative discounted reward",
                        color: "coral",
                        linkedNodeId: "n2",
                      },
                    ],
                  },
                },
              }),
              makeStep({
                stepIndex: 1,
                sceneState: {
                  nodes: [{ id: "n1", label: "Gamma", gridX: 0, gridY: 0, style: "butter" }],
                  arrows: [],
                  packets: [],
                  callouts: [],
                  mathSpec: {
                    equationLatex: "$V(s) = E[G_t | S_t = s]$",
                    tokens: [
                      {
                        symbolLatex: "$$V(s)$$",
                        name: "Value",
                        meaning: "Expected return from state s",
                        color: "mint",
                      },
                    ],
                  },
                },
              }),
            ],
          }),
        ],
      },
    ],
  });

  const res = sanitizeMathSpecDelimiters(bp);
  assert.equal(res.violations.length, 4);
  const s0 = res.blueprint.folders[0].modules[0].steps[0].sceneState.mathSpec!;
  const s1 = res.blueprint.folders[0].modules[0].steps[1].sceneState.mathSpec!;
  assert.equal(s0.equationLatex, "G_t = \\sum_{k=0}^{\\infty} \\gamma^k R_{t+k+1}");
  assert.equal(s0.tokens[0].symbolLatex, "\\gamma");
  assert.equal(s0.tokens[1].symbolLatex, "G_t");
  assert.equal(s1.equationLatex, "V(s) = E[G_t | S_t = s]");
  assert.equal(s1.tokens[0].symbolLatex, "V(s)");
});

// ---------------------------------------------------------------------------
// 8. Guard #7: enforceStepOrCardIntegrity
// ---------------------------------------------------------------------------

test("Guard #7 (enforceStepOrCardIntegrity) enforces step/card counts, mathSpec presence, checkpoint validity, and index bounds", () => {
  const bp = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Integrity",
        modules: [
          // Broken: only 1 step
          makeModule({
            moduleId: "mod_too_few",
            steps: [makeStep({ stepIndex: 5, codeLines: ["a", "b"], activeCodeLine: 9 })],
          }),
          // Broken: math_intuition missing mathSpec
          makeModule({
            moduleId: "mod_no_math",
            visualType: "math_intuition",
            steps: [makeStep({ stepIndex: 0 }), makeStep({ stepIndex: 1 })],
          }),
          // Broken: flashcard_deck with 1 card + stray steps
          makeModule({
            moduleId: "mod_few_fc",
            visualType: "flashcard_deck",
            steps: [makeStep()],
            flashcards: [
              { cardId: "fc_1", frontQuestion: "Q?", backAnswer: "A", slideNumber: 2 },
            ],
          }),
          // Malformed checkpoints dropped cleanly
          makeModule({
            moduleId: "mod_bad_cp",
            steps: [
              makeStep({
                stepIndex: 0,
                checkpoint: {
                  checkpointId: "chk_mc_bad",
                  kind: "multiple_choice",
                  prompt: "Pick one",
                  options: ["Only one option"],
                  correctOptionIndex: 3,
                  hint: "Hint",
                  explanationOnReveal: "Exp",
                  slideNumber: 2,
                },
              }),
              makeStep({
                stepIndex: 1,
                checkpoint: {
                  checkpointId: "chk_sa_bad",
                  kind: "short_answer",
                  prompt: "Explain",
                  expectedAnswer: undefined,
                  hint: "Hint",
                  explanationOnReveal: "Exp",
                  slideNumber: 3,
                },
              }),
            ],
          }),
        ],
      },
    ],
  });

  const res = enforceStepOrCardIntegrity(bp);
  assert.ok(res.brokenModuleIds.includes("mod_too_few"));
  assert.ok(res.brokenModuleIds.includes("mod_no_math"));
  assert.ok(res.brokenModuleIds.includes("mod_few_fc"));
  assert.ok(!res.brokenModuleIds.includes("mod_bad_cp"));

  const mods = res.blueprint.folders[0].modules;
  assert.equal(mods[0].steps[0].stepIndex, 0);
  assert.equal(mods[0].steps[0].activeCodeLine, 1);
  assert.equal(mods[2].steps.length, 0);
  assert.equal(mods[3].steps[0].checkpoint, null);
  assert.equal(mods[3].steps[1].checkpoint, null);
});

// ---------------------------------------------------------------------------
// 9. Guard #8: singleModuleFlashcardFallback & fault isolation
// ---------------------------------------------------------------------------

test("Guard #8 (singleModuleFlashcardFallback) downgrades ONLY the broken module while keeping sibling 2.5D modules intact", () => {
  const studySlides: PreparedStudySlide[] = [
    {
      slideNumbers: [5],
      rawText: "Discounted Return defines cumulative future rewards weighted by gamma.",
      equationsLatex: ["G_t = R_{t+1} + \\gamma G_{t+1}"],
      tablesMarkdown: [],
      diagramDescription: "Timeline of rewards weighted by powers of gamma.",
    },
    {
      slideNumbers: [6],
      rawText: "Episodic tasks terminate at a terminal state T.",
      equationsLatex: [],
      tablesMarkdown: [],
      diagramDescription: "Two parallel tracks comparing episodic vs continuing episodes.",
    },
  ];

  // Direct call test
  const brokenMod = makeModule({
    moduleId: "mod_broken",
    title: "Discounted Return",
    slideNumbers: [5],
    visualType: "math_intuition",
    steps: [makeStep({ stepIndex: 0 })], // invalid: < 2 steps & no mathSpec
  });
  const degraded = singleModuleFlashcardFallback(brokenMod, studySlides);
  assert.equal(degraded.visualType, "flashcard_deck");
  assert.equal(degraded.steps.length, 0);
  assert.ok(degraded.flashcards.length >= 2 && degraded.flashcards.length <= 4);

  // Full pipeline fault isolation: 1 broken module among 4 modules
  const bp = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · RL Basics",
        modules: [
          makeModule({ moduleId: "mod_ok_1", visualType: "isometric_flow" }),
          brokenMod,
          makeModule({ moduleId: "mod_ok_2", visualType: "isometric_compare" }),
          makeModule({ moduleId: "mod_ok_3", visualType: "isometric_stack" }),
        ],
      },
    ],
  });

  const sanitized = sanitizeVisualLessonBlueprint(bp, {
    lectureId: "lec_test_1",
    totalSlides: 29,
    skippedLogisticsCount: 1,
    studySlides,
  });

  const outMods = sanitized.folders[0].modules;
  assert.equal(outMods[0].visualType, "isometric_flow");
  assert.equal(outMods[0].steps.length, 2);
  assert.equal(outMods[1].visualType, "flashcard_deck");
  assert.equal(outMods[1].steps.length, 0);
  assert.ok(outMods[1].flashcards.length >= 2);
  assert.equal(outMods[2].visualType, "isometric_compare");
  assert.equal(outMods[2].steps.length, 2);
  assert.equal(outMods[3].visualType, "isometric_stack");
  assert.equal(outMods[3].steps.length, 2);

  // Phase A invariant check on clean sanitized blueprint must have 0 violations
  const postViolations = checkVisualLessonInvariants(sanitized, 29);
  assert.deepEqual(postViolations, []);
});

// ---------------------------------------------------------------------------
// 10. Guard #9: autoFlattenSingleModule
// ---------------------------------------------------------------------------

test("Guard #9 (autoFlattenSingleModule) flattens 1-folder/1-module, keeps multi-module nested, and handles empty folders", () => {
  const single = autoFlattenSingleModule(
    makeBlueprint({
      isFlatSingleModule: false,
      folders: [
        {
          folderId: "topic_01",
          folderTitle: "01 · Single",
          modules: [makeModule()],
        },
      ],
    })
  );
  assert.equal(single.isFlatSingleModule, true);
  assert.equal(single.hasStudyContent, true);

  const multi = autoFlattenSingleModule(makeBlueprint({ isFlatSingleModule: true }));
  assert.equal(multi.isFlatSingleModule, false);
  assert.equal(multi.hasStudyContent, true);

  const empty = autoFlattenSingleModule(
    makeBlueprint({ hasStudyContent: true, isFlatSingleModule: true, folders: [] })
  );
  assert.equal(empty.hasStudyContent, false);
  assert.equal(empty.isFlatSingleModule, false);
});

// ---------------------------------------------------------------------------
// 11. Pre-filter, Chunking & Stitching
// ---------------------------------------------------------------------------

test("prepareStudySlides enforces per-PDF isolation, drops logistics/blank, and merges incremental reveals", () => {
  // Per-PDF isolation check
  assert.throws(() =>
    prepareStudySlides("lec_A", [
      {
        lectureId: "lec_B",
        slideNumber: 1,
        rawText: "Cross-lecture leak",
        slideCategory: "study_content",
        isBlank: false,
        isIncrementalReveal: false,
        equationsLatex: [],
        tablesMarkdown: [],
        diagramDescription: "",
      },
    ])
  );

  const rawSlides: RawLectureSlideInput[] = [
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
      rawText: "MDP Step 1: Agent observes S_t",
      slideCategory: "study_content",
      isBlank: false,
      isIncrementalReveal: false,
      equationsLatex: ["S_t \\in \\mathcal{S}"],
      tablesMarkdown: [],
      diagramDescription: "Agent block on left",
    },
    {
      lectureId: "lec_1",
      slideNumber: 4,
      rawText: "MDP Step 1: Agent observes S_t\nMDP Step 2: Agent emits A_t",
      slideCategory: "study_content",
      isBlank: false,
      isIncrementalReveal: true,
      equationsLatex: ["S_t \\in \\mathcal{S}", "A_t \\in \\mathcal{A}"],
      tablesMarkdown: [],
      diagramDescription: "Arrow from Agent to Environment",
    },
    {
      lectureId: "lec_1",
      slideNumber: 5,
      rawText: "Reward Hypothesis",
      slideCategory: "study_content",
      isBlank: false,
      isIncrementalReveal: false,
      equationsLatex: [],
      tablesMarkdown: [],
      diagramDescription: "",
    },
  ];

  const { mergedSlides, skippedLogisticsCount } = prepareStudySlides("lec_1", rawSlides);
  assert.equal(skippedLogisticsCount, 2);
  assert.equal(mergedSlides.length, 2);
  assert.deepEqual(mergedSlides[0].slideNumbers, [3, 4]);
  assert.deepEqual(mergedSlides[0].equationsLatex, ["S_t \\in \\mathcal{S}", "A_t \\in \\mathcal{A}"]);
  assert.ok(mergedSlides[0].rawText.includes("Agent emits A_t"));
  assert.deepEqual(mergedSlides[1].slideNumbers, [5]);
});

test("chunkStudySlides keeps <=35 slides in 1 chunk and splits >35 slides into ~25-slide chunks", () => {
  const makeSlides = (count: number): PreparedStudySlide[] =>
    Array.from({ length: count }, (_, idx) => ({
      slideNumbers: [idx + 1],
      rawText:
        idx === 23 || idx === 48
          ? `Section ${idx}: New Chapter Heading`
          : `Slide ${idx + 1} detailed technical explanation line 1.\nSecond line of detail.\nThird line of detail.`,
      equationsLatex: [],
      tablesMarkdown: [],
      diagramDescription: "",
    }));

  const small = chunkStudySlides(makeSlides(29));
  assert.equal(small.length, 1);
  assert.equal(small[0].length, 29);

  const exact = chunkStudySlides(makeSlides(35));
  assert.equal(exact.length, 1);

  const largeSlides = makeSlides(60);
  const chunks = chunkStudySlides(largeSlides);
  assert.ok(chunks.length >= 2, `Expected >= 2 chunks for 60 slides, got ${chunks.length}`);
  assert.ok(
    chunks[0].length >= 21 && chunks[0].length <= 29,
    `Expected first chunk around ~25 slides, got ${chunks[0].length}`
  );

  // Every slide preserved in exact sequential order
  const flattened = chunks.flatMap((c) => c.map((s) => s.slideNumbers[0]));
  assert.equal(flattened.length, 60);
  assert.equal(flattened[0], 1);
  assert.equal(flattened[59], 60);
});

test("stitchChunkBlueprints re-indexes folders sequentially and deduplicates colliding IDs", () => {
  const chunk1 = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Basics",
        modules: [
          makeModule({
            moduleId: "mod_dup",
            steps: [
              makeStep({
                stepIndex: 0,
                checkpoint: {
                  checkpointId: "chk_dup",
                  kind: "short_answer",
                  prompt: "Q1",
                  expectedAnswer: "A1",
                  hint: "H1",
                  explanationOnReveal: "E1",
                  slideNumber: 2,
                },
              }),
              makeStep({ stepIndex: 1 }),
            ],
          }),
        ],
      },
    ],
  });

  const chunk2 = makeBlueprint({
    folders: [
      {
        folderId: "topic_01",
        folderTitle: "01 · Advanced Bellman",
        modules: [
          makeModule({
            moduleId: "mod_dup",
            steps: [
              makeStep({
                stepIndex: 0,
                checkpoint: {
                  checkpointId: "chk_dup",
                  kind: "short_answer",
                  prompt: "Q2",
                  expectedAnswer: "A2",
                  hint: "H2",
                  explanationOnReveal: "E2",
                  slideNumber: 20,
                },
              }),
              makeStep({ stepIndex: 1 }),
            ],
          }),
          makeModule({
            moduleId: "mod_fc_dup",
            visualType: "flashcard_deck",
            steps: [],
            flashcards: [
              { cardId: "fc_dup", frontQuestion: "Q1?", backAnswer: "A1", slideNumber: 21 },
              { cardId: "fc_dup", frontQuestion: "Q2?", backAnswer: "A2", slideNumber: 22 },
            ],
          }),
        ],
      },
    ],
  });

  const stitched = stitchChunkBlueprints({
    lectureId: "lec_chunked",
    lectureTitle: "Large Lecture",
    skippedLogisticsCount: 3,
    chunks: [chunk1, chunk2],
  });

  assert.equal(stitched.folders.length, 2);
  assert.equal(stitched.folders[0].folderId, "topic_01");
  assert.equal(stitched.folders[1].folderId, "topic_02");
  assert.ok(stitched.folders[0].folderTitle.startsWith("01 · "));
  assert.ok(stitched.folders[1].folderTitle.startsWith("02 · "));

  const modIds = stitched.folders.flatMap((f) => f.modules.map((m) => m.moduleId));
  assert.equal(new Set(modIds).size, modIds.length, "All moduleIds must be unique");

  const cpIds = stitched.folders.flatMap((f) =>
    f.modules.flatMap((m) => m.steps.map((s) => s.checkpoint?.checkpointId).filter(Boolean))
  );
  assert.equal(new Set(cpIds).size, cpIds.length, "All checkpointIds must be unique");

  const cardIds = stitched.folders.flatMap((f) =>
    f.modules.flatMap((m) => m.flashcards.map((c) => c.cardId))
  );
  assert.equal(new Set(cardIds).size, cardIds.length, "All cardIds must be unique");
  assert.equal(stitched.isFlatSingleModule, false);
  assert.equal(stitched.hasStudyContent, true);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.exit(1);
}
