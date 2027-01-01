export const EXCALIDRAW_SCHEMA_VERSION = "1.0" as const;
export const EXCALIDRAW_PLAN_PROMPT_VERSION = "excalidraw_plan_v11" as const;
/**
 * Bump whenever the deterministic layout compiler changes so cached
 * `compiled` bundles stored in ExcalidrawPlan.planJson are recompiled on read.
 */
export const EXCALIDRAW_LAYOUT_VERSION = "board_v11_short_captions" as const;
export const EXCALIDRAW_QA_PROMPT_VERSION = "excalidraw_qa_v2" as const;
export const EXCALIDRAW_GRADE_PROMPT_VERSION = "excalidraw_grade_v1" as const;

export const EXCALIDRAW_ERROR_CODES = {
  UNAUTHORIZED: "UNAUTHORIZED",
  NOT_FOUND: "NOT_FOUND",
  LECTURE_NOT_READY: "LECTURE_NOT_READY",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  EMPTY_SUBMISSION: "EMPTY_SUBMISSION",
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
  AI_UPSTREAM_ERROR: "AI_UPSTREAM_ERROR",
} as const;

export type ExcalidrawErrorCode =
  (typeof EXCALIDRAW_ERROR_CODES)[keyof typeof EXCALIDRAW_ERROR_CODES];

export const EXCALIDRAW_LIMITS = {
  MIN_TOPICS: 1,
  MAX_TOPICS: 10,
  MIN_STEPS_PER_TOPIC: 2,
  MAX_STEPS_PER_TOPIC: 6,
  MIN_BEATS_PER_STEP: 2,
  MAX_BEATS_PER_STEP: 8,
  MIN_NODES_PER_TOPIC: 2,
  MAX_NODES_PER_TOPIC: 6,
  MAX_QA_MINI_NODES: 3,
  MIN_KEY_CRITERIA: 2,
  MAX_KEY_CRITERIA: 5,
  MAX_NODE_LABEL_LENGTH: 64,
  MAX_NODE_SUBLABEL_LENGTH: 140,
  MAX_EDGE_LABEL_LENGTH: 40,
  MAX_STEP_TITLE_LENGTH: 96,
  MAX_BOARD_NOTES_PER_STEP: 6,
  MAX_BOARD_NOTE_LENGTH: 220,
  MAX_SPOKEN_LINE_LENGTH: 2800,
  MAX_BEAT_SAY_LENGTH: 420,
  MAX_KEY_TAKEAWAY_LENGTH: 260,
  MAX_QUESTION_LENGTH: 600,
  MAX_TRANSCRIPT_LENGTH: 10000,
  MAX_TRANSCRIPT_ENTRIES: 200,
  MAX_BOARD_PNG_BYTES: 4 * 1024 * 1024,
  CHUNK_STUDY_SLIDE_THRESHOLD: 14,
  CHUNK_TARGET_SLIDES: 11,
  GUIDED_CHECK_PASS_SCORE: 70,
  TEACH_BACK_EXAM_READY_SCORE: 75,
} as const;

/**
 * Super-Organized 3-Column Master Whiteboard Grid (pixels in Excalidraw scene space).
 * - Col 1 (0..140): Left Chapter Index Spine
 * - Col 2 (180..1460): Full-Width Mentor Visual Stage (1280px width — spacious 1200px inner canvas!)
 * - Col 3 (1580..2040): Dedicated Right Margin Q&A / Guided-Check Lane (+120px clear gutter)
 */
export const BOARD_GRID = {
  startY: 60,
  col1: {
    x: 0,
    endX: 140,
    width: 140,
    railX: 68,
  },
  col2: {
    x: 180,
    endX: 1460,
    width: 1280,
    innerPadding: 40,
    headerHeight: 76,
    takeawayHeight: 70,
    topicGapY: 220,
    minNodeGapX: 156,
    minNodeGapY: 116,
  },
  col3: {
    x: 1580,
    endX: 2040,
    width: 460,
    gutterX: 120,
    qaGapY: 40,
  },
} as const;

/**
 * 3almny Warm Editorial / Chalkboard Excalidraw Color Palette.
 */
