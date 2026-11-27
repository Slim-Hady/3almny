import { z } from "zod";
import {
  VISUAL_LESSON_SCHEMA_VERSION,
  VISUAL_NODE_SHAPES,
  type CheckpointGraderResult,
  type VisualLessonBlueprint,
} from "@/lib/visual-lesson/types";

function nullToUndefined<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(
    (val) => (val === null ? undefined : val),
    schema.optional()
  );
}

export const VisualNodeStyleSchema = z.enum([
  "coral_hatch",
  "cream",
  "mint",
  "butter",
  "lavender",
  "ochre",
  "rose",
  "dark",
]);

export const VisualNodeEmphasisSchema = z.enum(["active", "normal", "dimmed"]);

export const VisualNodeGroupSchema = z.enum(["left", "right"]);

export const VisualArrowStyleSchema = z.enum([
  "coral",
  "ink",
  "mint",
  "lavender",
]);

export const VisualPacketColorSchema = z.enum([
  "coral",
  "butter",
  "mint",
  "lavender",
]);

export const VisualCalloutToneSchema = z.enum([
  "dark",
  "butter",
  "coral",
  "mint",
]);

export const MathTokenColorSchema = z.enum([
  "coral",
  "butter",
  "mint",
  "lavender",
  "ochre",
]);

export const MathPlotTypeSchema = z.enum([
  "curve_descent",
  "bar_weights",
  "state_grid",
  "tree_branches",
]);

export const VisualStepBadgeSchema = z.enum([
  "PROBLEM",
  "READ",
  "STEP",
  "KEY IDEA",
  "COST",
  "COMPARE",
  "FORMULA",
]);

export const VisualEngineTypeSchema = z.enum([
  "isometric_flow",
  "isometric_memory",
  "isometric_stack",
  "isometric_compare",
  "math_intuition",
  "flashcard_deck",
]);

export const VisualCheckpointKindSchema = z.enum([
  "click_node",
  "multiple_choice",
  "short_answer",
]);

export const CompareLabelsSchema = z.object({
  left: z.string().min(1).max(36),
  right: z.string().min(1).max(36),
});

export const MathSpecTokenSchema = z.object({
  symbolLatex: z.string().min(1),
  name: z.string().min(1).max(48),
  meaning: z.string().min(1).max(200),
  color: MathTokenColorSchema,
  linkedNodeId: nullToUndefined(z.string().min(1)),
});

export const MathSpecSchema = z.object({
  equationLatex: z.string().min(1),
  tokens: z.array(MathSpecTokenSchema).min(1).max(8),
  plotType: nullToUndefined(MathPlotTypeSchema),
  plotValues: nullToUndefined(z.array(z.number().finite()).max(16)),
  plotLabels: nullToUndefined(z.array(z.string().max(16)).max(16)),
  activePlotIndex: nullToUndefined(z.number().int().min(0)),
});

export const VisualNodeShapeSchema = z.enum(VISUAL_NODE_SHAPES);

export const VisualNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  sublabel: nullToUndefined(z.string().max(40)),
  value: nullToUndefined(z.string().max(32)),
  gridX: z.number().finite(),
  gridY: z.number().finite(),
  gridZ: nullToUndefined(z.number().finite()),
  group: nullToUndefined(VisualNodeGroupSchema),
  style: VisualNodeStyleSchema,
  emphasis: nullToUndefined(VisualNodeEmphasisSchema),
  shape: z.preprocess(
    (val) => (val === null || val === "" ? undefined : val),
    VisualNodeShapeSchema.catch("cube").optional()
  ),
});

export const VisualArrowSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  label: nullToUndefined(z.string().max(32)),
  animateDraw: nullToUndefined(z.boolean()),
  curved: nullToUndefined(z.boolean()),
  style: nullToUndefined(VisualArrowStyleSchema),
});

export const VisualPacketSchema = z.preprocess(
  (raw) => {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      if (typeof obj.arrowId !== "string" && typeof obj.pathId === "string") {
        const { pathId, ...rest } = obj;
        return { ...rest, arrowId: pathId };
      }
    }
    return raw;
  },
  z.object({
    id: z.string().min(1),
    arrowId: z.string().min(1),
    label: nullToUndefined(z.string().max(28)),
    color: nullToUndefined(VisualPacketColorSchema),
  })
);

export const VisualCalloutSchema = z.object({
  targetNodeId: z.string().min(1),
  text: z.string().min(1).max(60),
  tone: nullToUndefined(VisualCalloutToneSchema),
});

export const VisualSceneStateSchema = z.object({
  compareLabels: CompareLabelsSchema.nullable().optional(),
  nodes: z.array(VisualNodeSchema).default([]),
  arrows: z.array(VisualArrowSchema).default([]),
  packets: z.array(VisualPacketSchema).default([]),
  callouts: z.array(VisualCalloutSchema).default([]),
  mathSpec: MathSpecSchema.nullable().optional(),
});

