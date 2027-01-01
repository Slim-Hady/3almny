import { z } from "zod";
import {
  EXCALIDRAW_BEAT_DRAW_KINDS,
  EXCALIDRAW_BOARD_NOTE_KINDS,
  EXCALIDRAW_DOODLES,
  EXCALIDRAW_LIMITS,
  EXCALIDRAW_MODES,
  EXCALIDRAW_SCENE_TYPES,
  EXCALIDRAW_SCHEMA_VERSION,
  EXCALIDRAW_SKETCH_TYPES,
  VISUAL_PATTERNS,
  type ExcalidrawTeachingPlan,
} from "@/lib/excalidraw/types";

// ---------------------------------------------------------------------------
// LLM Output Schemas (generous defaults for high Attempt-1 parse reliability)
// ---------------------------------------------------------------------------

export const ExcalidrawNodeSpecSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(160),
  sublabel: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  kind: z
    .enum(["hero", "step", "free_label", "formula_dark", "callout", "decision"])
    .catch("step")
    .default("step"),
  color: z
    .enum([
      "coral",
      "mint",
      "butter",
      "cream",
      "lavender",
      "dark",
      "rose",
      "ochre",
    ])
    .catch("cream")
    .default("cream"),
  group: z
    .enum(["left", "right"])
    .optional()
    .catch(undefined),
  doodle: z
    .enum(EXCALIDRAW_DOODLES)
    .optional()
    .catch(undefined),
});

export const ExcalidrawEdgeSpecSchema = z.object({
  id: z.string().trim().min(1).max(64),
  from: z.string().trim().min(1).max(64),
  to: z.string().trim().min(1).max(64),
  label: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  style: z.enum(["solid", "dashed"]).catch("solid").default("solid"),
});

export const ExcalidrawPencilMarkSpecSchema = z.object({
  targetNodeId: z.string().trim().min(1).max(64),
  kind: z
    .enum(["circle", "underline", "highlight", "star", "warning"])
    .catch("underline")
    .default("underline"),
  color: z
    .enum(["coral", "butter", "mint", "lavender", "ink"])
    .optional()
    .catch(undefined),
});

export const ExcalidrawHandwrittenNoteSpecSchema = z.object({
  targetNodeId: z.string().trim().min(1).max(64),
  text: z.string().trim().min(1).max(180),
  kind: z
    .enum(["analogy", "example", "plain_english", "exam_trap"])
    .catch("plain_english")
    .default("plain_english"),
});

export const ExcalidrawBoardNoteSpecSchema = z.object({
  text: z.string().trim().min(1).max(280),
  kind: z
    .enum(EXCALIDRAW_BOARD_NOTE_KINDS)
    .catch("point")
    .default("point"),
});

const PencilColorEnum = z.enum(["coral", "butter", "mint", "lavender", "ink"]);
const NodeColorEnum = z.enum([
  "coral",
  "mint",
  "butter",
  "cream",
  "lavender",
  "dark",
  "rose",
  "ochre",
]);