export const EXCALIDRAW_PALETTE = {
  warmPaper: "#FAF6EE",
  charcoal: "#18181B",
  coral: "#E86F51",
  mint: "#B8E0A8",
  butter: "#F4D37B",
  lavender: "#DDD6FE",
  rose: "#F09AA0",
  ochre: "#E09A52",
  chalkboard: "#232326",
  cream: "#FFFDF8",
  softSand: "#E8E0D0",
  // Supporting semantic contrast helpers derived from the core palette
  mutedInk: "#52525B",
  lavenderStroke: "#6D28D9",
  lavenderSoft: "#F3EFFE",
  coralSoft: "#FCE8E2",
  mintSoft: "#EAF6E4",
  butterSoft: "#FCF4D6",
  chalkText: "#FAF6EE",
  chalkAccent: "#F4D37B",
} as const;

/**
 * Numeric fontFamily IDs verified from @excalidraw/excalidraw@0.18.1.
 */
export const EXCALIDRAW_FONT_FAMILY = {
  VIRGIL: 1,
  HELVETICA: 2,
  CASCADIA: 3,
  EXCALIFONT: 5,
  NUNITO: 6,
  LILITA_ONE: 7,
  COMIC_SHANNS: 8,
  LIBERATION_SANS: 9,
} as const;

export const EXCALIDRAW_MODES = [
  "LIVE_TUTOR",
  "GUIDED_CHECK",
  "TEACH_BACK",
] as const;

export type ExcalidrawModeKey = (typeof EXCALIDRAW_MODES)[number];

export type ExcalidrawGradeMode = "GUIDED_CHECK" | "TEACH_BACK";

export const VISUAL_PATTERNS = [
  "flow",
  "fan_out",
  "convergence",
  "compare",
  "timeline",
  "tree",
  "cycle",
  "formula_breakdown",
] as const;

export type VisualPattern = (typeof VISUAL_PATTERNS)[number];

export type AlmyStageMood =
  | "idle"
  | "explaining"
  | "formula_gold"
  | "pop_quiz"
  | "listening"
  | "thinking"
  | "cheering"
  | "hint";

export type ExcalidrawPlanStepMood =
  | "explaining"
  | "formula_gold"
  | "question"
  | "pop_quiz";

export type ExcalidrawNodeKind =
  | "hero"
  | "step"
  | "free_label"
  | "formula_dark"
  | "callout"
  | "decision";

export type ExcalidrawNodeColor =
  | "coral"
  | "mint"
  | "butter"
  | "cream"
  | "lavender"
  | "dark"
  | "rose"
  | "ochre";

export type ExcalidrawEdgeStyle = "solid" | "dashed";

export interface BoardBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

// ---------------------------------------------------------------------------
// Semantic Teaching Plan Spec (LLM Output -> Stored in ExcalidrawPlan.planJson)
// ---------------------------------------------------------------------------

export const EXCALIDRAW_DOODLES = [
  "sensor_waves",
  "cloud",
  "database",
  "chip",
  "router",
  "person",
  "lightbulb",
  "gear",
  "shield",
  "signal_wave",
  "graph_curve",
  "home",
  "phone",
  "server",
  "battery",
] as const;

export type ExcalidrawDoodleKind = (typeof EXCALIDRAW_DOODLES)[number];

export type ExcalidrawPencilMarkKind =
  | "circle"
  | "underline"
  | "highlight"
  | "star"
  | "warning";

export type ExcalidrawPencilMarkColor =
  | "coral"
  | "butter"
  | "mint"
  | "lavender"
  | "ink";

export type ExcalidrawHandwrittenNoteKind =
  | "analogy"
  | "example"
  | "plain_english"
  | "exam_trap";

/**
 * Kinds of handwritten lines the tutor writes in the ruled "Tutor's Notes"
 * section of each topic (what a private mentor actually writes on paper).
 */
export const EXCALIDRAW_BOARD_NOTE_KINDS = [
  "point",
  "definition",
  "example",
  "formula",
  "why",
  "warning",
] as const;

export type ExcalidrawBoardNoteKind = (typeof EXCALIDRAW_BOARD_NOTE_KINDS)[number];

export interface ExcalidrawBoardNoteSpec {
  text: string;
  kind: ExcalidrawBoardNoteKind;
}

// ---------------------------------------------------------------------------
// Rich Domain Visual Sketches & Step-by-Step Worked Examples (Not Just Boxes!)
// ---------------------------------------------------------------------------

export const EXCALIDRAW_SKETCH_TYPES = [
  "graph_plot",
  "memory_cells",
  "layered_stack",
  "mini_table",
  "cycle_loop",
  "tree_diagram",
  "signal_timeline",
  "custom_drawing",
] as const;

