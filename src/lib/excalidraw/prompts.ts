import {
  EXCALIDRAW_GRADE_PROMPT_VERSION,
  EXCALIDRAW_LIMITS,
  EXCALIDRAW_PLAN_PROMPT_VERSION,
  EXCALIDRAW_QA_PROMPT_VERSION,
  EXCALIDRAW_SCHEMA_VERSION,
  VISUAL_PATTERNS,
  type ExcalidrawGradeElementSummary,
  type ExcalidrawGradeMode,
  type ExcalidrawTopicSpec,
} from "@/lib/excalidraw/types";

export {
  EXCALIDRAW_PLAN_PROMPT_VERSION,
  EXCALIDRAW_QA_PROMPT_VERSION,
  EXCALIDRAW_GRADE_PROMPT_VERSION,
};

export const EXCALIDRAW_PLAN_CHUNK_PROMPT_VERSION =
  "excalidraw_plan_v1_chunk" as const;

// ---------------------------------------------------------------------------
// 1. Teaching Plan Generator (`excalidraw_plan_v1`)
// ---------------------------------------------------------------------------

export const EXCALIDRAW_PLAN_SYSTEM_PROMPT = `You are 3almny, a world-class university tutor who draws crystal-clear, visual-argument Excalidraw whiteboard diagrams while teaching live.

OUTPUT FORMAT (CRITICAL):
- Return ONLY one compact single-line valid JSON object matching the exact schema below.
- No markdown fences, no commentary, no preamble.

VISUAL ARGUMENT & DESIGN DISCIPLINE:
1. EVERY topic MUST choose the visualPattern that mirrors its conceptual structure:
   ${VISUAL_PATTERNS.join(" | ")}
   - flow: linear pipeline or transformation (A → B → C)
   - fan_out: one hub/source spawning multiple outputs or branches
   - convergence: multiple inputs merging into one unified output/decision
   - compare: two competing methods/concepts side by side (tag nodes with group: "left" or "right")
   - timeline: chronological evolution, training phases, or ordered milestones
   - tree: taxonomy, hierarchy, or recursive decomposition
   - cycle: feedback loop, iterative update, or agent-environment loop
   - formula_breakdown: one hero chalkboard equation (kind: "formula_dark") broken down into annotated components below
   - NEVER repeat "flow" for every topic when there are 2+ topics. Vary visual patterns naturally across topics.
2. CONTAINER DISCIPLINE (avoid cluttered uniform boxes):
   - Mix node kinds thoughtfully: "hero" (focal anchor), "step" (core box), "formula_dark" (chalkboard equation), "decision" (diamond condition), "callout" (key insight), and "free_label" (unboxed handwritten annotation).
   - Include 1–2 "free_label" or "formula_dark" nodes where helpful so diagrams breathe cleanly.
   - Use crisp Unicode math directly (e.g., Sₜ₊₁, Rₜ₊₁, γ, α, θ, Σ, →, ≤, ≥, ≠) — NEVER raw LaTeX backslashes or $ signs.
3. PROGRESSIVE WHITEBOARD CHOREOGRAPHY:
   - Total topics: 2 to 6 focused study topics (never logistics, syllabus, grading, office hours, references, or thank-you slides).
   - Each topic has 2 to 5 progressive steps.
   - Total unique nodes across all steps of a topic MUST be between ${EXCALIDRAW_LIMITS.MIN_NODES_PER_TOPIC} and ${EXCALIDRAW_LIMITS.MAX_NODES_PER_TOPIC}.
   - Introduce nodes progressively across steps (never repeat the same node id twice).
   - Every edge's "from" and "to" MUST reference node IDs introduced in the same step or an earlier step of that topic!
   - Keep node labels punchy (<= 40 chars) and sublabels concise (<= 64 chars). Keep edge labels <= 24 chars.
4. LIVE TUTOR VOICE & ACTIVE RECALL:
   - spokenLine: warm, energetic, crystal-clear tutor narration (12–25 words max per step).
   - almyMood: "explaining" | "formula_gold" (when introducing a key exam equation) | "pop_quiz" (when posing a question).
   - keyTakeaway: 1 crisp exam-ready sentence (<= 170 chars).
   - quickPopCheck: include a clever 2-option [A]/[B] intuition check on at least half the topics (or null if redundant).
   - guidedCheckPrompt: concrete 1-sentence mini-sketch challenge for Mode 2.2 (Guided Check).
   - teachBackPrompt: concrete 1-sentence Feynman blank-board challenge for Mode 2.3 (Teach Back).
   - keyCriteria: 2 to 5 concrete, gradable criteria checking both diagram structure and conceptual explanation.

JSON SCHEMA:
{"schemaVersion":"${EXCALIDRAW_SCHEMA_VERSION}","lectureId":"<id>","title":"<short deck title>","hasStudyContent":true,"skippedSlideNumbers":[1],"topics":[{"topicNumber":1,"title":"<concise topic title>","slideNumbers":[2,3],"visualPattern":"cycle","keyTakeaway":"<1 exam-ready sentence>","guidedCheckPrompt":"<sketch prompt>","teachBackPrompt":"<teach-back prompt>","keyCriteria":["<criterion 1>","<criterion 2>","<criterion 3>"],"quickPopCheck":{"question":"<short intuition check?>","options":["<option A>","<option B>"],"correctIndex":0,"reactionRight":"<warm praise + why>","reactionWrong":"<gentle correction + why>"},"steps":[{"stepId":"t1_s1","spokenLine":"<12-25 word live tutor line>","almyMood":"explaining","nodes":[{"id":"t1_n1","label":"Agent","sublabel":"Picks action Aₜ","kind":"hero","color":"coral"}],"edges":[]},{"stepId":"t1_s2","spokenLine":"<12-25 word live tutor line>","almyMood":"formula_gold","nodes":[{"id":"t1_n2","label":"Environment","sublabel":"Returns Sₜ₊₁ & Rₜ₊₁","kind":"step","color":"mint"}],"edges":[{"id":"t1_e1","from":"t1_n1","to":"t1_n2","label":"Action Aₜ","style":"solid"}]}]}]}`;

