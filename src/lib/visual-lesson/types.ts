export const VISUAL_LESSON_SCHEMA_VERSION = "1.2" as const;
export const VISUAL_LESSON_PROMPT_VERSION = "visual_lesson_v3" as const;
export const CHECKPOINT_GRADER_PROMPT_VERSION = "checkpoint_grade_v2" as const;
export const MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL = 3 as const;

export const VISUAL_LESSON_LIMITS = {
  MAX_FOLDERS: 8,
  MAX_MODULES_PER_FOLDER: 6,
  MIN_STEPS_PER_25D_MODULE: 2,
  MAX_STEPS_PER_25D_MODULE: 6,
  MIN_FLASHCARDS_PER_DECK: 2,
  MAX_FLASHCARDS_PER_DECK: 8,
  MAX_NODES_PER_STEP: 6,
  MAX_NODE_LABEL_LENGTH: 28,
  MAX_CALLOUT_TEXT_LENGTH: 36,
  MAX_COMPARE_LABEL_LENGTH: 36,
  MAX_PLOT_LABEL_LENGTH: 16,
  MAX_TITLE_LENGTH: 80,
  MAX_MODULE_TITLE_LENGTH: 60,
  MAX_HEADING_LENGTH: 60,
  MAX_CODE_LINES: 6,
  GRID_X_MIN: 0,
  GRID_X_MAX: 4,
  GRID_Y_MIN: 0,
  GRID_Y_MAX: 3,
  GRID_Z_MIN: 0,
  GRID_Z_MAX: 4,
  SHORT_ANSWER_PASS_SCORE: 70,
  CHUNK_STUDY_SLIDE_THRESHOLD: 35,
  CHUNK_TARGET_SLIDES: 25,
} as const;

export type VisualEngineType =
  | "isometric_flow"
  | "isometric_memory"
  | "isometric_stack"
  | "isometric_compare"
  | "math_intuition"
  | "flashcard_deck";

export type VisualStepBadge =
  | "PROBLEM"
  | "READ"
  | "STEP"
  | "KEY IDEA"
  | "COST"
  | "COMPARE"
  | "FORMULA";

export type StepCalloutType = "KEY IDEA" | "COST" | "TIP" | "TRAP";

export type MetricTone = "coral" | "mint" | "butter" | "lavender" | "dark";

export type VisualNodeStyle =
  | "coral_hatch"
  | "cream"
  | "mint"
  | "butter"
  | "lavender"
  | "ochre"
  | "rose"
  | "dark";

export type VisualNodeEmphasis = "active" | "normal" | "dimmed";

export type VisualNodeGroup = "left" | "right";

export type VisualArrowStyle = "coral" | "ink" | "mint" | "lavender";

export type VisualPacketColor = "coral" | "butter" | "mint" | "lavender";

export type VisualCalloutTone = "dark" | "butter" | "coral" | "mint";

export type MathTokenColor = "coral" | "butter" | "mint" | "lavender" | "ochre";

export type MathPlotType =
  | "curve_descent"
  | "bar_weights"
  | "state_grid"
  | "tree_branches";

export type VisualCheckpointKind =
  | "click_node"
  | "multiple_choice"
  | "short_answer";

export type FlashcardRecallState = "got_it" | "review_again";

export interface VisualStepCallout {
  type: StepCalloutType;
  text: string;
}

export interface VisualMetric {
  label: string;
  value: string;
  tone?: MetricTone;
}

export interface CompareLabels {
  left: string;
  right: string;
}

export const VISUAL_NODE_SHAPES = [
  "cube",
  "sensor",
  "microcontroller",
  "gateway",
  "actuator",
  "server",
  "database",
  "cloud",
  "device",
  "user",
  "shield",
  "brain",
  "queue",
  "battery",
  "globe",
  "gear",
  "document",
  "home",
] as const;

export type VisualNodeShape = (typeof VISUAL_NODE_SHAPES)[number];

export interface VisualNode {
  id: string;
  label: string;
  sublabel?: string;
  value?: string;
  gridX: number;
  gridY: number;
  gridZ?: number;
  group?: VisualNodeGroup;
  style: VisualNodeStyle;
  emphasis?: VisualNodeEmphasis;
  /** Optional real-world 2.5D isometric object shape (defaults to classic cube). */
  shape?: VisualNodeShape;
}

export interface VisualArrow {
  id: string;
  from: string;
  to: string;
  label?: string;
  animateDraw?: boolean;
  curved?: boolean;
  style?: VisualArrowStyle;
}

export interface VisualPacket {
  id: string;
  arrowId: string;
  label?: string;
  color?: VisualPacketColor;
}

export interface VisualCallout {
  targetNodeId: string;
  text: string;
  tone?: VisualCalloutTone;
}

export interface MathSpecToken {
  /** Raw KaTeX LaTeX symbol WITHOUT surrounding `$` or `$$` delimiters. */
  symbolLatex: string;
  name: string;
  meaning: string;
  color: MathTokenColor;
  linkedNodeId?: string;
}

export interface MathSpec {
  /** Raw KaTeX LaTeX equation WITHOUT surrounding `$` or `$$` delimiters. */
  equationLatex: string;
  tokens: MathSpecToken[];
  plotType?: MathPlotType;
  plotValues?: number[];
  plotLabels?: string[];
  activePlotIndex?: number;
}

export interface VisualSceneState {
  compareLabels?: CompareLabels | null;
  nodes: VisualNode[];
  arrows: VisualArrow[];
  packets: VisualPacket[];
  callouts: VisualCallout[];
  mathSpec?: MathSpec | null;
}