export const ExcalidrawSketchSpecSchema = z.object({
  type: z.enum(EXCALIDRAW_SKETCH_TYPES),
  title: z.string().trim().min(1).max(120),
  xLabel: z.string().trim().max(48).optional().catch(undefined),
  yLabel: z.string().trim().max(48).optional().catch(undefined),
  curve: z
    .enum([
      "ascending",
      "descending",
      "bell",
      "u_curve",
      "s_curve",
      "sine",
      "step",
    ])
    .optional()
    .catch(undefined),
  markers: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(48),
        pos: z.coerce.number().min(0.05).max(0.95).catch(0.5),
      })
    )
    .max(4)
    .optional()
    .catch(undefined),
  cells: z
    .array(
      z.object({
        address: z.string().trim().min(1).max(24),
        value: z.string().trim().min(1).max(32),
        highlight: z.boolean().optional(),
      })
    )
    .max(6)
    .optional()
    .catch(undefined),
  pointer: z
    .object({
      fromIndex: z.coerce.number().int().min(0).max(5),
      toIndex: z.coerce.number().int().min(0).max(5),
      label: z.string().trim().max(32).optional(),
    })
    .optional()
    .catch(undefined),
  layers: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(48),
        detail: z.string().trim().max(80).optional(),
        color: NodeColorEnum.optional().catch(undefined),
      })
    )
    .max(5)
    .optional()
    .catch(undefined),
  direction: z.enum(["up", "down", "both"]).optional().catch(undefined),
  headers: z.array(z.string().trim().min(1).max(32)).max(4).optional().catch(undefined),
  rows: z
    .array(z.array(z.string().trim().max(44)).max(4))
    .max(5)
    .optional()
    .catch(undefined),
  stages: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(42),
        arrowLabel: z.string().trim().max(26).optional(),
      })
    )
    .max(5)
    .optional()
    .catch(undefined),
  root: z.string().trim().max(52).optional().catch(undefined),
  branches: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(36),
        leaf: z.string().trim().max(48).optional(),
      })
    )
    .max(4)
    .optional()
    .catch(undefined),
  leftActor: z.string().trim().max(36).optional().catch(undefined),
  rightActor: z.string().trim().max(36).optional().catch(undefined),
  events: z
    .array(
      z.object({
        from: z.enum(["left", "right"]).catch("left"),
        label: z.string().trim().min(1).max(48),
      })
    )
    .max(5)
    .optional()
    .catch(undefined),
  strokes: z
    .array(
      z.object({
        points: z
          .array(
            z.tuple([
              z.coerce.number().min(0).max(100),
              z.coerce.number().min(0).max(100),
            ])
          )
          .min(2)
          .max(24),
        color: PencilColorEnum.optional().catch(undefined),
        closed: z.boolean().optional(),
      })
    )
    .max(12)
    .optional()
    .catch(undefined),
  labels: z
    .array(
      z.object({
        x: z.coerce.number().min(0).max(100),
        y: z.coerce.number().min(0).max(100),
        text: z.string().trim().min(1).max(42),
        color: PencilColorEnum.optional().catch(undefined),
      })
    )
    .max(8)
    .optional()
    .catch(undefined),
});

export const ExcalidrawWorkedExampleSpecSchema = z.object({
  problemTitle: z.string().trim().min(1).max(140),
  given: z.string().trim().min(1).max(260),
  steps: z
    .array(
      z.object({
        stepLabel: z.string().trim().min(1).max(80),
        work: z.string().trim().min(1).max(220),
        why: z.string().trim().min(1).max(220),
      })
    )
    .min(1)
    .max(5),
  finalAnswer: z.string().trim().min(1).max(220),
});

const OptionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .catch(undefined);