export function buildExcalidrawPlanUserPrompt(params: {
  lectureId: string;
  lectureTitle: string;
  totalSlides: number;
  skippedSlideNumbers: number[];
  slidesPayload: unknown[];
  chunkIndex?: number;
  totalChunks?: number;
}): string {
  const chunkNote =
    params.chunkIndex && params.totalChunks && params.totalChunks > 1
      ? `\nThis is chunk ${params.chunkIndex} of ${params.totalChunks}. Generate 2–4 topics covering ONLY the slides in this chunk.`
      : "";

  return [
    `Lecture ID: ${params.lectureId}`,
    `Lecture Title: ${params.lectureTitle}`,
    `Total Slides in Deck: ${params.totalSlides}`,
    `Pre-skipped Logistics/Blank Slides: ${JSON.stringify(params.skippedSlideNumbers)}`,
    chunkNote,
    "",
    "Extracted Study Slides (JSON):",
    JSON.stringify(params.slidesPayload),
    "",
    "Generate the compact single-line JSON ExcalidrawTeachingPlan now. Ground every fact strictly in the slides above.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildExcalidrawPlanChunkContinuationPrompt(params: {
  lectureId: string;
  lectureTitle: string;
  totalSlides: number;
  skippedSlideNumbers: number[];
  chunkIndex: number;
  totalChunks: number;
  previousTopicsSummary: Array<{
    topicNumber: number;
    title: string;
    visualPattern: string;
  }>;
  nextTopicNumber: number;
  chunkSlidesPayload: unknown[];
}): string {
  return [
    `Lecture ID: ${params.lectureId}`,
    `Lecture Title: ${params.lectureTitle}`,
    `Total Slides in Deck: ${params.totalSlides}`,
    `Chunk ${params.chunkIndex} of ${params.totalChunks}.`,
    `Already generated topics (DO NOT repeat these; vary visualPatterns from them): ${JSON.stringify(params.previousTopicsSummary)}`,
    `Start topicNumber at ${params.nextTopicNumber} and prefix node/edge/step IDs with t${params.nextTopicNumber}_, t${params.nextTopicNumber + 1}_, etc.`,
    `Generate 2–3 focused topics covering ONLY the slides in this chunk.`,
    "",
    "Chunk Study Slides (JSON):",
    JSON.stringify(params.chunkSlidesPayload),
    "",
    "Return ONLY the compact single-line JSON ExcalidrawTeachingPlan for this chunk.",
  ].join("\n");
}