export const VisualCheckpointSchema = z.object({
  checkpointId: z.string().min(1),
  kind: VisualCheckpointKindSchema,
  prompt: z.string().min(1).max(260),
  targetNodeId: nullToUndefined(z.string().min(1)),
  options: nullToUndefined(z.array(z.string().min(1).max(160))),
  correctOptionIndex: nullToUndefined(z.number().int().min(0)),
  expectedAnswer: nullToUndefined(z.string().min(1).max(500)),
  hint: z.string().min(1).max(240),
  explanationOnReveal: z.string().min(1).max(400),
  slideNumber: z.number().int(),
});

export const VisualStepCalloutSchema = z.object({
  type: z.enum(["KEY IDEA", "COST", "TIP", "TRAP"]),
  text: z.string().min(1).max(180),
});

export const VisualMetricSchema = z.object({
  label: z.string().min(1).max(32),
  value: z.string().min(1).max(32),
  tone: nullToUndefined(
    z.enum(["coral", "mint", "butter", "lavender", "dark"])
  ),
});

export const VisualStepSchema = z.object({
  stepIndex: z.number().int().min(0),
  badge: VisualStepBadgeSchema,
  heading: z.string().min(1).max(90),
  explanation: z.string().min(1).max(900),
  realWorldAnalogy: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional(),
  callout: VisualStepCalloutSchema.nullable().optional(),
  codeLines: z.array(z.string()).max(6).default([]),
  activeCodeLine: z.number().int().min(0).nullable().default(null),
  metrics: nullToUndefined(z.array(VisualMetricSchema).max(6)),
  sceneState: VisualSceneStateSchema,
  checkpoint: VisualCheckpointSchema.nullable().optional(),
});

export const FlashcardItemSchema = z.object({
  cardId: z.string().min(1),
  frontQuestion: z.string().min(1).max(320),
  backAnswer: z.string().min(1).max(600),
  examTip: nullToUndefined(z.string().max(240)),
  slideNumber: z.number().int(),
});

export const VisualModuleSchema = z.object({
  moduleId: z.string().min(1),
  title: z.string().min(1).max(90),
  summary: z.string().min(1).max(260),
  slideNumbers: z.array(z.number().int()).default([]),
  visualType: VisualEngineTypeSchema,
  steps: z.array(VisualStepSchema).default([]),
  flashcards: z.array(FlashcardItemSchema).default([]),
});

export const VisualFolderSchema = z.object({
  folderId: z.string().min(1),
  folderTitle: z.string().min(1).max(90),
  modules: z.array(VisualModuleSchema).min(1).max(6),
});

export const VisualLessonBlueprintSchema = z.object({
  _outline: nullToUndefined(z.array(z.string())),
  pdfId: z.string().min(1),
  schemaVersion: z.preprocess(
    (val) => (val === "1.1" ? VISUAL_LESSON_SCHEMA_VERSION : val),
    z.literal(VISUAL_LESSON_SCHEMA_VERSION)
  ),
  title: z.string().min(1).max(120),
  isFlatSingleModule: z.boolean(),
  hasStudyContent: z.boolean(),
  skippedLogisticsCount: z.number().int().min(0).default(0),
  folders: z.array(VisualFolderSchema).max(8).default([]),
});

export const CheckpointGraderResultSchema = z.object({
  score: z.number().min(0).max(100),
  passed: z.boolean(),
  feedback: z.string().min(1).max(400),
  hint: z.string().max(260),
});

export const GenerateVisualLessonBodySchema = z.object({
  force: z.boolean().optional().default(false),
});

export const SubmitCheckpointBodySchema = z.object({
  moduleId: z.string().min(1),
  stepIndex: z.number().int().min(0),
  kind: VisualCheckpointKindSchema,
  selectedNodeId: z.string().min(1).optional(),
  selectedOptionIndex: z.number().int().min(0).optional(),
  answerText: z.string().trim().max(1000).optional(),
  revealSolution: z.boolean().optional().default(false),
});

export const UpdateProgressBodySchema = z
  .object({
    lastModuleId: z.string().min(1).nullable().optional(),
    lastStepIndex: z.number().int().min(0).optional(),
    completedStepKey: z.string().min(1).max(120).optional(),
    flashcardUpdate: z
      .object({
        cardId: z.string().min(1).max(120),
        state: z.enum(["got_it", "review_again"]),
      })
      .optional(),
  })
  .refine(
    (v) =>
      v.lastModuleId !== undefined ||
      v.lastStepIndex !== undefined ||
      v.completedStepKey !== undefined ||
      v.flashcardUpdate !== undefined,
    { message: "Provide at least one progress field to update." }
  );

// Compile-time structural alignment checks against locked types.ts
type _AssertBlueprintMatches =
  z.output<typeof VisualLessonBlueprintSchema> extends VisualLessonBlueprint
    ? true
    : never;
type _AssertGraderMatches =
  z.output<typeof CheckpointGraderResultSchema> extends CheckpointGraderResult
    ? true
    : never;
export const _SCHEMA_TYPE_CHECK: [_AssertBlueprintMatches, _AssertGraderMatches] =
  [true, true];