export type ExcalidrawSketchType = (typeof EXCALIDRAW_SKETCH_TYPES)[number];

export type ExcalidrawGraphCurveKind =
  | "ascending"
  | "descending"
  | "bell"
  | "u_curve"
  | "s_curve"
  | "sine"
  | "step";

export interface ExcalidrawSketchSpec {
  type: ExcalidrawSketchType;
  title: string;
  // graph_plot
  xLabel?: string;
  yLabel?: string;
  curve?: ExcalidrawGraphCurveKind;
  markers?: Array<{ label: string; pos: number }>;
  // memory_cells
  cells?: Array<{ address: string; value: string; highlight?: boolean }>;
  pointer?: { fromIndex: number; toIndex: number; label?: string };
  // layered_stack
  layers?: Array<{ name: string; detail?: string; color?: ExcalidrawNodeColor }>;
  direction?: "up" | "down" | "both";
  // mini_table
  headers?: string[];
  rows?: string[][];
  // cycle_loop
  stages?: Array<{ label: string; arrowLabel?: string }>;
  // tree_diagram
  root?: string;
  branches?: Array<{ label: string; leaf?: string }>;
  // signal_timeline
  leftActor?: string;
  rightActor?: string;
  events?: Array<{ from: "left" | "right"; label: string }>;
  // custom_drawing (0..100 normalized freehand strokes & labels for ANY lecture drawing!)
  strokes?: Array<{
    points: Array<[number, number]>;
    color?: ExcalidrawPencilMarkColor;
    closed?: boolean;
  }>;
  labels?: Array<{
    x: number;
    y: number;
    text: string;
    color?: ExcalidrawPencilMarkColor;
  }>;
}

export interface ExcalidrawWorkedExampleStep {
  stepLabel: string;
  work: string;
  why: string;
}

export interface ExcalidrawWorkedExampleSpec {
  problemTitle: string;
  given: string;
  steps: ExcalidrawWorkedExampleStep[];
  finalAnswer: string;
}

export interface ExcalidrawPencilMarkSpec {
  targetNodeId: string;
  kind: ExcalidrawPencilMarkKind;
  color?: ExcalidrawPencilMarkColor;
}

export interface ExcalidrawHandwrittenNoteSpec {
  targetNodeId: string;
  text: string;
  kind: ExcalidrawHandwrittenNoteKind;
}

export interface ExcalidrawNodeSpec {
  id: string;
  label: string;
  sublabel?: string;
  kind: ExcalidrawNodeKind;
  color: ExcalidrawNodeColor;
  /** Optional side hint for `compare` pattern ("left" | "right"). */
  group?: "left" | "right";
  /** Optional hand-sketched domain icon drawn alongside the node. */
  doodle?: ExcalidrawDoodleKind;
}

export interface ExcalidrawEdgeSpec {
  id: string;
  from: string;
  to: string;
  label?: string;
  style: ExcalidrawEdgeStyle;
}

// ---------------------------------------------------------------------------
// Beat-Locked Mentor Choreography (`v8_mentor_beats` — 1:1 Speech-to-Drawing)
// ---------------------------------------------------------------------------

export const EXCALIDRAW_SCENE_TYPES = [
  "architecture_flow",
  "concept_map",
  "comparison_matrix",
  "equation_anatomy",
  "worked_example",
  "graph_plot",
  "sequence_timeline",
  "layered_stack",
  "memory_trace",
  "tree_hierarchy",
  "cycle_feedback",
] as const;

export type ExcalidrawSceneType = (typeof EXCALIDRAW_SCENE_TYPES)[number];

export const EXCALIDRAW_BEAT_DRAW_KINDS = [
  "component_card",
  "connect_arrow",
  "formula_block",
  "formula_callout",
  "table_setup",
  "table_row",
  "timeline_setup",
  "timeline_step",
  "stack_layer",
  "graph_setup",
  "graph_curve",
  "graph_marker",
  "memory_strip",
  "memory_pointer",
  "cycle_stage",
  "tree_root",
  "tree_branch",
  "worked_given",
  "worked_step",
  "worked_answer",
  "mentor_callout",
  "emphasis_mark",
  "point_at",
] as const;

export type ExcalidrawBeatDrawKind =
  (typeof EXCALIDRAW_BEAT_DRAW_KINDS)[number];