export const ExcalidrawBeatDrawSpecSchema = z.object({
  kind: z.enum(EXCALIDRAW_BEAT_DRAW_KINDS).catch("component_card"),
  id: OptionalTrimmedString(64),
  title: OptionalTrimmedString(140),
  label: OptionalTrimmedString(140),
  detail: OptionalTrimmedString(260),
  text: OptionalTrimmedString(320),
  chips: z
    .array(z.string().trim().min(1).max(64))
    .max(5)
    .optional()
    .catch(undefined),
  cardStyle: z
    .enum(["hero", "component", "decision", "formula_dark", "callout", "data"])
    .optional()
    .catch(undefined),
  color: NodeColorEnum.optional().catch(undefined),
  zone: z
    .enum(["left", "center", "right", "top", "bottom"])
    .optional()
    .catch(undefined),
  doodle: z.enum(EXCALIDRAW_DOODLES).optional().catch(undefined),
  fromId: OptionalTrimmedString(64),
  toId: OptionalTrimmedString(64),
  payload: OptionalTrimmedString(90),
  lineStyle: z.enum(["solid", "dashed"]).optional().catch(undefined),
  formula: OptionalTrimmedString(220),
  symbol: OptionalTrimmedString(48),
  meaning: OptionalTrimmedString(220),
  example: OptionalTrimmedString(180),
  headers: z
    .array(z.string().trim().min(1).max(48))
    .max(5)
    .optional()
    .catch(undefined),
  cells: z
    .array(z.string().trim().max(96))
    .max(5)
    .optional()
    .catch(undefined),
  highlightCol: z.coerce.number().int().min(0).max(4).optional().catch(undefined),
  actors: z
    .array(z.string().trim().min(1).max(44))
    .max(3)
    .optional()
    .catch(undefined),
  fromIndex: z.coerce.number().int().min(0).max(6).optional().catch(undefined),
  toIndex: z.coerce.number().int().min(0).max(6).optional().catch(undefined),
  note: OptionalTrimmedString(140),
  layerNumber: z.coerce.number().int().min(1).max(8).optional().catch(undefined),
  flowDir: z.enum(["up", "down", "both"]).optional().catch(undefined),
  xLabel: OptionalTrimmedString(64),
  yLabel: OptionalTrimmedString(64),
  curve: z
    .enum(["ascending", "descending", "bell", "u_curve", "s_curve", "sine", "step"])
    .optional()
    .catch(undefined),
  pos: z.coerce.number().min(0.05).max(0.95).optional().catch(undefined),
  dashed: z.boolean().optional().catch(undefined),
  memoryCells: z
    .array(
      z.object({
        address: z.string().trim().min(1).max(28),
        value: z.string().trim().min(1).max(40),
        tag: OptionalTrimmedString(28),
        highlight: z.boolean().optional().catch(undefined),
      })
    )
    .max(7)
    .optional()
    .catch(undefined),
  stageNumber: z.coerce.number().int().min(1).max(6).optional().catch(undefined),
  arrowLabel: OptionalTrimmedString(40),
  leaf: OptionalTrimmedString(90),
  subItems: z
    .array(z.string().trim().min(1).max(72))
    .max(4)
    .optional()
    .catch(undefined),
  given: OptionalTrimmedString(320),
  stepNumber: z.coerce.number().int().min(1).max(6).optional().catch(undefined),
  stepLabel: OptionalTrimmedString(96),
  work: OptionalTrimmedString(260),
  why: OptionalTrimmedString(260),
  finalAnswer: OptionalTrimmedString(260),
  badge: z
    .enum(["INTUITION", "EXAMPLE", "WHY", "EXAM TRAP", "KEY RULE", "VERDICT"])
    .optional()
    .catch(undefined),
  targetId: OptionalTrimmedString(64),
  markKind: z
    .enum(["circle", "underline", "highlight", "star", "warning"])
    .optional()
    .catch(undefined),
  markColor: PencilColorEnum.optional().catch(undefined),
});