export interface VisualCheckpoint {
  checkpointId: string;
  kind: VisualCheckpointKind;
  prompt: string;
  targetNodeId?: string;
  options?: string[];
  correctOptionIndex?: number;
  expectedAnswer?: string;
  hint: string;
  explanationOnReveal: string;
  slideNumber: number;
}

export interface VisualStep {
  stepIndex: number;
  badge: VisualStepBadge;
  heading: string;
  explanation: string;
  /** Optional everyday real-world picture/analogy helping a first-time learner visualize this step. */
  realWorldAnalogy?: string | null;
  callout?: VisualStepCallout | null;
  codeLines: string[];
  activeCodeLine: number | null;
  metrics?: VisualMetric[];
  sceneState: VisualSceneState;
  checkpoint?: VisualCheckpoint | null;
}

export interface FlashcardItem {
  cardId: string;
  frontQuestion: string;
  backAnswer: string;
  examTip?: string;
  slideNumber: number;
}

export interface VisualModule {
  moduleId: string;
  title: string;
  summary: string;
  slideNumbers: number[];
  visualType: VisualEngineType;
  steps: VisualStep[];
  flashcards: FlashcardItem[];
}

export interface VisualFolder {
  folderId: string;
  folderTitle: string;
  modules: VisualModule[];
}

export interface VisualLessonBlueprint {
  _outline?: string[];
  pdfId: string;
  schemaVersion: typeof VISUAL_LESSON_SCHEMA_VERSION;
  title: string;
  isFlatSingleModule: boolean;
  hasStudyContent: boolean;
  skippedLogisticsCount: number;
  folders: VisualFolder[];
}

export interface VisualLessonProgressState {
  lastModuleId: string | null;
  lastStepIndex: number;
  /** Entries formatted as `${moduleId}:${stepIndex}` */
  completedStepKeys: string[];
  /** Entries formatted as `${moduleId}:${stepIndex}` */
  unlockedCheckpoints: string[];
  /** Map of `${moduleId}:${stepIndex}` -> failed/submitted attempt count */
  checkpointAttempts: Record<string, number>;
  /** Map of `cardId` -> active recall mastery state */
  flashcardStates: Record<string, FlashcardRecallState>;
  updatedAt: string | null;
}

export interface VisualLessonMeta {
  cached: boolean;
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
  updatedAt: string;
}

export interface VisualLessonReadyResponse {
  status: "ready";
  blueprint: VisualLessonBlueprint;
  progress: VisualLessonProgressState;
  meta: VisualLessonMeta;
}

export interface VisualLessonNotGeneratedResponse {
  status: "not_generated";
}

export type GetVisualLessonResponse =
  | VisualLessonReadyResponse
  | VisualLessonNotGeneratedResponse;

export interface GenerateVisualLessonRequest {
  force?: boolean;
}

export type GenerateVisualLessonResponse = VisualLessonReadyResponse;

export interface SubmitCheckpointRequest {
  moduleId: string;
  stepIndex: number;
  kind: VisualCheckpointKind;
  selectedNodeId?: string;
  selectedOptionIndex?: number;
  answerText?: string;
  revealSolution?: boolean;
}

export interface SubmitCheckpointResponse {
  passed: boolean;
  score: number;
  feedback: string;
  hint: string;
  attempts: number;
  canRevealSolution: boolean;
  unlocked: boolean;
  explanation?: string;
  progress: VisualLessonProgressState;
}

export interface UpdateVisualLessonProgressRequest {
  lastModuleId?: string | null;
  lastStepIndex?: number;
  completedStepKey?: string;
  flashcardUpdate?: {
    cardId: string;
    state: FlashcardRecallState;
  };
}

export interface UpdateVisualLessonProgressResponse {
  progress: VisualLessonProgressState;
}

export interface CheckpointGraderResult {
  score: number;
  passed: boolean;
  feedback: string;
  hint: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function makeVisualStepKey(moduleId: string, stepIndex: number): string {
  return `${moduleId}:${stepIndex}`;
}

export function createEmptyVisualLessonProgress(): VisualLessonProgressState {
  return {
    lastModuleId: null,
    lastStepIndex: 0,
    completedStepKeys: [],
    unlockedCheckpoints: [],
    checkpointAttempts: {},
    flashcardStates: {},
    updatedAt: null,
  };
}

interface VisualLessonProgressRecordLike {
  lastModuleId: string | null;
  lastStepIndex: number;
  completedStepKeys: unknown;
  unlockedCheckpoints: unknown;
  checkpointAttempts: unknown;
  flashcardStates: unknown;
  updatedAt: Date;
}

function toUniqueStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function toNumberRecord(value: unknown): Record<string, number> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

function toFlashcardStateRecord(
  value: unknown
): Record<string, FlashcardRecallState> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, FlashcardRecallState> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === "got_it" || v === "review_again") {
      out[k] = v;
    }
  }
  return out;
}

export function serializeVisualLessonProgress(
  record: VisualLessonProgressRecordLike | null | undefined
): VisualLessonProgressState {
  if (!record) {
    return createEmptyVisualLessonProgress();
  }
  return {
    lastModuleId: record.lastModuleId ?? null,
    lastStepIndex:
      typeof record.lastStepIndex === "number" && record.lastStepIndex >= 0
        ? Math.floor(record.lastStepIndex)
        : 0,
    completedStepKeys: toUniqueStringArray(record.completedStepKeys),
    unlockedCheckpoints: toUniqueStringArray(record.unlockedCheckpoints),
    checkpointAttempts: toNumberRecord(record.checkpointAttempts),
    flashcardStates: toFlashcardStateRecord(record.flashcardStates),
    updatedAt: record.updatedAt.toISOString(),
  };
}