export type ExcalidrawMentorCalloutBadge =
  | "INTUITION"
  | "EXAMPLE"
  | "WHY"
  | "EXAM TRAP"
  | "KEY RULE"
  | "VERDICT";

export interface ExcalidrawBeatDrawSpec {
  kind: ExcalidrawBeatDrawKind;
  /** Optional ID so later arrows/callouts/emphasis/point_at beats can reference this exact item. */
  id?: string;
  title?: string;
  label?: string;
  detail?: string;
  text?: string;
  /** 2–4 nested sub-component chips rendered inside component_card or stack_layer! */
  chips?: string[];
  cardStyle?: "hero" | "component" | "decision" | "formula_dark" | "callout" | "data";
  color?: ExcalidrawNodeColor;
  zone?: "left" | "center" | "right" | "top" | "bottom";
  doodle?: ExcalidrawDoodleKind;
  // connect_arrow
  fromId?: string;
  toId?: string;
  payload?: string;
  lineStyle?: ExcalidrawEdgeStyle;
  // formula_block / formula_callout
  formula?: string;
  symbol?: string;
  meaning?: string;
  example?: string;
  // table_setup / table_row
  headers?: string[];
  cells?: string[];
  highlightCol?: number;
  // timeline_setup / timeline_step
  actors?: string[];
  fromIndex?: number;
  toIndex?: number;
  note?: string;
  // stack_layer
  layerNumber?: number;
  flowDir?: "up" | "down" | "both";
  // graph_setup / graph_curve / graph_marker
  xLabel?: string;
  yLabel?: string;
  curve?: ExcalidrawGraphCurveKind;
  pos?: number;
  dashed?: boolean;
  // memory_strip / memory_pointer
  memoryCells?: Array<{
    address: string;
    value: string;
    tag?: string;
    highlight?: boolean;
  }>;
  // cycle_stage
  stageNumber?: number;
  arrowLabel?: string;
  // tree_root / tree_branch
  leaf?: string;
  subItems?: string[];
  // worked_given / worked_step / worked_answer
  given?: string;
  stepNumber?: number;
  stepLabel?: string;
  work?: string;
  why?: string;
  finalAnswer?: string;
  // mentor_callout / emphasis_mark / point_at
  badge?: ExcalidrawMentorCalloutBadge;
  targetId?: string;
  markKind?: ExcalidrawPencilMarkKind;
  markColor?: ExcalidrawPencilMarkColor;
}

export interface ExcalidrawStepBeatSpec {
  beatId: string;
  /** Full 2–4 conversational mentor sentences spoken WHILE `draw` executes (30–70 words). */
  say: string;
  /** Short on-screen caption / subtitle (6–16 words). Never introduces a new fact. */
  caption?: string;
  /** Exact visual component drawn, annotated, or pointed to in lockstep with `say`. */
  draw: ExcalidrawBeatDrawSpec;
  /** Optional simultaneous pencil mark (circle/underline/highlight) on an existing element. */
  alsoMark?: {
    targetId: string;
    markKind: ExcalidrawPencilMarkKind;
    color?: ExcalidrawPencilMarkColor;
  };
  mood?: ExcalidrawPlanStepMood;
}

export interface ExcalidrawStepSpec {
  stepId: string;
  /** Short 2–7 word handwritten heading for this step band. */
  title?: string;
  /** Primary visual scene archetype for beat-locked steps. */
  sceneType?: ExcalidrawSceneType;
  /** Optional explicit slide numbers taught in this specific step. */
  slideNumbers?: number[];
  /**
   * First-class beat-locked teaching choreography (`v8_mentor_beats`):
   * each beat pairs exact speech (`say`) 1-to-1 with the exact visual (`draw`)!
   */
  beats?: ExcalidrawStepBeatSpec[];
  spokenLine: string;
  /**
   * Legacy / supplementary handwritten notes (auto-populated for legacy plans).
   */
  boardNotes?: ExcalidrawBoardNoteSpec[];
  /**
   * Legacy rich visual sketch (preserved for backward compatibility with cached v7 plans).
   */
  sketch?: ExcalidrawSketchSpec;
  /**
   * Legacy worked example (preserved for backward compatibility with cached v7 plans).
   */
  workedExample?: ExcalidrawWorkedExampleSpec;
  almyMood: ExcalidrawPlanStepMood;
  nodes: ExcalidrawNodeSpec[];
  edges: ExcalidrawEdgeSpec[];
  /** Real Excalidraw freedraw pencil/highlighter marks drawn while teaching this step. */
  pencilMarks?: ExcalidrawPencilMarkSpec[];
  /** Unboxed Virgil handwritten TA margin notes & concrete examples anchored to nodes. */
  handwrittenNotes?: ExcalidrawHandwrittenNoteSpec[];
}