export const ExcalidrawStepBeatSpecSchema = z.object({
  beatId: z.string().trim().min(1).max(64).catch("b1").default("b1"),
  say: z.string().trim().min(1).max(560),
  caption: OptionalTrimmedString(180),
  draw: ExcalidrawBeatDrawSpecSchema,
  alsoMark: z
    .object({
      targetId: z.string().trim().min(1).max(64),
      markKind: z
        .enum(["circle", "underline", "highlight", "star", "warning"])
        .catch("underline")
        .default("underline"),
      color: PencilColorEnum.optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  mood: z
    .enum(["explaining", "formula_gold", "question", "pop_quiz"])
    .optional()
    .catch(undefined),
});

export const ExcalidrawStepSpecSchema = z
  .object({
    stepId: z.string().trim().min(1).max(64),
    title: z
      .string()
      .trim()
      .max(120)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
    sceneType: z.enum(EXCALIDRAW_SCENE_TYPES).optional().catch(undefined),
    slideNumbers: z
      .array(z.coerce.number().int().min(1))
      .max(12)
      .optional()
      .catch(undefined),
    beats: z
      .array(ExcalidrawStepBeatSpecSchema)
      .max(10)
      .optional()
      .catch(undefined),
    spokenLine: z.string().trim().max(3200).optional().default(""),
    boardNotes: z
      .array(ExcalidrawBoardNoteSpecSchema)
      .max(7)
      .optional()
      .catch(undefined),
    sketch: ExcalidrawSketchSpecSchema.optional().catch(undefined),
    workedExample: ExcalidrawWorkedExampleSpecSchema.optional().catch(undefined),
    almyMood: z
      .enum(["explaining", "formula_gold", "question", "pop_quiz"])
      .catch("explaining")
      .default("explaining"),
    nodes: z.array(ExcalidrawNodeSpecSchema).default([]),
    edges: z.array(ExcalidrawEdgeSpecSchema).default([]),
    pencilMarks: z
      .array(ExcalidrawPencilMarkSpecSchema)
      .max(4)
      .optional()
      .catch(undefined),
    handwrittenNotes: z
      .array(ExcalidrawHandwrittenNoteSpecSchema)
      .max(3)
      .optional()
      .catch(undefined),
  })
  .transform((step) => {
    const derivedSpoken =
      step.spokenLine && step.spokenLine.trim().length > 0
        ? step.spokenLine.trim()
        : (step.beats ?? [])
            .map((b) => b.say.trim())
            .filter(Boolean)
            .join(" ");
    return {
      ...step,
      spokenLine:
        derivedSpoken || step.title || "Let us walk through this idea step by step.",
    };
  });

export const QuickPopCheckSchema = z.object({
  question: z.string().trim().min(1).max(260),
  options: z
    .array(z.string().trim().min(1).max(140))
    .min(2)
    .transform((arr): [string, string] => [arr[0], arr[1]]),
  correctIndex: z
    .union([z.literal(0), z.literal(1)])
    .catch(0)
    .default(0),
  reactionRight: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .catch("Spot on! You nailed that intuition.")
    .default("Spot on! You nailed that intuition."),
  reactionWrong: z
    .string()
    .trim()
    .min(1)
    .max(240)
    .catch("Close! Trace the diagram arrows once more to see why.")
    .default("Close! Trace the diagram arrows once more to see why."),
});

export const WrittenCheckSchema = z.object({
  question: z.string().trim().min(1).max(320),
  idealPoints: z.array(z.string().trim().min(1).max(180)).max(4).default([]),
  hint: z
    .string()
    .trim()
    .max(240)
    .catch("Think about the main arrow connecting the two boxes on the board.")
    .default("Think about the main arrow connecting the two boxes on the board."),
});

export const GuidedCheckItemSchema = z.discriminatedUnion("kind", [
  QuickPopCheckSchema.extend({ kind: z.literal("mcq") }),
  WrittenCheckSchema.extend({ kind: z.literal("written") }),
]);

export type GuidedCheckItemOutput = z.infer<typeof GuidedCheckItemSchema>;

export const ExcalidrawTopicSpecSchema = z.object({
  topicNumber: z.coerce.number().int().min(1).default(1),
  title: z.string().trim().min(1).max(140),
  slideNumbers: z
    .array(z.coerce.number().int().min(1))
    .default([1]),
  visualPattern: z.enum(VISUAL_PATTERNS).catch("flow").default("flow"),
  keyTakeaway: z
    .string()
    .trim()
    .min(1)
    .max(320)
    .default("Trace how the core components interact in this topic."),
  guidedCheckPrompt: z
    .string()
    .trim()
    .min(1)
    .max(360)
    .default("Explain the core mechanism and how the key parts connect in your own words."),
  teachBackPrompt: z
    .string()
    .trim()
    .min(1)
    .max(360)
    .default("Teach this concept from scratch in your own words with a clear sketch if helpful."),
  keyCriteria: z.array(z.string().trim().min(1).max(200)).default([]),
  guidedChecks: z
    .array(GuidedCheckItemSchema)
    .max(10)
    .optional()
    .catch(undefined),
  quickPopCheck: QuickPopCheckSchema.nullable().optional().catch(null).default(null),
  writtenCheck: WrittenCheckSchema.nullable().optional().catch(null).default(null),
  steps: z.array(ExcalidrawStepSpecSchema).min(1).max(12),
});

export const ExcalidrawTeachingPlanSchema: z.ZodType<
  ExcalidrawTeachingPlan,
  z.ZodTypeDef,
  unknown
> = z.object({
  schemaVersion: z
    .literal(EXCALIDRAW_SCHEMA_VERSION)
    .catch(EXCALIDRAW_SCHEMA_VERSION)
    .default(EXCALIDRAW_SCHEMA_VERSION),
  lectureId: z.string().trim().min(1).default("unknown"),
  title: z.string().trim().min(1).max(160),
  hasStudyContent: z.boolean().default(true),
  skippedSlideNumbers: z
    .array(z.coerce.number().int().min(1))
    .default([]),
  topics: z.array(ExcalidrawTopicSpecSchema).default([]),
});

export const ExcalidrawQaMiniNodeSchema = z.object({
  label: z.string().trim().min(1).max(72),
  sublabel: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  kind: z
    .enum(["step", "formula_dark", "callout", "free_label"])
    .catch("callout")
    .default("callout"),
});

export type ExcalidrawQaMiniNode = z.infer<typeof ExcalidrawQaMiniNodeSchema>;

export const ExcalidrawQaAiOutputSchema = z.object({
  spokenAnswer: z.string().trim().min(1).max(700),
  ccLine: z.string().trim().min(1).max(320),
  miniNodes: z.array(ExcalidrawQaMiniNodeSchema).max(5).default([]),
});

export type ExcalidrawQaAiOutput = z.infer<typeof ExcalidrawQaAiOutputSchema>;

export const ExcalidrawGradeAiOutputSchema = z.object({
  score: z.coerce.number().min(0).max(100),
  strengths: z.array(z.string().trim().min(1).max(240)).default([]),
  missingLinks: z.array(z.string().trim().min(1).max(240)).default([]),
  gentleHint: z.string().trim().max(360).default(""),
  spokenFeedback: z.string().trim().min(1).max(600),
});

export type ExcalidrawGradeAiOutput = z.infer<
  typeof ExcalidrawGradeAiOutputSchema
>;

// ---------------------------------------------------------------------------
// HTTP REST Request Schemas
// ---------------------------------------------------------------------------

export const GenerateExcalidrawPlanRequestSchema = z.object({
  forceRegenerate: z.boolean().optional().default(false),
});

export const ExcalidrawQaRequestSchema = z.object({
  topicNumber: z.coerce.number().int().min(1),
  question: z
    .string()
    .trim()
    .min(1, "Please ask a question first.")
    .max(
      EXCALIDRAW_LIMITS.MAX_QUESTION_LENGTH,
      `Question must be at most ${EXCALIDRAW_LIMITS.MAX_QUESTION_LENGTH} characters.`
    ),
  currentStepId: z.string().trim().max(80).optional(),
  existingQaCount: z.coerce.number().int().min(0).max(500).optional(),
  existingQaBottomY: z.coerce.number().min(0).max(1_000_000).optional(),
  anchorNodeId: z.string().trim().max(80).optional(),
});

export const ExcalidrawGradeElementSummarySchema = z.object({
  type: z.string().trim().min(1).max(40),
  text: z.string().max(300).optional(),
});

export const ExcalidrawGradeRequestSchema = z.object({
  mode: z.enum(["GUIDED_CHECK", "TEACH_BACK"]),
  topicNumber: z.coerce.number().int().min(1),
  topicNumbers: z.array(z.coerce.number().int().min(1)).max(12).optional(),
  scope: z
    .enum(["single_topic", "selected_topics", "whole_lecture"])
    .optional(),
  checkQuestion: z.string().trim().max(400).optional(),
  boardPngBase64: z.string().max(6_500_000).optional(),
  transcript: z
    .string()
    .max(EXCALIDRAW_LIMITS.MAX_TRANSCRIPT_LENGTH)
    .optional()
    .default(""),
  elementSummary: z
    .array(ExcalidrawGradeElementSummarySchema)
    .max(300)
    .optional(),
});

export const ExcalidrawTranscriptEntrySchema = z.object({
  id: z.string().trim().min(1).max(80),
  role: z.enum(["student", "tutor"]),
  text: z.string().max(2000),
  timestamp: z.string().trim().min(1).max(64),
});

export const SaveExcalidrawSessionRequestSchema = z
  .object({
    mode: z.enum(EXCALIDRAW_MODES),
    elements: z.array(z.record(z.string(), z.unknown())).max(3000).optional(),
    appState: z.record(z.string(), z.unknown()).optional(),
    qaBoxes: z.array(z.record(z.string(), z.unknown())).max(200).optional(),
    transcript: z
      .array(ExcalidrawTranscriptEntrySchema)
      .max(EXCALIDRAW_LIMITS.MAX_TRANSCRIPT_ENTRIES)
      .optional(),
    lastTopicIndex: z.number().int().min(0).max(100).optional(),
    lastStepIndex: z.number().int().min(0).max(100).optional(),
  })
  .refine(
    (data) =>
      data.elements !== undefined ||
      data.appState !== undefined ||
      data.qaBoxes !== undefined ||
      data.transcript !== undefined ||
      data.lastTopicIndex !== undefined ||
      data.lastStepIndex !== undefined,
    {
      message:
        "Provide at least one session field (elements, appState, qaBoxes, transcript, lastTopicIndex, or lastStepIndex).",
    }
  );
