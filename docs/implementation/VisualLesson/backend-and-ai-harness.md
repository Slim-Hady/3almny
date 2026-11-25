# FR-3 Backend, Database & Central AI Harness Specification

This document specifies the exact Prisma schema, Central AI Harness (`src/lib/ai/`), Zod blueprint contract, boundary invariants, self-healing loop, and `/api/v1/` endpoints for **03-visual-lesson**.

---

## 1. Prisma Schema Additions (`prisma/schema.prisma`)

### Why Two Separate Tables (`VisualLesson` vs `VisualLessonProgress`)?
- **`VisualLesson`** stores the immutable, validated AI-generated `blueprintJson` keyed by `(lectureId, promptVersion)`. Re-opening a lecture returns the cached lesson in `< 50ms` for **`$0`**.
- **`VisualLessonProgress`** stores mutable student study state (unlocked checkpoints, failed attempt counts, completed steps, and flashcard mastery `got_it` / `review_again`). Separating them means updating a checkbox or flashcard flip never rewrites a large JSON blueprint blob and cleanly supports regenerating a lesson without corrupting schema structure.

```prisma
model VisualLesson {
  id                  String   @id @default(cuid())
  lectureId           String   @unique
  lecture             Lecture  @relation(fields: [lectureId], references: [id], onDelete: Cascade)
  schemaVersion       String   @default("1.2")
  promptVersion       String   @default("visual_lesson_v2")
  modelUsed           String
  providerUsed        String
  hasStudyContent     Boolean  @default(true)
  isFlatSingleModule  Boolean  @default(false)
  folderCount         Int      @default(0)
  moduleCount         Int      @default(0)
  totalSteps          Int      @default(0)
  totalFlashcards     Int      @default(0)
  blueprintJson       Json
  createdAt           DateTime @default(now())
  updatedAt           DateTime @updatedAt

  @@index([lectureId])
}

model VisualLessonProgress {
  id                   String   @id @default(cuid())
  lectureId            String
  lecture              Lecture  @relation(fields: [lectureId], references: [id], onDelete: Cascade)
  userId               String
  user                 User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  lastModuleId         String?
  lastStepIndex        Int      @default(0)
  completedStepKeys    Json     @default("[]") // ["mod_1_1:0", "mod_1_1:1"]
  unlockedCheckpoints  Json     @default("[]") // ["mod_1_1:1"]
  checkpointAttempts   Json     @default("{}") // { "mod_1_1:1": 2 }
  flashcardStates      Json     @default("{}") // { "fc_1": "got_it" | "review_again" }
  updatedAt            DateTime @updatedAt

  @@unique([lectureId, userId])
  @@index([userId, lectureId])
}
```

Both models cascade-delete when a `Lecture` or `User` is deleted (`onDelete: Cascade`), preserving strict per-PDF isolation.

---

## 2. Central AI Harness (`src/lib/ai/`)

Enforcing `AGENTS.md` Invariant #1 (**Single AI Boundary**), FR-3 introduces the reusable central AI Harness that FR-4, FR-5, FR-6, and FR-7 will also share.

### File Layout
```text
src/lib/ai/
├── types.ts                  # AiTaskName, ModelSpec, InvariantCheck, HarnessResult<T>
├── routes.ts                 # TASK_ROUTES table + DEV_FREE_MODELS env switch
├── telemetry.ts              # Non-blocking prisma.aiTelemetry.create() writer
├── providers/
│   ├── opencode-go.ts        # Canonical /inference/go/{google/v1beta | openai/v1} adapter
│   └── gemini-free.ts        # Google AI Studio v1beta adapter (IPv4-safe, retryDelay-aware)
└── harness.ts                # AIHarness.run<T>() — routing, failover, Zod, invariants, 1x self-heal
```

### Verified Provider Protocols & Headers

| Provider Spec | Endpoint | Auth & Required Headers | Notes |
| :--- | :--- | :--- | :--- |
| `go:gemini-4-argon` | `https://opencode.ai/inference/go/google/v1beta/models/gemini-4-argon:generateContent` | `Authorization: Bearer <OPENCODE_API_KEY>`, `x-opencode-session: pdf_<lectureId>`, `User-Agent: 3almny/1.0` | Uses native Gemini `contents` + `generationConfig.responseMimeType: "application/json"`. Never routed to `/openai/v1`. |
| `go:deepseek-v4.1-flash` | `https://opencode.ai/inference/go/openai/v1/chat/completions` | `Authorization: Bearer <OPENCODE_API_KEY>`, `x-opencode-session: pdf_<lectureId>`, `User-Agent: 3almny/1.0` | Uses OpenAI Chat Completions + `response_format: { type: "json_object" }`. Strips empty-whitespace responses & `<think>` tags if emitted. |
| `gemini:gemini-2.5-flash` / `gemini:gemini-2.5-flash-lite` | `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent?key=<GEMINI_API_KEY>` | `Content-Type: application/json` | Reuses our proven `ipv4HttpsRequest()` helper + `thinkingBudget: 0` + `retryDelay` parser from `ocr-slide.ts`. |