export interface QuickPopCheck {
  question: string;
  options: [string, string];
  correctIndex: 0 | 1;
  reactionRight: string;
  reactionWrong: string;
}

export interface WrittenCheck {
  question: string;
  idealPoints: string[];
  hint: string;
}

/** Adaptive Guided Check item: the tutor chooses how many MCQs / written checks each topic needs. */
export type GuidedCheckItem =
  | (QuickPopCheck & { kind: "mcq" })
  | (WrittenCheck & { kind: "written" });

export interface ExcalidrawTopicSpec {
  topicNumber: number;
  title: string;
  slideNumbers: number[];
  visualPattern: VisualPattern;
  keyTakeaway: string;
  guidedCheckPrompt: string;
  teachBackPrompt: string;
  keyCriteria: string[];
  /** Adaptive queue: 2–8 checks mixing MCQ + written as the tutor sees fit. */
  guidedChecks?: GuidedCheckItem[] | null;
  /** Legacy single-question fields kept for old cached plans. */
  quickPopCheck?: QuickPopCheck | null;
  writtenCheck?: WrittenCheck | null;
  steps: ExcalidrawStepSpec[];
}

export interface ExcalidrawTeachingPlan {
  schemaVersion: typeof EXCALIDRAW_SCHEMA_VERSION;
  lectureId: string;
  title: string;
  hasStudyContent: boolean;
  skippedSlideNumbers: number[];
  topics: ExcalidrawTopicSpec[];
}

// ---------------------------------------------------------------------------
// Compiled Excalidraw Elements & Progressive Reveal Bundle
// ---------------------------------------------------------------------------

export type ExcalidrawElementSource =
  | "ai_spine"
  | "ai_frame"
  | "ai_plan"
  | "ai_takeaway"
  | "ai_qa"
  | "ai_feedback"
  | "student_voice"
  | "student";

export interface ExcalidrawCustomData {
  source: ExcalidrawElementSource;
  topicNumber: number;
  stepId?: string;
  beatIndex?: number;
  qaId?: string;
  nodeId?: string;
  role?: ExcalidrawElementRole;
}

export type ExcalidrawElementRole =
  | "doodle"
  | "sketch"
  | "worked_example"
  | "pencil_mark"
  | "handwritten_note"
  | "edge_label"
  | "notes_paper"
  | "notes_heading"
  | "board_note"
  | "chip"
  | "shadow"
  | "feedback";

export interface ExcalidrawBoundElementRef {
  id: string;
  type: "arrow" | "text";
}

export interface ExcalidrawArrowBinding {
  elementId: string;
  focus: number;
  gap: number;
  fixedPoint?: [number, number] | null;
}

export type CompiledExcalidrawElementType =
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "text"
  | "arrow"
  | "line"
  | "freedraw"
  | "frame";

/**
 * Clean JSON-serializable Excalidraw v2 element produced by the deterministic
 * layout compiler and persisted in ExcalidrawSession.elementsJson.
 */
export interface CompiledExcalidrawElement {
  id: string;
  type: CompiledExcalidrawElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: "solid" | "hachure" | "cross-hatch";
  strokeWidth: number;
  strokeStyle: "solid" | "dashed" | "dotted";
  roughness: number;
  opacity: number;
  groupIds: string[];
  frameId: string | null;
  index?: string | null;
  roundness: { type: number; value?: number } | null;
  seed: number;
  version: number;
  versionNonce: number;
  isDeleted: boolean;
  boundElements: ExcalidrawBoundElementRef[] | null;
  updated: number;
  link: string | null;
  locked: boolean;
  customData?: ExcalidrawCustomData;
  // Text element properties
  text?: string;
  originalText?: string;
  fontSize?: number;
  fontFamily?: number;
  textAlign?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
  containerId?: string | null;
  lineHeight?: number;
  autoResize?: boolean;
  // Line & Arrow properties
  points?: Array<[number, number]>;
  lastCommittedPoint?: [number, number] | null;
  startBinding?: ExcalidrawArrowBinding | null;
  endBinding?: ExcalidrawArrowBinding | null;
  startArrowhead?: "arrow" | "bar" | "dot" | "triangle" | null;
  endArrowhead?: "arrow" | "bar" | "dot" | "triangle" | null;
  elbowed?: boolean;
  // Freedraw properties (when student strokes are serialized)
  pressures?: number[];
  simulatePressure?: boolean;
  // Frame property
  name?: string | null;
}