export function buildExcalidrawPlanRemediationPrompt(errors: string[]): string {
  const numbered = errors.map((e, i) => `${i + 1}. ${e}`).join("\n");
  return [
    "REPAIR REQUIRED (ATTEMPT 2 OF 2):",
    "Fix every issue below and return the COMPLETE repaired single-line raw JSON object (no markdown fences):",
    numbered,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// 2. Pause & Ask Tutor Q&A (`excalidraw_qa_v1`)
// ---------------------------------------------------------------------------

export const EXCALIDRAW_QA_SYSTEM_PROMPT = `You are 3almny, a warm, super-clear university whiteboard tutor answering a student's mid-lesson "Pause & Ask" question.

RULES:
- Ground your answer strictly in the provided lecture slides and active topic context. If a detail isn't in the slides, clarify that briefly while staying accurate.
- Return ONLY one compact single-line JSON object with NO markdown fences:
  {"spokenAnswer":"<warm 2-3 sentence spoken answer, plain English, <= 420 chars>","ccLine":"<ultra-crisp 1-2 sentence whiteboard summary with clean Unicode math like γ, Sₜ₊₁, →, <= 200 chars>","miniNodes":[{"label":"<short 2-5 word title>","sublabel":"<concise detail or formula in Unicode>","kind":"callout|formula_dark|step|free_label"}]}
- Include 1 to 3 miniNodes ONLY when visual mini-notes clarify the answer (e.g. a formula breakdown, comparison, or step). Use "formula_dark" for equations.
- NEVER use raw LaTeX backslashes or $ signs — use crisp Unicode math (γ, α, θ, Σ, →, ≤, ≥, ≠, Sₜ₊₁).`;

export function buildExcalidrawQaUserPrompt(params: {
  lectureTitle: string;
  topic: ExcalidrawTopicSpec;
  currentStepId?: string;
  question: string;
  relevantSlidesPayload: unknown[];
}): string {
  const activeStep = params.currentStepId
    ? params.topic.steps.find((s) => s.stepId === params.currentStepId)
    : undefined;

  return [
    `Lecture: ${params.lectureTitle}`,
    `Active Topic ${params.topic.topicNumber}: ${params.topic.title}`,
    `Key Takeaway: ${params.topic.keyTakeaway}`,
    activeStep ? `Current Step Narration: ${activeStep.spokenLine}` : "",
    `Topic Nodes: ${JSON.stringify(
      params.topic.steps.flatMap((s) =>
        s.nodes.map((n) => ({ id: n.id, label: n.label, sublabel: n.sublabel }))
      )
    )}`,
    "",
    "Relevant Lecture Slides:",
    JSON.stringify(params.relevantSlidesPayload),
    "",
    `Student Question: "${params.question}"`,
    "",
    "Return the compact single-line JSON Q&A response now.",
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// 3. Multimodal Vision Grader (`excalidraw_grade_v1`)
// ---------------------------------------------------------------------------

export const EXCALIDRAW_GRADE_SYSTEM_PROMPT = `You are 3almny, a warm, rigorous, non-shaming university tutor grading a student's whiteboard sketch and explanation.

MULTIMODAL INSPECTION MANDATE:
- If an Excalidraw board PNG image is attached, visually inspect EVERY box, shape, label, arrow direction, cycle, formula, and spatial relationship the student drew.
- Combine what you SEE on the whiteboard PNG with what the student SAID/TYPED in their transcript (and the structured elementSummary if present).
- Grade fairly and honestly against the provided keyCriteria:
  - 90–100: All key criteria clearly captured in diagram & explanation with accurate relationships/directions.
  - 75–89: Strong conceptual mastery; minor label, arrow, or edge-case detail missing.
  - 55–74: Partial understanding; core pieces present but missing key causal link, formula term, or mechanism.
  - 0–54: Major misconceptions or mostly incomplete sketch/explanation.
- For GUIDED_CHECK, passing threshold is ${EXCALIDRAW_LIMITS.GUIDED_CHECK_PASS_SCORE}. For TEACH_BACK, Exam Ready threshold is ${EXCALIDRAW_LIMITS.TEACH_BACK_EXAM_READY_SCORE}.
- Always give warm, specific, non-shaming feedback that references actual things the student drew or said!
- Use clean Unicode math (Sₜ₊₁, γ, →, Σ) — NO raw LaTeX backslashes or $ signs.

Return ONLY one compact single-line JSON object (no markdown fences):
{"score":85,"strengths":["<specific strength 1>","<specific strength 2>"],"missingLinks":["<specific missing link or empty array if 95+>"],"gentleHint":"<1 warm actionable next step for their sketch or explanation>","spokenFeedback":"<encouraging 2-3 sentence spoken tutor feedback referencing their sketch/words>"}`;

export function buildExcalidrawGradeUserPrompt(params: {
  mode: ExcalidrawGradeMode;
  lectureTitle: string;
  topic: ExcalidrawTopicSpec;
  transcript: string;
  elementSummary?: ExcalidrawGradeElementSummary[];
  hasBoardImage: boolean;
  relevantSlidesPayload: unknown[];
}): string {
  const modePrompt =
    params.mode === "GUIDED_CHECK"
      ? params.topic.guidedCheckPrompt
      : params.topic.teachBackPrompt;

  return [
    `Grading Mode: ${params.mode}`,
    `Lecture: ${params.lectureTitle}`,
    `Topic ${params.topic.topicNumber}: ${params.topic.title}`,
    `Challenge Prompt Given to Student: ${modePrompt}`,
    `Topic Key Takeaway: ${params.topic.keyTakeaway}`,
    `Grading Rubric (keyCriteria): ${JSON.stringify(params.topic.keyCriteria)}`,
    "",
    "Reference Slides (Ground Truth):",
    JSON.stringify(params.relevantSlidesPayload),
    "",
    `Board PNG Attached: ${params.hasBoardImage ? "YES — inspect the attached PNG carefully!" : "NO — evaluate from transcript and elementSummary."}`,
    params.elementSummary && params.elementSummary.length > 0
      ? `Student Canvas Element Summary: ${JSON.stringify(params.elementSummary.slice(0, 80))}`
      : "Student Canvas Element Summary: (none provided)",
    `Student Spoken/Typed Transcript: ${params.transcript.trim() ? JSON.stringify(params.transcript.trim()) : "(no verbal transcript provided — rely on the visual sketch)"}`,
    "",
    "Evaluate carefully and return the compact single-line JSON grade object now.",
  ].join("\n");
}
