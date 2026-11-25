# FR-3 (`03-visual-lesson`) — Backend, Database & Central AI Harness

This document covers every backend module, database schema addition, AI provider adapter, deterministic guard, and REST API route built for FR-3.

---

## 1. Database Models (`prisma/schema.prisma`)

Two new tables were added and linked cleanly to `Lecture` and `User` with `onDelete: Cascade`:

1. **`VisualLesson`** (1-to-1 per `Lecture`, immutable cached blueprint):
   - Stores `schemaVersion` (`"1.2"`), `promptVersion` (`"visual_lesson_v2"`), `modelUsed`, `providerUsed`, `hasStudyContent`, `isFlatSingleModule`, denormalized summary counts (`folderCount`, `moduleCount`, `totalSteps`, `totalFlashcards`), and the validated `blueprintJson` (`Json`).
   - Guarantees **$0 repeat loads**: once generated, every subsequent `GET` or non-forced `POST` serves directly from PostgreSQL in <50ms.
2. **`VisualLessonProgress`** (1-to-1 per `(lectureId, userId)`):
   - Stores mutable per-student progress: `lastModuleId`, `lastStepIndex`, `completedStepKeys` (`string[]` of `${moduleId}::${stepIndex}`), `unlockedCheckpoints` (`string[]`), `checkpointAttempts` (`Record<stepKey, number>`), and `flashcardStates` (`Record<cardId, "got_it" | "review_again">`).
3. **`AiTelemetry`** (reused existing table):
   - Records every AI call AND every `$0` cache hit (`cacheHit: true`) with `task`, `promptVersion`, `model`, `provider`, `retries`, `latencyMs`, `success`, and `errorCode`.

---

## 2. Central AI Harness (`src/lib/ai/`)

All FR-3 LLM calls pass through a **Single AI Boundary** — no route handler or service calls an LLM HTTP endpoint directly:

| File | Responsibility |
| :--- | :--- |
| [`src/lib/ai/types.ts`](../../../src/lib/ai/types.ts) | Shared types (`AiTaskName`, `ModelSpec`, `ProviderCallRequest`, `ProviderCallResult`, `HarnessRunOptions`, `HarnessResult`). |
| [`src/lib/ai/routes.ts`](../../../src/lib/ai/routes.ts) | Central routing table (`TASK_ROUTES`) and `resolveTaskRoute(task)` honoring `DEV_FREE_MODELS`. |
| [`src/lib/ai/providers/opencode-go.ts`](../../../src/lib/ai/providers/opencode-go.ts) | Canonical OpenCode Go **SSE streaming** adapters for Google v1beta (`go:gemini-4-argon` via `:streamGenerateContent?alt=sse`, `thinkingLevel: "LOW"`) and OpenAI Chat Completions (`go:deepseek-v4.1-flash` via `stream: true`), stripping `<think>` blocks and falling back transparently if plain JSON is returned. |
| [`src/lib/ai/providers/gemini-free.ts`](../../../src/lib/ai/providers/gemini-free.ts) | Google AI Studio free-tier adapter (`gemini-2.5-flash`, `gemini-2.5-flash-lite`) via IPv4 HTTPS with `responseMimeType: "application/json"`. |
| [`src/lib/ai/telemetry.ts`](../../../src/lib/ai/telemetry.ts) | Non-blocking `recordAiTelemetryNonBlocking()` helper (never blocks or crashes user requests if telemetry insert fails). |
| [`src/lib/ai/harness.ts`](../../../src/lib/ai/harness.ts) | `AIHarness.run<T>()`: automatic provider failover, JSON extraction, strict Zod schema parsing, domain invariant checks, **1× self-healing remediation retry** (rotating out a candidate that fails schema validation), and telemetry logging. |
| [`src/lib/http/ipv4-https.ts`](../../../src/lib/http/ipv4-https.ts) | Forced-IPv4 HTTPS client (`family: 4`) supporting both per-chunk socket idle timeout (`timeoutMs`) and hard wall-clock stream cap (`totalTimeoutMs`). |