export interface CompiledBeatSlice {
  beatId: string;
  beatIndex: number;
  /** Exact mentor narration for this visual beat. */
  say: string;
  /** Short caption shown in the CC bar while this beat is spoken. */
  caption?: string;
  mood: AlmyStageMood;
  /** Ordered Excalidraw element IDs drawn DURING this exact beat. */
  elementIds: string[];
  /** Bounding box of what this beat draws (or highlights) for gentle camera focus. */
  focusBounds: BoardBounds;
  /** When beat points at or emphasizes an existing component, its bounds for the laser pointer. */
  pointTargetBounds?: BoardBounds;
  /** Short live status label shown beside SPEAKING. */
  penPhaseLabel: string;
}

export interface CompiledStepSlice {
  stepId: string;
  /** Short handwritten heading (e.g. "1.2 · Broker forwards messages"). */
  title?: string;
  sceneType?: ExcalidrawSceneType;
  spokenLine: string;
  almyMood: AlmyStageMood;
  elementIds: string[];
  /** First-class 1-to-1 beat slices linking each spoken beat directly to its exact elements. */
  compiledBeats?: CompiledBeatSlice[];
  focusBounds: BoardBounds;
  /** Diagram-only bounds (nodes, arrows, marks) for the pen-follow camera. */
  diagramBounds?: BoardBounds;
  /** Bounds of this step's block in the ruled Tutor's Notes section. */
  notesBounds?: BoardBounds;
}

export interface CompiledTopicLayout {
  topicNumber: number;
  title: string;
  slideNumbers: number[];
  visualPattern: VisualPattern;
  keyTakeaway: string;
  guidedChecks?: GuidedCheckItem[] | null;
  quickPopCheck?: QuickPopCheck | null;
  writtenCheck?: WrittenCheck | null;
  guidedCheckPrompt: string;
  teachBackPrompt: string;
  keyCriteria: string[];
  frameBounds: BoardBounds;
  spineElementIds: string[];
  frameElementIds: string[];
  takeawayElementIds: string[];
  steps: CompiledStepSlice[];
}

export interface CompiledExcalidrawBundle {
  /** Layout compiler version; stale bundles are recompiled on read. */
  layoutVersion?: string;
  elements: CompiledExcalidrawElement[];
  topics: CompiledTopicLayout[];
  totalBounds: BoardBounds;
}

// ---------------------------------------------------------------------------
// Q&A Margin Cards, Vision Grading & Per-Mode Session Persistence
// ---------------------------------------------------------------------------

export interface ExcalidrawQaEntry {
  qaId: string;
  topicNumber: number;
  question: string;
  spokenAnswer: string;
  ccLine: string;
  elements: CompiledExcalidrawElement[];
  marginBounds: BoardBounds;
  createdAt: string;
}

export interface ExcalidrawGradeResult {
  mode: ExcalidrawGradeMode;
  topicNumber: number;
  topicNumbers?: number[];
  scope?: "single_topic" | "selected_topics" | "whole_lecture";
  score: number;
  passed: boolean;
  examReady: boolean;
  strengths: string[];
  missingLinks: string[];
  gentleHint: string;
  spokenFeedback: string;
  almyMood: "cheering" | "hint";
  gradedAt: string;
}

export interface ExcalidrawTranscriptEntry {
  id: string;
  role: "student" | "tutor";
  text: string;
  timestamp: string;
}

export interface SerializedExcalidrawAppState {
  viewBackgroundColor?: string;
  scrollX?: number;
  scrollY?: number;
  zoom?: { value: number };
  gridSize?: number | null;
  theme?: "light" | "dark";
  [key: string]: unknown;
}

export interface SerializedExcalidrawSession {
  mode: ExcalidrawModeKey;
  elements: CompiledExcalidrawElement[];
  appState: SerializedExcalidrawAppState;
  qaBoxes: ExcalidrawQaEntry[];
  transcript: ExcalidrawTranscriptEntry[];
  lastTopicIndex: number;
  lastStepIndex: number;
  examReadinessScore: number | null;
  lastGrade: ExcalidrawGradeResult | null;
  updatedAt: string | null;
}