### Task Routing & `DEV_FREE_MODELS` Behavior

```ts
export const TASK_ROUTES = {
  visual_lesson: {
    prod: { primary: "go:gemini-4-argon", fallback: "gemini:gemini-2.5-flash" },
    dev:  { primary: "gemini:gemini-2.5-flash", fallback: "gemini:gemini-2.5-flash-lite" },
  },
  checkpoint_grade: {
    prod: { primary: "go:deepseek-v4.1-flash", fallback: "gemini:gemini-2.5-flash-lite" },
    dev:  { primary: "gemini:gemini-2.5-flash-lite", fallback: "gemini:gemini-2.5-flash" },
  },
} as const;
```

- When `process.env.DEV_FREE_MODELS === "true"`, the harness picks the `dev` route (free Gemini API, `$0` OpenCode Go spend).
- When `DEV_FREE_MODELS === "false"`, the harness picks the `prod` route (`gemini-4-argon` for spatial 2.5D choreography, `deepseek-v4.1-flash` for instant grading) with automatic failover to Gemini Free if OpenCode returns `429`, `5xx`, or times out.
- Every call logs `{ lectureId, task, promptVersion, model, provider, cacheHit, retries, latencyMs, success, errorCode }` into `AiTelemetry`.

---

## 3. Strict Blueprint Schema (`VisualLessonBlueprintSchema` v1.2)

Designing the schema tightly is what makes the 2.5D engine rock-solid. Every node uses **logical grid/slot coordinates** (NOT pixel coordinates) so our deterministic `iso-math.ts` renderer lays out every scene cleanly with zero clipping.

### Top-Level Structure
```ts
VisualLessonBlueprint = {
  _outline: string[],              // Progressive outlining (Andrew Ng principle); stripped or kept for debug
  pdfId: string,
  schemaVersion: "1.2",
  title: string,                   // Clean lecture title (max 80 chars)
  isFlatSingleModule: boolean,     // true if 1 topic / 1 study slide -> flat sidebar
  hasStudyContent: boolean,        // false if 100% logistics/blank PDF
  skippedLogisticsCount: number,
  folders: VisualFolder[],         // 1..8 collapsible topic folders
}
```

### Folder & Module Structure
```ts
VisualFolder = {
  folderId: string,                // e.g. "topic_01"
  folderTitle: string,             // e.g. "01 · Markov Decision Processes"
  modules: VisualModule[],         // 1..6 modules per folder
}

VisualModule = {
  moduleId: string,                // e.g. "mod_1_1"
  title: string,                   // Short sub-topic title (max 60 chars)
  summary: string,                 // 1-sentence plain-English goal
  slideNumbers: number[],          // Clamped to 1..totalSlides
  visualType:
    | "isometric_flow"
    | "isometric_memory"
    | "isometric_stack"
    | "isometric_compare"
    | "math_intuition"
    | "flashcard_deck",
  steps: VisualStep[],             // 3..6 steps for 2.5D engines (empty for flashcard_deck)
  flashcards: FlashcardItem[],     // 3..8 cards for flashcard_deck (empty for 2.5D engines)
}
```