### Routing & Failover Strategy (`resolveTaskRoute`)

- **`DEV_FREE_MODELS=true`:**
  - `visual_lesson`: `gemini:gemini-2.5-flash` ($0) → `go:gemini-4-argon` (SSE) → `go:deepseek-v4.1-flash` (SSE) → `gemini:gemini-2.5-flash-lite`.
  - `checkpoint_grade`: `gemini:gemini-2.5-flash-lite` ($0) → `gemini:gemini-2.5-flash` → `go:deepseek-v4.1-flash` → `go:gemini-4-argon`.
- **`DEV_FREE_MODELS=false` (Production):**
  - `visual_lesson`: `go:gemini-4-argon` → `gemini:gemini-2.5-flash` → `go:deepseek-v4.1-flash` → `gemini:gemini-2.5-flash-lite`.
  - `checkpoint_grade`: `go:deepseek-v4.1-flash` → `gemini:gemini-2.5-flash-lite` → `go:gemini-4-argon`.

---

## 3. Schema, Prompts & 9 Deterministic Guards (`src/lib/visual-lesson/`)

### Locked Shared Contract & Zod Validation
- [`src/lib/visual-lesson/types.ts`](../../../src/lib/visual-lesson/types.ts): Locked TypeScript contract shared between backend and frontend (`VisualLessonBlueprint` v1.2, 6 engine types, 3 checkpoint kinds, `makeVisualStepKey`, `VISUAL_LESSON_LIMITS`).
- [`src/lib/visual-lesson/schema.ts`](../../../src/lib/visual-lesson/schema.ts): Strict Zod schemas with compile-time type-alignment assertions against `types.ts`, legacy tolerances (`pathId` → `arrowId`, `schemaVersion: "1.1"` → `"1.2"`), and `nullToUndefined` coercion for optional fields.

### Prompt Suite (`src/lib/visual-lesson/prompts.ts`)
- `VISUAL_LESSON_SYSTEM_PROMPT` (`visual_lesson_v2`): Includes `<lecture_meta>` / `<lecture_slides>` untrusted-data security rules, 6-step `_outline` progressive planning, per-engine coordinate guides, anti-slop style rules, compact minified JSON output instructions, and Gold Morphing examples.
- `buildVisualLessonChunkContinuationPrompt` (`visual_lesson_chunk_v2`): Feeds prior folder titles, used module IDs, and `nextFolderNumber` to subsequent chunks so chapters continue seamlessly without collisions.
- `buildRemediationPrompt`: Feeds exact Zod or invariant violations back to the model for self-healing Attempt 2.
- `CHECKPOINT_GRADER_SYSTEM_PROMPT` (`checkpoint_grade_v2`): Neutral 0–100 rubric grader for `short_answer` checkpoints (passing threshold `>= 70`, concrete hint without spoiling the answer).

### Pre-Generation Filtering & 9 Deterministic Guards (`src/lib/visual-lesson/guards.ts`)
Before any LLM call, `prepareStudySlides()` enforces per-PDF isolation (`slide.lectureId === lectureId`), strips logistics and blank slides, and merges incremental slide reveals.

After generation, `checkVisualLessonInvariants()` (Phase A — feeds Attempt 2 remediation) and `sanitizeVisualLessonBlueprint()` (Phase B — guaranteed safe render) enforce all **9 guards**:

1. **`validateSvgGraphLinks`**: Strips dangling `arrow.from`/`to`, `packet.arrowId`, `callout.targetNodeId`, `mathSpec.tokens[].linkedNodeId`, and invalid `click_node.targetNodeId`.
2. **`enforceNoNodeCollisions`**: Detects overlapping `(gridX, gridY, gridZ)` coordinates within a step and deterministically nudges colliding nodes into free slots (preserving left/right halves in `isometric_compare`).
3. **`enforceCanvasClutterCap`**: Enforces max 6 nodes per step (preserving `active` and checkpoint target nodes), truncates labels >28 chars, and clamps coordinates to `gridX 0..4, gridY 0..3, gridZ 0..4`.
4. **`rejectLogisticsModules`**: Removes any logistics/agenda/references folder or module that slipped past the LLM and updates `skippedLogisticsCount`.
5. **`clampSlideNumbers`**: Clamps every `slideNumber` and `slideNumbers[]` entry into `1..totalSlides`.
6. **`sanitizeMathSpecDelimiters`**: Strips stray `$` / `$$` / `\(` / `\[` wrappers from raw KaTeX `equationLatex` and `symbolLatex`.
7. **`enforceStepOrCardIntegrity`**: Validates 2..6 steps on 2.5D modules, required `mathSpec` on `math_intuition`, valid checkpoint option bounds, and 2..8 cards on `flashcard_deck`.
8. **`singleModuleFlashcardFallback`**: If a single 2.5D module remains irreparably broken, downgrades **only that module** to a grounded `flashcard_deck` without discarding sibling 2.5D modules.
9. **`autoFlattenSingleModule`**: Sets `isFlatSingleModule = true` whenever the final blueprint has exactly 1 folder with 1 module.

---

## 4. Orchestration Service & REST API Routes

[`src/lib/visual-lesson/service.ts`](../../../src/lib/visual-lesson/service.ts) coordinates:
- **Zero-Study Short-Circuit ($0):** If 0 study slides remain after filtering, persists `hasStudyContent: false, folders: []` with 0 LLM calls.
- **Per-Lecture Concurrency Guard:** Module-scoped `inFlightGenerations` Map ensures concurrent `POST` clicks for the same lecture share one upstream generation promise and clean up safely via `try / finally`.
- **Chapter Chunking & Stitching:** Decks with `> 16` merged study slides split into balanced chapter chunks (2 chunks for 17–35 slides; ~25-slide chunks via `chunkStudySlides` for >35 slides) and merge cleanly through `stitchChunkBlueprints()`.
- **Draw-to-Unlock Safety Valve:** `submitCheckpointForUser()` tracks `checkpointAttempts[stepKey]`, blocks `revealSolution: true` with `400 REVEAL_NOT_UNLOCKED` until `attempts >= 3`, and unlocks the step cleanly upon pass or 3rd-attempt reveal.

### Endpoints

| Route | Method | Behavior |
| :--- | :--- | :--- |
| [`/api/v1/lectures/[id]/visual-lesson`](../../../src/app/api/v1/lectures/[id]/visual-lesson/route.ts) | `GET` | Auth + ownership check. Returns `{ status: "not_generated" }` or cached `{ status: "ready", blueprint, progress, meta }` ($0, logs `AiTelemetry` `cacheHit: true`). |
| [`/api/v1/lectures/[id]/visual-lesson`](../../../src/app/api/v1/lectures/[id]/visual-lesson/route.ts) | `POST` | Auth + ownership + `processingStatus === "ready"` check. Serves cached lesson unless `{ force: true }`. Exports `maxDuration = 300`. |
| [`/api/v1/lectures/[id]/visual-lesson/checkpoint`](../../../src/app/api/v1/lectures/[id]/visual-lesson/checkpoint/route.ts) | `POST` | Evaluates `click_node` / `multiple_choice` deterministically ($0) or `short_answer` via `AIHarness` (`checkpoint_grade`), updates attempts/unlocks, and enforces the 3-attempt `revealSolution` valve. |
| [`/api/v1/lectures/[id]/visual-lesson/progress`](../../../src/app/api/v1/lectures/[id]/visual-lesson/progress/route.ts) | `PATCH` | Strict `PATCH`-only (`405` on `POST`). Upserts `lastModuleId`, `lastStepIndex`, deduplicated `completedStepKeys`, and `flashcardStates`. |
