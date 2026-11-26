# FR-4 (`04-excalidraw-tutor`) — Backend, Multimodal AI Harness & API Contract

This document defines the database models, multimodal `AIHarness` extension, task routing, deterministic Layout Compiler, guards, and REST API endpoints for FR-4.

---

## 1. Prisma Schema Additions (`prisma/schema.prisma`)

Two strictly `lectureId`-scoped models (plus HMR delegate check update in `src/lib/db.ts`):

- **`ExcalidrawPlan`** (1 cached teaching plan per lecture — `$0` on repeat opens):
  - `id`, `lectureId` (`@unique`, cascade delete), `schemaVersion` (`"1.0"`), `promptVersion`, `sourceSlideCount`, `skippedSlideNumbers` (`Int[]`), `planJson` (`Json` — semantic plan + pre-compiled default elements), `modelUsed`, `providerUsed`, `createdAt`, `updatedAt`.
- **`ExcalidrawSession`** (isolated auto-saved board per lecture, user & mode):
  - `id`, `lectureId`, `userId`, `mode` (`enum ExcalidrawMode { LIVE_TUTOR, GUIDED_CHECK, TEACH_BACK }`), `elementsJson` (`Json`), `appStateJson` (`Json`), `qaBoxesJson` (`Json`), `transcriptJson` (`Json`), `lastTopicIndex` (`Int`), `lastStepIndex` (`Int`), `examReadinessScore` (`Int?`), `lastGradeJson` (`Json?`), `updatedAt`.
  - Constraint: `@@unique([lectureId, userId, mode])` — ensures Mode 2.3 ("fresh board") never wipes Mode 2.1 notes.

---

## 2. Multimodal Upgrade to Central `AIHarness` (`src/lib/ai/`)

Currently `ProviderCallRequest` (`src/lib/ai/types.ts`) only accepts text prompts. Mode 2.2 & 2.3 Vision grading (`excalidraw_grade`) needs the student's exported Excalidraw PNG alongside their spoken/typed transcript.

- **Extend `ProviderCallRequest` & `HarnessRunOptions`:**
  ```ts
  export interface AiInlineImage {
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    dataBase64: string; // validated max <= 4 MB raw
  }
  // Added as optional `images?: AiInlineImage[]`
  ```
- **Provider Adapter Updates:**
  - `gemini-free.ts` & `opencode-go.ts` (Google v1beta SSE): append `{ inlineData: { mimeType, data: dataBase64 } }` parts to `contents[0].parts`.
  - `opencode-go.ts` (OpenAI SSE): send `content: [{ type: "text", text }, { type: "image_url", image_url: { url: "data:image/png;base64,..." } }]`.
- **Single AI Boundary Preserved:** 100% of plan, Q&A, and Vision grading calls go through `AIHarness.run()` with automatic retries, candidate rotation, Zod validation, and `AiTelemetry` logging.

---

## 3. Model Routing & Failover (`src/lib/ai/routes.ts`)

Add 3 task names to `AiTaskName` (`excalidraw_plan`, `excalidraw_qa`, `excalidraw_grade`):

| Task | `DEV_FREE_MODELS=true` (Testing / Dev) | `DEV_FREE_MODELS=false` (Prod / Demo) | Max Tokens / Timeout |
| :--- | :--- | :--- | :--- |
| **`excalidraw_plan`** | `gemini:gemini-3.5-flash-lite` ($0) → `gemini:gemma-4-31b-it` → `gemini:gemini-3.5-flash` → `go:gemini-4-argon` | `go:gemini-4-argon` → `gemini:gemini-3.5-flash-lite` → `gemini:gemma-4-31b-it` → `gemini:gemini-3.5-flash` | `8192` / `150s` SSE |
| **`excalidraw_qa`** | `gemini:gemini-3.5-flash-lite` ($0, ~1.2s) → `gemini:gemma-4-26b-a4b-it` → `gemini:gemini-3.5-flash` → `go:deepseek-v4.1-flash` | `go:deepseek-v4.1-flash` (<1.5s) → `gemini:gemini-3.5-flash-lite` → `gemini:gemma-4-26b-a4b-it` → `go:gemini-4-argon` | `1200` / `30s` SSE |
| **`excalidraw_grade`** *(Vision)* | `gemini:gemini-3.5-flash-lite` ($0, ~2.4s multimodal) → `gemini:gemma-4-31b-it` → `gemini:gemini-3.5-flash` → `go:gemini-4-argon` | `go:gemini-4-argon` (best sketch Vision) → `gemini:gemini-3.5-flash-lite` → `gemini:gemma-4-31b-it` → `go:deepseek-v4.1-flash` | `2048` / `60s` SSE |

*Token-saving rules:* Compact single-line JSON directive (same proven win from FR-3), logistics/title slides pre-filtered out via `prepareStudySlides()`, and decks `> 22` study slides chunked & stitched cleanly.

---

## 4. Semantic Plan Schema & Super-Organized 3-Column Layout Compiler

Instead of asking the LLM for raw pixel coordinates, the LLM outputs a compact **Semantic Whiteboard Plan**:

- **`ExcalidrawTeachingPlanSchema` (Zod):**
  - `title`, `topics[]` (`1..8` numbered study topics, zero logistics):
    - `topicNumber` (`1..N`), `title`, `slideNumbers[]`, `visualPattern` (`"flow" | "fan_out" | "convergence" | "compare" | "timeline" | "tree" | "cycle" | "formula_breakdown"`), `keyTakeaway` (1 punchy exam sentence for the bottom strip of the topic frame), `guidedCheckPrompt`, `teachBackPrompt`, `keyCriteria[]` (3–5 concrete rubric checks for Mode 2.2/2.3 grading).
    - `quickPopCheck?` (optional `$0` instant mini brain-check popped by 3almny at the end of a topic: `{ question, options: [string, string], correctIndex: 0 | 1, reactionRight, reactionWrong }`).
    - `steps[]` (`3..6` progressive drawing beats per topic):
      - `stepId`, `spokenLine` (1–2 crisp tutor sentences for TTS + `CC`), `almyMood` (`"explaining" | "formula_gold" | "question"`), `nodes[]` (`id`, `label`, `sublabel?`, `kind`: `"hero" | "step" | "free_label" | "formula_dark" | "callout" | "decision"`, `color`: `"coral" | "mint" | "butter" | "cream" | "lavender" | "dark"`), `edges[]` (`id`, `from`, `to`, `label?`, `style`: `"solid" | "dashed"`).

- **Deterministic 3-Column Layout Compiler (`src/lib/excalidraw/layout.ts`):**
  1. **Column 1 — Left Chapter Index Spine (`x: 0..140`):** Draws each topic's bold coral chapter pill (`01`, `02`, `03`...) + slide tag (`Slides 3–6`) linked vertically by a clean spine rail so zooming out reads like a clean study roadmap.
  2. **Column 2 — Main Teaching Lane (`x: 180..1360`, fixed `1180px`):** Wraps each topic in a softly tinted Topic Section Container (`01 · Topic Title` header + `72px` inner padding + `220px` vertical spacing between topics + dedicated **Key Takeaway Strip** at bottom). Applies the geometric template for `visualPattern` with **minimum `96px` horizontal / `72px` vertical node clearance**, safe font-width text wrapping, `<30%` boxed text (free-floating `Virgil` annotations), repulsion pass for **0 overlap**, and exact `startBinding`/`endBinding` on every arrow.
  3. **Column 3 — Dedicated Right Margin Q&A Lane (`x: 1480..1920`, `allocateQaMarginSlot`):** Places every Pause & Ask lavender `Q&A · Topic 0N` card + optional 1–3 mini-nodes strictly at `x = 1480` (`+120px` gutter right of Column 2), stacked top-to-bottom (`y = maxExistingQaBottom + 40`) with a subtle dashed lavender arrow back to the referenced node—**guaranteed never to touch Column 2**.

- **Deterministic Guards (`src/lib/excalidraw/guards.ts`):**
  1. Reject logistics/admin topics.
  2. Clamp all `slideNumbers` to valid lecture pages.
  3. Enforce `3–6` main nodes per topic frame (anti-clutter cap) and validate all `edge.from` / `edge.to` IDs.
  4. Enforce non-empty `spokenLine`, `keyTakeaway`, and `keyCriteria` per topic.
  5. Sanitize LaTeX tokens (`S_{t+1}` → `Sₜ₊₁`, `\gamma` → `γ`, `->` → `→`) for clean handwritten Excalidraw text.

---

## 5. REST API Contract (`/api/v1/lectures/[id]/excalidraw/*`)

All endpoints require authenticated `HttpOnly` JWT session + lecture ownership check (`401` / `404`), returning standard `{ data }` or `{ error: { code, message } }`:

| Method & Route | Purpose | Request Body | Response (`200`) |
| :--- | :--- | :--- | :--- |
| `GET .../excalidraw` | Load cached plan + saved sessions for all 3 modes (zero AI cost). | — | `{ cached, plan, sessions: { LIVE_TUTOR, GUIDED_CHECK, TEACH_BACK } }` |
| `POST .../excalidraw/plan` | Generate (or return cached) `ExcalidrawPlan` + compiled elements. Supports `{ forceRegenerate?: boolean }`. | `{ forceRegenerate?: boolean }` | `{ cached, plan, compiledTopics, meta: { model, latencyMs } }` |
| `POST .../excalidraw/qa` | **Pause & Ask** during Mode 2.1. Returns concise spoken answer + optional 1–3 mini-nodes compiled into the right-margin `Q&A · Topic 0N` slot. | `{ topicNumber, question, currentStepId?, existingQaCount }` | `{ spokenAnswer, ccLine, qaBoxElements[], marginBounds }` |
| `POST .../excalidraw/grade` | **Vision Grader** for Mode 2.2 (`GUIDED_CHECK`) & Mode 2.3 (`TEACH_BACK`). Grades exported board PNG + spoken/typed transcript against topic `keyCriteria`. | `{ mode, topicNumber, boardPngBase64?, transcript, elementSummary[] }` | `{ score, passed, examReady, strengths[], missingLinks[], gentleHint, spokenFeedback, almyMood }` |
| `PUT .../excalidraw/session` | Debounced auto-save of Excalidraw `elements`, `appState`, `qaBoxes`, playback cursor, and transcript per `mode`. | `{ mode, elementsJson, appStateJson?, qaBoxesJson?, transcriptJson?, lastTopicIndex?, lastStepIndex? }` | `{ saved: true, updatedAt }` |

*Fallback guard on `POST .../grade`:* If the board has `0` student elements AND empty transcript, return a friendly `400` (`"Draw a quick sketch or tell 3almny your idea first!"`) without spending any AI tokens.