### Step & Scene State Structure (Shared Morphing Model)
```ts
VisualStep = {
  stepIndex: number,               // 0-based sequential index
  badge: "PROBLEM" | "READ" | "STEP" | "KEY IDEA" | "COST" | "COMPARE" | "FORMULA",
  heading: string,                 // Max 60 chars
  explanation: string,             // Max 2 crisp plain-English sentences (KaTeX $...$ allowed)
  callout?: {
    type: "KEY IDEA" | "COST" | "TIP" | "TRAP",
    text: string,
  } | null,
  codeLines: string[],             // 0..6 short pseudocode / state-trace / equation lines
  activeCodeLine: number | null,   // 0-based index highlighted in sync with step
  metrics?: Array<{                // Optional live pill counters on stage (e.g. "Reward: +1", "Hops: 2")
    label: string,
    value: string,
    tone?: "coral" | "mint" | "butter" | "lavender" | "dark",
  }>,
  sceneState: {
    // Nodes persist across steps by stable `id` so Framer Motion morphs them smoothly!
    nodes: Array<{
      id: string,                  // Stable ID across steps (e.g. "agent", "env", "slot_102")
      label: string,               // Max 28 chars (1-4 words)
      sublabel?: string,           // Optional tiny mono value/address (e.g. "addr 102", "S_t")
      value?: string,              // Value shown on top face (e.g. "42", "R_{t+1}")
      gridX: number,               // Logical slot 0..4 (clamped)
      gridY: number,               // Logical slot 0..3 (clamped)
      gridZ?: number,              // Layer elevation 0..4 (used by isometric_stack / lifts)
      group?: "left" | "right",    // Used by isometric_compare platforms
      style: "coral_hatch" | "cream" | "mint" | "butter" | "lavender" | "ochre" | "rose" | "dark",
      emphasis?: "active" | "normal" | "dimmed",
    }>,
    arrows: Array<{
      id: string,                  // Stable edge ID (e.g. "agent_to_env")
      from: string,                // MUST exist in nodes[].id
      to: string,                  // MUST exist in nodes[].id
      label?: string,              // Short edge label (e.g. "Action A_t", "SYN")
      animateDraw?: boolean,       // Draws smoothly via pathLength 0 -> 1
      curved?: boolean,            // Elevated isometric arc (great for pointers & feedback loops!)
      style?: "coral" | "ink" | "mint" | "lavender",
    }>,
    packets: Array<{
      id: string,
      arrowId: string,             // MUST reference an arrow in arrows[].id
      label?: string,              // Tiny pill riding the packet (e.g. "A_t", "SYN-ACK")
      color?: "coral" | "butter" | "mint" | "lavender",
    }>,
    callouts: Array<{
      targetNodeId: string,        // MUST exist in nodes[].id
      text: string,                // Max 36 chars floating pill above node
      tone?: "dark" | "butter" | "coral" | "mint",
    }>,
    // Optional extras ONLY used by `math_intuition`
    mathSpec?: {
      equationLatex: string,       // KaTeX equation (e.g. "G_t = R_{t+1} + \\gamma G_{t+1}")
      tokens: Array<{
        symbolLatex: string,       // Clickable symbol (e.g. "\\gamma")
        name: string,              // Plain name (e.g. "Discount factor")
        meaning: string,           // 1-sentence intuition
        color: "coral" | "butter" | "mint" | "lavender" | "ochre",
        linkedNodeId?: string,     // Clicking token highlights this node on the 2.5D plot!
      }>,
      plotType?: "curve_descent" | "bar_weights" | "state_grid" | "tree_branches",
      plotValues?: number[],       // Deterministic numeric points for the 2.5D math plot
      activePlotIndex?: number,    // Highlighted point/bar/node on the plot
    } | null,
  },
  checkpoint?: {
    checkpointId: string,
    kind: "click_node" | "multiple_choice" | "short_answer",
    prompt: string,                // Quick question (e.g. "Which block receives the reward signal next?")
    targetNodeId?: string,         // For `click_node`: expected node ID on the 2.5D SVG stage
    options?: string[],            // For `multiple_choice`: 3-4 short options
    correctOptionIndex?: number,   // For `multiple_choice`: 0-based index
    expectedAnswer?: string,       // For `short_answer`: reference concept for neutral grader
    hint: string,                  // Shown on failed attempt (without spoiling full answer)
    explanationOnReveal: string,   // Shown on pass OR after 3 failed attempts ("Show Solution")
    slideNumber: number,
  } | null,
}
```

### Flashcard Item Structure (for `flashcard_deck`)
```ts
FlashcardItem = {
  cardId: string,
  frontQuestion: string,           // Active-recall prompt (KaTeX allowed)
  backAnswer: string,              // Clear 1-3 sentence simple-English answer (KaTeX allowed)
  examTip?: string,                // Optional quick memory hook / trap warning
  slideNumber: number,
}
```

---

## 4. Boundary Invariants, Self-Healing & Edge-Case Guards

Implemented in `src/lib/visual-lesson/guards.ts` and executed automatically by `AIHarness.run()`:

1. **Input Pre-Filter (Just-in-Time Context):**
   - Reject mixed `lectureId` payloads.
   - Strip all slides where `slideCategory === "logistics"` OR `isBlank === true` BEFORE building the prompt.
   - If `0` study slides remain, short-circuit immediately (0 LLM calls, `$0`) and save a cached blueprint with `hasStudyContent: false, folders: []` so the UI shows a friendly 3almny empty-study state.
   - Collapse adjacent `isIncrementalReveal === true` slides into a merged study slide block (`slides: [12, 13, 14]`) so the LLM never wastes 3 repetitive steps on bullet builds.