export interface ExcalidrawSessionsMap {
  LIVE_TUTOR: SerializedExcalidrawSession;
  GUIDED_CHECK: SerializedExcalidrawSession;
  TEACH_BACK: SerializedExcalidrawSession;
}

export interface ExcalidrawPlanMeta {
  cached: boolean;
  schemaVersion: string;
  promptVersion: string;
  /** True when the saved plan was built with older tutor rules — Rebuild for new quality. */
  stale?: boolean;
  modelUsed: string;
  providerUsed: string;
  sourceSlideCount: number;
  skippedSlideNumbers: number[];
  topicCount: number;
  latencyMs?: number;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// REST API Request & Response DTOs (/api/v1/lectures/[id]/excalidraw/*)
// ---------------------------------------------------------------------------

/** GET /api/v1/lectures/[id]/excalidraw (plan not yet generated) */
export interface GetExcalidrawNotGeneratedResponse {
  status: "not_generated";
  cached: false;
  plan: null;
  compiled: null;
  sessions: ExcalidrawSessionsMap;
  meta: null;
}

/** GET /api/v1/lectures/[id]/excalidraw (cached plan ready) */
export interface GetExcalidrawReadyResponse {
  status: "ready";
  cached: true;
  plan: ExcalidrawTeachingPlan;
  compiled: CompiledExcalidrawBundle;
  sessions: ExcalidrawSessionsMap;
  meta: ExcalidrawPlanMeta;
}

export type GetExcalidrawResponse =
  | GetExcalidrawReadyResponse
  | GetExcalidrawNotGeneratedResponse;

/** POST /api/v1/lectures/[id]/excalidraw/plan */
export interface GenerateExcalidrawPlanRequest {
  forceRegenerate?: boolean;
}

export interface GenerateExcalidrawPlanResponse {
  status: "ready";
  cached: boolean;
  plan: ExcalidrawTeachingPlan;
  compiled: CompiledExcalidrawBundle;
  sessions: ExcalidrawSessionsMap;
  meta: ExcalidrawPlanMeta;
}

/** POST /api/v1/lectures/[id]/excalidraw/qa */
export interface ExcalidrawQaRequest {
  topicNumber: number;
  question: string;
  currentStepId?: string;
  existingQaCount?: number;
  /** Bottom Y coordinate of lowest existing Col 3 Q&A card so allocator stacks cleanly. */
  existingQaBottomY?: number;
  /** Optional node ID in Col 2 to connect with a dashed lavender arrow. */
  anchorNodeId?: string;
}

export interface ExcalidrawQaResponse {
  qaEntry: ExcalidrawQaEntry;
  spokenAnswer: string;
  ccLine: string;
  elements: CompiledExcalidrawElement[];
  marginBounds: BoardBounds;
  meta: {
    modelUsed: string;
    providerUsed: string;
    latencyMs: number;
  };
}

/** POST /api/v1/lectures/[id]/excalidraw/grade */
export interface ExcalidrawGradeElementSummary {
  type: string;
  text?: string;
}

export interface ExcalidrawGradeRequest {
  mode: ExcalidrawGradeMode;
  topicNumber: number;
  /** Optional list of topics to grade (e.g. Teach It Back multi-part or whole lecture). */
  topicNumbers?: number[];
  /** Evaluation scope for Teach It Back or Guided Check. */
  scope?: "single_topic" | "selected_topics" | "whole_lecture";
  /** Specific written question asked in Guided Check pop-up. */
  checkQuestion?: string;
  /** Base64 PNG string (raw base64 or data:image/png;base64,... prefix tolerated & stripped server-side). */
  boardPngBase64?: string;
  transcript: string;
  elementSummary?: ExcalidrawGradeElementSummary[];
}

export interface ExcalidrawGradeResponse {
  grade: ExcalidrawGradeResult;
  session: SerializedExcalidrawSession;
  meta: {
    modelUsed: string;
    providerUsed: string;
    latencyMs: number;
  };
}

/** PUT /api/v1/lectures/[id]/excalidraw/session */
export interface SaveExcalidrawSessionRequest {
  mode: ExcalidrawModeKey;
  elements?: CompiledExcalidrawElement[];
  appState?: SerializedExcalidrawAppState;
  qaBoxes?: ExcalidrawQaEntry[];
  transcript?: ExcalidrawTranscriptEntry[];
  lastTopicIndex?: number;
  lastStepIndex?: number;
}

export interface SaveExcalidrawSessionResponse {
  saved: true;
  session: SerializedExcalidrawSession;
  updatedAt: string;
}

export interface ExcalidrawApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

// ---------------------------------------------------------------------------
// Pure Shared Helpers
// ---------------------------------------------------------------------------

export function mapPlanStepMoodToStageMood(
  mood: ExcalidrawPlanStepMood
): AlmyStageMood {
  if (mood === "question") return "pop_quiz";
  return mood;
}

export function isAiExcalidrawElement(
  element: Pick<CompiledExcalidrawElement, "customData">
): boolean {
  const source = element.customData?.source;
  return (
    source === "ai_spine" ||
    source === "ai_frame" ||
    source === "ai_plan" ||
    source === "ai_takeaway" ||
    source === "ai_qa" ||
    source === "ai_feedback"
  );
}

export function isStudentExcalidrawElement(
  element: Pick<CompiledExcalidrawElement, "customData">
): boolean {
  return !isAiExcalidrawElement(element);
}

export function createEmptyExcalidrawSession(
  mode: ExcalidrawModeKey
): SerializedExcalidrawSession {
  return {
    mode,
    elements: [],
    appState: {
      viewBackgroundColor: EXCALIDRAW_PALETTE.warmPaper,
      gridSize: 20,
      theme: "light",
    },
    qaBoxes: [],
    transcript: [],
    lastTopicIndex: 0,
    lastStepIndex: 0,
    examReadinessScore: null,
    lastGrade: null,
    updatedAt: null,
  };
}

export function createEmptyExcalidrawSessionsMap(): ExcalidrawSessionsMap {
  return {
    LIVE_TUTOR: createEmptyExcalidrawSession("LIVE_TUTOR"),
    GUIDED_CHECK: createEmptyExcalidrawSession("GUIDED_CHECK"),
    TEACH_BACK: createEmptyExcalidrawSession("TEACH_BACK"),
  };
}

interface ExcalidrawSessionRecordLike {
  mode: ExcalidrawModeKey;
  elementsJson: unknown;
  appStateJson: unknown;
  qaBoxesJson: unknown;
  transcriptJson: unknown;
  lastTopicIndex: number;
  lastStepIndex: number;
  examReadinessScore: number | null;
  lastGradeJson: unknown;
  updatedAt: Date;
}

export function serializeExcalidrawSession(
  mode: ExcalidrawModeKey,
  record: ExcalidrawSessionRecordLike | null | undefined
): SerializedExcalidrawSession {
  if (!record) {
    return createEmptyExcalidrawSession(mode);
  }

  const elements = Array.isArray(record.elementsJson)
    ? (record.elementsJson as CompiledExcalidrawElement[])
    : [];

  const appState =
    record.appStateJson !== null &&
    typeof record.appStateJson === "object" &&
    !Array.isArray(record.appStateJson)
      ? (record.appStateJson as SerializedExcalidrawAppState)
      : createEmptyExcalidrawSession(mode).appState;

  const qaBoxes = Array.isArray(record.qaBoxesJson)
    ? (record.qaBoxesJson as ExcalidrawQaEntry[])
    : [];

  const transcript = Array.isArray(record.transcriptJson)
    ? (record.transcriptJson as ExcalidrawTranscriptEntry[])
    : [];

  const lastGrade =
    record.lastGradeJson !== null &&
    typeof record.lastGradeJson === "object" &&
    !Array.isArray(record.lastGradeJson)
      ? (record.lastGradeJson as ExcalidrawGradeResult)
      : null;

  return {
    mode,
    elements,
    appState,
    qaBoxes,
    transcript,
    lastTopicIndex:
      typeof record.lastTopicIndex === "number" && record.lastTopicIndex >= 0
        ? Math.floor(record.lastTopicIndex)
        : 0,
    lastStepIndex:
      typeof record.lastStepIndex === "number" && record.lastStepIndex >= 0
        ? Math.floor(record.lastStepIndex)
        : 0,
    examReadinessScore:
      typeof record.examReadinessScore === "number" &&
      Number.isFinite(record.examReadinessScore)
        ? Math.max(0, Math.min(100, Math.round(record.examReadinessScore)))
        : null,
    lastGrade,
    updatedAt: record.updatedAt.toISOString(),
  };
}