2. **Long-Lecture Chunking (`> 35` study slides):**
   - Split study slides into sequential chapter chunks of `~25` slides (respecting heading boundaries where possible).
   - Generate each chunk sequentially via `AIHarness` (with shared `x-opencode-session`) and stitch their `folders[]` in exact lecture order with re-indexed `folderTitle` (`01 · ...`, `02 · ...`). Prevents JSON truncation on 60–100 slide university decks.
3. **Output Boundary Invariants (Actionable Remediation Messages):**
   - `validateSvgGraphLinks`: Every `arrow.from`, `arrow.to`, `callout.targetNodeId`, `checkpoint.targetNodeId`, and `packet.arrowId` must reference an existing ID in that step. On self-heal retry, returns exact remediation (e.g., *"Step 2 arrow 'a1' points to missing node 'cache'. Valid IDs: ['client','api','db']. Fix arrow.to or add 'cache'."*). After retry, safely strips any remaining orphan links so SVG **never crashes**.
   - `enforceCanvasClutterCap`: Hard cap at **6 nodes per step**, **28 chars per node label**, and coordinates clamped to `gridX: 0..4, gridY: 0..3, gridZ: 0..4`.
   - `rejectLogisticsModules`: Regex strips any leaked module matching `/^(course overview|grading|syllabus|office hours|attendance|thank you|references|bibliography|agenda)$/i`.
   - `clampSlideNumbers`: Clamps every `slideNumber` into `1..lecture.totalSlides`.
   - `enforceStepOrCardIntegrity`: Every 2.5D module must have `>= 2` steps; every `flashcard_deck` must have `>= 2` cards; every `click_node` checkpoint must point to an existing node in that step; every `multiple_choice` must have `>= 2` options and a valid `correctOptionIndex`.
   - **Single-Module Fault Isolation:** If 1 module out of 8 stays malformed even after 1 self-heal retry, downgrade **only that 1 module** into a valid `flashcard_deck` synthesized from its grounded slides, while the other 7 animated 2.5D modules render cleanly!
   - **Auto-Flatten Rule:** If `folders.length === 1 && folders[0].modules.length === 1`, automatically enforce `isFlatSingleModule: true`.

---

## 5. Versioned API Contract (`/api/v1/lectures/[id]/visual-lesson/*`)

All routes wrap handlers in `withErrorHandler` and enforce `requireAuth()` + strict `lecture.userId === user.id` ownership checks (returning `404` if missing or owned by another user).

| Endpoint | Method | Purpose | Request / Response |
| :--- | :--- | :--- | :--- |
| `/api/v1/lectures/:id/visual-lesson` | `GET` | Fetch cached blueprint + current user's progress | Returns `200 { status: "ready", blueprint, progress, meta: { cached, modelUsed, updatedAt } }` OR `200 { status: "not_generated" }`. |
| `/api/v1/lectures/:id/visual-lesson` | `POST` | Generate Visual Lesson (or regenerate if `{ force: true }`) | Validates `lecture.processingStatus === "ready"` (else `409 Conflict`). Checks DB cache first unless `force: true`. Runs `AIHarness` + guards → saves `VisualLesson` → returns `200 { status: "ready", blueprint, progress, meta }`. |
| `/api/v1/lectures/:id/visual-lesson/checkpoint` | `POST` | Validate a Draw-to-Unlock checkpoint answer | Body (Zod): `{ moduleId, stepIndex, kind, selectedNodeId?, selectedOptionIndex?, answerText?, revealSolution?: boolean }`. Deterministic instant check for `click_node` & `multiple_choice`; neutral rubric AI grader (`checkpoint_grade_v2`, pass `>= 70`) for `short_answer`. Increments `checkpointAttempts`; allows `revealSolution: true` once `attempts >= 3`. Updates `VisualLessonProgress` and returns `{ passed, score, feedback, hint, attempts, canRevealSolution, unlocked, explanation? }`. |
| `/api/v1/lectures/:id/visual-lesson/progress` | `PATCH` | Persist study progress (last viewed module/step, completed steps, flashcard states) | Body (Zod): `{ lastModuleId?, lastStepIndex?, completedStepKey?, flashcardUpdate?: { cardId, state: "got_it" \| "review_again" } }`. Upserts `VisualLessonProgress` and returns `200 { progress }`. |

### Concurrency Guard (Prevent Duplicate Generation Spend)
Use an in-memory per-lecture in-flight promise map (`inFlightGenerations.get(lectureId)`) inside `service.ts` so if a user double-clicks "Generate Visual Lesson" or reloads mid-generation, the second request awaits the same active generation instead of firing a duplicate LLM call!
