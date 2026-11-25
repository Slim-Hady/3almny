# FR-3 API & Shared Contract (`03-visual-lesson`)

This is the **single-source-of-truth Stage 2 contract** for FR-3 (`03-visual-lesson`). Both Stage 3 parallel subagents (**Backend Engineer** and **Frontend Engineer**) MUST build strictly against this contract and import shared types/constants from the locked file [`src/lib/visual-lesson/types.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/visual-lesson/types.ts).

All 8 refinements from [`prompts-spec.md`](file:///home/mohamedhady/coding/AI_eduaction/docs/implementation/VisualLesson/prompts-spec.md) Section 6 are incorporated here.

---

## 1. Exact Prisma Schema Additions (`prisma/schema.prisma`)

Backend Engineer adds the two models below and appends the inverse relation fields to `User` and `Lecture`. **Do not rename any model or field.**

### Relation Additions on Existing Models

```prisma
model User {
  // ...existing fields...
  lectures             Lecture[]
  visualLessonProgress VisualLessonProgress[]
}

model Lecture {
  // ...existing fields...
  slides               Slide[]
  aiTelemetry          AiTelemetry[]
  visualLesson         VisualLesson?
  visualLessonProgress VisualLessonProgress[]
}
```

### New Models

```prisma
model VisualLesson {
  id                 String   @id @default(cuid())
  lectureId          String   @unique
  lecture            Lecture  @relation(fields: [lectureId], references: [id], onDelete: Cascade)
  schemaVersion      String   @default("1.2")
  promptVersion      String   @default("visual_lesson_v2")
  modelUsed          String
  providerUsed       String
  hasStudyContent    Boolean  @default(true)
  isFlatSingleModule Boolean  @default(false)
  folderCount        Int      @default(0)
  moduleCount        Int      @default(0)
  totalSteps         Int      @default(0)
  totalFlashcards    Int      @default(0)
  blueprintJson      Json
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  @@index([lectureId])
}

model VisualLessonProgress {
  id                  String   @id @default(cuid())
  lectureId           String
  lecture             Lecture  @relation(fields: [lectureId], references: [id], onDelete: Cascade)
  userId              String
  user                User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  lastModuleId        String?
  lastStepIndex       Int      @default(0)
  completedStepKeys   Json     @default("[]")
  unlockedCheckpoints Json     @default("[]")
  checkpointAttempts  Json     @default("{}")
  flashcardStates     Json     @default("{}")
  updatedAt           DateTime @updatedAt

  @@unique([lectureId, userId])
  @@index([userId, lectureId])
}
```

**Schema Guarantees:**
- `VisualLesson.lectureId` is `@unique` (1 active cached blueprint per lecture; regenerating via `POST { force: true }` upserts on `lectureId`).
- `VisualLessonProgress` is keyed by `@@unique([lectureId, userId])` and cascade-deletes on both `Lecture` and `User` deletion.
- After editing `prisma/schema.prisma`, Backend Engineer runs `npx prisma db push` and `npx prisma generate`.

---

## 2. Canonical Shared Types, Constants & Zod Shapes

### 2.1 Locked Shared Types (`src/lib/visual-lesson/types.ts`)

[`src/lib/visual-lesson/types.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/visual-lesson/types.ts) is **already created and locked by Stage 2**. Neither Stage 3 subagent may edit it.

#### Canonical Constants (exported from `src/lib/visual-lesson/types.ts` and re-exported from `src/lib/visual-lesson/prompts.ts`)

```ts
export const VISUAL_LESSON_SCHEMA_VERSION = "1.2" as const;
export const VISUAL_LESSON_PROMPT_VERSION = "visual_lesson_v2" as const;
export const CHECKPOINT_GRADER_PROMPT_VERSION = "checkpoint_grade_v2" as const;
export const MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL = 3 as const;
```

Also exported in `VISUAL_LESSON_LIMITS`:
- `MAX_FOLDERS = 8`, `MAX_MODULES_PER_FOLDER = 6`
- `MIN_STEPS_PER_25D_MODULE = 2`, `MAX_STEPS_PER_25D_MODULE = 6`
- `MIN_FLASHCARDS_PER_DECK = 2`, `MAX_FLASHCARDS_PER_DECK = 8`
- `MAX_NODES_PER_STEP = 6`, `MAX_NODE_LABEL_LENGTH = 28`
- `MAX_CALLOUT_TEXT_LENGTH = 36`, `MAX_COMPARE_LABEL_LENGTH = 36`, `MAX_PLOT_LABEL_LENGTH = 16`
- `MAX_TITLE_LENGTH = 80`, `MAX_MODULE_TITLE_LENGTH = 60`, `MAX_HEADING_LENGTH = 60`, `MAX_CODE_LINES = 6`
- `GRID_X_MIN = 0`, `GRID_X_MAX = 4`, `GRID_Y_MIN = 0`, `GRID_Y_MAX = 3`, `GRID_Z_MIN = 0`, `GRID_Z_MAX = 4`
- `SHORT_ANSWER_PASS_SCORE = 70`
- `CHUNK_STUDY_SLIDE_THRESHOLD = 35`, `CHUNK_TARGET_SLIDES = 25`

#### Core TypeScript Interfaces (summary of locked exports)

| Type | Key Fields & Contract Notes |
| :--- | :--- |
| `VisualLessonBlueprint` | `_outline?: string[]`, `pdfId: string`, `schemaVersion: "1.2"`, `title: string`, `isFlatSingleModule: boolean`, `hasStudyContent: boolean`, `skippedLogisticsCount: number`, `folders: VisualFolder[]` |
| `VisualFolder` | `folderId: string`, `folderTitle: string`, `modules: VisualModule[]` |
| `VisualModule` | `moduleId: string`, `title: string`, `summary: string`, `slideNumbers: number[]`, `visualType: VisualEngineType`, `steps: VisualStep[]`, `flashcards: FlashcardItem[]` |
| `VisualStep` | `stepIndex: number`, `badge: VisualStepBadge`, `heading: string`, `explanation: string`, `callout?: VisualStepCallout \| null`, `codeLines: string[]`, `activeCodeLine: number \| null`, `metrics?: VisualMetric[]`, `sceneState: VisualSceneState`, `checkpoint?: VisualCheckpoint \| null` |
| `VisualSceneState` | `compareLabels?: CompareLabels \| null`, `nodes: VisualNode[]`, `arrows: VisualArrow[]`, `packets: VisualPacket[]`, `callouts: VisualCallout[]`, `mathSpec?: MathSpec \| null` |
| `CompareLabels` | `left: string`, `right: string` (Frontend falls back to `"Option A"` / `"Option B"` when `null`/`undefined`) |
| `VisualNode` | `id: string`, `label: string`, `sublabel?: string`, `value?: string`, `gridX: number`, `gridY: number`, `gridZ?: number`, `group?: "left" \| "right"`, `style: VisualNodeStyle`, `emphasis?: "active" \| "normal" \| "dimmed"` |
| `VisualArrow` | `id: string`, `from: string`, `to: string`, `label?: string`, `animateDraw?: boolean`, `curved?: boolean`, `style?: "coral" \| "ink" \| "mint" \| "lavender"` |
| `VisualPacket` | `id: string`, `arrowId: string`, `label?: string`, `color?: "coral" \| "butter" \| "mint" \| "lavender"` (**standardized on `arrowId`**) |
| `VisualCallout` | `targetNodeId: string`, `text: string`, `tone?: "dark" \| "butter" \| "coral" \| "mint"` |
| `MathSpec` | `equationLatex: string` (**raw KaTeX, NO `$`/`$$`**), `tokens: MathSpecToken[]` (`symbolLatex` raw KaTeX without `$`, `name`, `meaning`, `color`, `linkedNodeId?`), `plotType?: MathPlotType`, `plotValues?: number[]`, `plotLabels?: string[]`, `activePlotIndex?: number` |
| `VisualCheckpoint` | `checkpointId: string`, `kind: "click_node" \| "multiple_choice" \| "short_answer"`, `prompt: string`, `targetNodeId?: string`, `options?: string[]`, `correctOptionIndex?: number`, `expectedAnswer?: string`, `hint: string`, `explanationOnReveal: string`, `slideNumber: number` |
| `FlashcardItem` | `cardId: string`, `frontQuestion: string`, `backAnswer: string`, `examTip?: string`, `slideNumber: number` |
| `VisualLessonProgressState` | `lastModuleId: string \| null`, `lastStepIndex: number`, `completedStepKeys: string[]`, `unlockedCheckpoints: string[]`, `checkpointAttempts: Record<string, number>`, `flashcardStates: Record<string, "got_it" \| "review_again">`, `updatedAt: string \| null` |
| `VisualLessonMeta` | `cached: boolean`, `schemaVersion: string`, `promptVersion: string`, `modelUsed: string`, `providerUsed: string`, `hasStudyContent: boolean`, `isFlatSingleModule: boolean`, `folderCount: number`, `moduleCount: number`, `totalSteps: number`, `totalFlashcards: number`, `updatedAt: string` |

Shared pure helpers in `types.ts`:
- `makeVisualStepKey(moduleId: string, stepIndex: number): string` -> `"${moduleId}:${stepIndex}"`
- `createEmptyVisualLessonProgress(): VisualLessonProgressState`
- `serializeVisualLessonProgress(record): VisualLessonProgressState`

---

### 2.2 Canonical Zod Schemas (`src/lib/visual-lesson/schema.ts` — Backend Owned)

Backend Engineer implements Zod schemas in `src/lib/visual-lesson/schema.ts` whose inferred output matches `src/lib/visual-lesson/types.ts` 1-to-1:

1. **`VisualPacketSchema`** — MUST include `z.preprocess` to tolerate legacy `pathId` drift without wasting an LLM retry:
   ```ts
   export const VisualPacketSchema = z.preprocess((raw) => {
     if (raw && typeof raw === "object" && !Array.isArray(raw)) {
       const obj = raw as Record<string, unknown>;
       if (typeof obj.arrowId !== "string" && typeof obj.pathId === "string") {
         const { pathId, ...rest } = obj;
         return { ...rest, arrowId: pathId };
       }
     }
     return raw;
   }, z.object({
     id: z.string().min(1),
     arrowId: z.string().min(1),
     label: z.string().max(28).optional(),
     color: z.enum(["coral", "butter", "mint", "lavender"]).optional(),
   }));
   ```
2. **`CompareLabelsSchema`**:
   ```ts
   export const CompareLabelsSchema = z.object({
     left: z.string().min(1).max(36),
     right: z.string().min(1).max(36),
   });
   ```
3. **`MathSpecSchema`**:
   ```ts
   export const MathSpecTokenSchema = z.object({
     symbolLatex: z.string().min(1),
     name: z.string().min(1).max(48),
     meaning: z.string().min(1).max(200),
     color: z.enum(["coral", "butter", "mint", "lavender", "ochre"]),
     linkedNodeId: z.string().min(1).optional(),
   });

   export const MathSpecSchema = z.object({
     equationLatex: z.string().min(1),
     tokens: z.array(MathSpecTokenSchema).min(1).max(8),
     plotType: z
       .enum(["curve_descent", "bar_weights", "state_grid", "tree_branches"])
       .optional(),
     plotValues: z.array(z.number().finite()).max(16).optional(),
     plotLabels: z.array(z.string().max(16)).max(16).optional(),
     activePlotIndex: z.number().int().min(0).optional(),
   });
   ```
4. **`VisualNodeSchema`** — accepts numeric `gridX`, `gridY`, `gridZ` (clamping/collision checks run in `guards.ts` so actionable remediation hints can fire instead of generic Zod range errors, OR soft finite number validation in Zod + strict range enforcement in `guards.ts`):
   - `id: z.string().min(1)`
   - `label: z.string().min(1)` (28-char cap enforced in `enforceCanvasClutterCap`)
   - `sublabel: z.string().max(40).optional()`
   - `value: z.string().max(32).optional()`
   - `gridX: z.number().finite()`
   - `gridY: z.number().finite()`
   - `gridZ: z.number().finite().optional()`
   - `group: z.enum(["left", "right"]).optional()`
   - `style: z.enum(["coral_hatch", "cream", "mint", "butter", "lavender", "ochre", "rose", "dark"])`
   - `emphasis: z.enum(["active", "normal", "dimmed"]).optional()`
5. **`VisualArrowSchema`**:
   - `id: z.string().min(1)`, `from: z.string().min(1)`, `to: z.string().min(1)`, `label: z.string().max(32).optional()`, `animateDraw: z.boolean().optional()`, `curved: z.boolean().optional()`, `style: z.enum(["coral", "ink", "mint", "lavender"]).optional()`
6. **`VisualCalloutSchema`**:
   - `targetNodeId: z.string().min(1)`, `text: z.string().min(1).max(60)` (trimmed to 36 chars in guard), `tone: z.enum(["dark", "butter", "coral", "mint"]).optional()`
7. **`VisualSceneStateSchema`**:
   - `compareLabels: CompareLabelsSchema.nullable().optional()`
   - `nodes: z.array(VisualNodeSchema).default([])`
   - `arrows: z.array(VisualArrowSchema).default([])`
   - `packets: z.array(VisualPacketSchema).default([])`
   - `callouts: z.array(VisualCalloutSchema).default([])`
   - `mathSpec: MathSpecSchema.nullable().optional()`
8. **`VisualCheckpointSchema`**:
   - `checkpointId: z.string().min(1)`
   - `kind: z.enum(["click_node", "multiple_choice", "short_answer"])`
   - `prompt: z.string().min(1).max(260)`
   - `targetNodeId: z.string().min(1).optional()`
   - `options: z.array(z.string().min(1).max(160)).optional()`
   - `correctOptionIndex: z.number().int().min(0).optional()`
   - `expectedAnswer: z.string().min(1).max(500).optional()`
   - `hint: z.string().min(1).max(240)`
   - `explanationOnReveal: z.string().min(1).max(400)`
   - `slideNumber: z.number().int()`
9. **`VisualStepSchema`**:
   - `stepIndex: z.number().int().min(0)`
   - `badge: z.enum(["PROBLEM", "READ", "STEP", "KEY IDEA", "COST", "COMPARE", "FORMULA"])`
   - `heading: z.string().min(1).max(90)` (trimmed to 60 chars in guard)
   - `explanation: z.string().min(1).max(500)`
   - `callout: z.object({ type: z.enum(["KEY IDEA", "COST", "TIP", "TRAP"]), text: z.string().min(1).max(180) }).nullable().optional()`
   - `codeLines: z.array(z.string()).max(6).default([])`
   - `activeCodeLine: z.number().int().min(0).nullable().default(null)`
   - `metrics: z.array(z.object({ label: z.string().min(1).max(32), value: z.string().min(1).max(32), tone: z.enum(["coral", "mint", "butter", "lavender", "dark"]).optional() })).max(6).optional()`
   - `sceneState: VisualSceneStateSchema`
   - `checkpoint: VisualCheckpointSchema.nullable().optional()`
10. **`FlashcardItemSchema`**:
    - `cardId: z.string().min(1)`, `frontQuestion: z.string().min(1).max(320)`, `backAnswer: z.string().min(1).max(600)`, `examTip: z.string().max(240).optional()`, `slideNumber: z.number().int()`
11. **`VisualModuleSchema`**:
    - `moduleId: z.string().min(1)`, `title: z.string().min(1).max(90)`, `summary: z.string().min(1).max(260)`, `slideNumbers: z.array(z.number().int()).default([])`, `visualType: z.enum(["isometric_flow", "isometric_memory", "isometric_stack", "isometric_compare", "math_intuition", "flashcard_deck"])`, `steps: z.array(VisualStepSchema).default([])`, `flashcards: z.array(FlashcardItemSchema).default([])`
12. **`VisualFolderSchema`**:
    - `folderId: z.string().min(1)`, `folderTitle: z.string().min(1).max(90)`, `modules: z.array(VisualModuleSchema).min(1).max(6)`
13. **`VisualLessonBlueprintSchema`**:
    - `_outline: z.array(z.string()).optional()`
    - `pdfId: z.string().min(1)`
    - `schemaVersion: z.literal(VISUAL_LESSON_SCHEMA_VERSION)` (preprocess `"1.1"` -> `"1.2"` optional, or strict `"1.2"`)
    - `title: z.string().min(1).max(120)`
    - `isFlatSingleModule: z.boolean()`
    - `hasStudyContent: z.boolean()`
    - `skippedLogisticsCount: z.number().int().min(0).default(0)`
    - `folders: z.array(VisualFolderSchema).max(8).default([])`
14. **`CheckpointGraderResultSchema`** (for `checkpoint_grade_v2` LLM output):
    ```ts
    export const CheckpointGraderResultSchema = z.object({
      score: z.number().min(0).max(100),
      passed: z.boolean(),
      feedback: z.string().min(1).max(400),
      hint: z.string().max(260),
    });
    ```
15. **API Request Zod Schemas** (exported from `src/lib/visual-lesson/schema.ts`):
    - `GenerateVisualLessonBodySchema`: `z.object({ force: z.boolean().optional() })`
    - `SubmitCheckpointBodySchema`: see Section 3.3
    - `UpdateProgressBodySchema`: see Section 3.4

---

## 3. Exact REST API Contract (`/api/v1/lectures/[id]/visual-lesson*`)

### Shared Auth, Ownership & Error Conventions

- **Runtime:** Every route sets `export const runtime = "nodejs";` and response header `Cache-Control: no-store`.
- **Auth:** Every route calls `const user = await requireAuthenticatedUser(request);` (from `@/lib/auth/require-auth`) and checks `prisma.lecture.findFirst({ where: { id, userId: user.userId } })`. Note: session payload exposes `user.userId` (NOT `user.id`).
- **Ownership:** Missing lecture OR lecture owned by another user ALWAYS throws `new NotFoundError("Lecture not found.")` (`404`).
- **Error Handler:** Every handler is wrapped in `withErrorHandler` from `@/lib/errors`.
- **Exact Error Envelope** (matching [`src/lib/errors/app-error.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/errors/app-error.ts) & [`with-error-handler.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/errors/with-error-handler.ts)):

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable student-safe message",
    "fieldErrors": {
      "fieldName": ["Validation reason"]
    }
  }
}
```
*(Note: `fieldErrors` is omitted when empty/undefined.)*

| HTTP Status | Error Class / Throw Pattern | `error.code` | When Returned |
| :--- | :--- | :--- | :--- |
| `400` | `ValidationError` / `ZodError` / `BadRequestError` | `VALIDATION_ERROR` / `BAD_REQUEST` | Malformed JSON, failed Zod validation, missing kind-specific answer field, or `revealSolution: true` before 3 attempts |
| `401` | `UnauthorizedError` (from `requireAuthenticatedUser`) | `UNAUTHORIZED` | Missing/expired/invalid session cookie |
| `404` | `NotFoundError` | `NOT_FOUND` | Lecture missing or owned by another user; Visual Lesson not yet generated (on checkpoint/progress); moduleId/stepIndex/checkpoint not found |
| `409` | `ConflictError` | `LECTURE_NOT_READY` | `POST /visual-lesson` called while `lecture.processingStatus !== "ready"` |
| `502` | `new AppError({ code: "AI_UPSTREAM_ERROR", status: 502, message: "..." })` | `AI_UPSTREAM_ERROR` | Both primary and fallback AI providers failed or returned unrecoverable invalid output |

---

### 3.1 `GET /api/v1/lectures/:id/visual-lesson`

Fetch the cached `VisualLesson` blueprint + current user's `VisualLessonProgress` for lecture `:id`. Never triggers an LLM call (`$0`, `< 50ms`).

- **Auth:** `requireAuthenticatedUser(request)` + lecture ownership (`user.userId`).
- **Success `200` (Not Yet Generated):**
  ```json
  {
    "status": "not_generated"
  }
  ```
- **Success `200` (Cached & Ready):**
  ```json
  {
    "status": "ready",
    "blueprint": { "...VisualLessonBlueprint (schemaVersion: \"1.2\")..." },
    "progress": {
      "lastModuleId": "mod_1_1",
      "lastStepIndex": 0,
      "completedStepKeys": ["mod_1_1:0"],
      "unlockedCheckpoints": [],
      "checkpointAttempts": {},
      "flashcardStates": {},
      "updatedAt": "2026-11-25T16:54:00.000Z"
    },
    "meta": {
      "cached": true,
      "schemaVersion": "1.2",
      "promptVersion": "visual_lesson_v2",
      "modelUsed": "gemini-2.5-flash",
      "providerUsed": "gemini",
      "hasStudyContent": true,
      "isFlatSingleModule": false,
      "folderCount": 3,
      "moduleCount": 6,
      "totalSteps": 20,
      "totalFlashcards": 6,
      "updatedAt": "2026-11-25T16:50:00.000Z"
    }
  }
  ```
- **Errors:** `401 Unauthorized`, `404 Not Found` (lecture missing / not owned).

---

### 3.2 `POST /api/v1/lectures/:id/visual-lesson`

Generate (or return cached) Visual Lesson for lecture `:id`.

- **Request Body (OPTIONAL JSON):**
  - Body may be empty (`Content-Length: 0` or omitted) — treat empty body as `{ force: false }`.
  - If body is provided, validate with `GenerateVisualLessonBodySchema`:
    ```ts
    export const GenerateVisualLessonBodySchema = z.object({
      force: z.boolean().optional().default(false),
    });
    ```
- **Preconditions & Caching Rules:**
  1. Check `lecture.processingStatus === "ready"`. Otherwise throw `new ConflictError("This lecture is still being prepared. Please wait until slide extraction finishes.", "LECTURE_NOT_READY")` (`409`).
  2. If `!force`, check `prisma.visualLesson.findUnique({ where: { lectureId } })`. If found and `promptVersion === VISUAL_LESSON_PROMPT_VERSION`, return `200` with `meta.cached = true` (0 LLM calls).
  3. **In-Flight Concurrency Guard:** Maintain `inFlightGenerations: Map<string, Promise<VisualLessonReadyResponse>>` keyed by `${lectureId}:${force ? "force" : "default"}` (or `lectureId` so concurrent requests share the active run) in `service.ts` so double-clicks/reloads never trigger duplicate LLM spend.
  4. **Zero-Study Short-Circuit:** If 0 study slides remain after pre-filtering (`slideCategory !== "logistics" && !isBlank`), save a cached `VisualLesson` with `hasStudyContent: false, isFlatSingleModule: false, folders: []` (`modelUsed: "none"`, `providerUsed: "short_circuit"`) and return `200` (0 LLM calls).
  5. Otherwise run `AIHarness` + guards (and chunking if `> 35` study slides), upsert `VisualLesson`, and return `200` with `meta.cached = false`.
- **Success `200`:** Exact same `VisualLessonReadyResponse` shape as `GET` above (`meta.cached` is `true` on cache hit, `false` on fresh generation).
- **Errors:** `400` (invalid JSON/body), `401`, `404` (lecture missing), `409` (`LECTURE_NOT_READY`), `502` (`AI_UPSTREAM_ERROR`).

---

### 3.3 `POST /api/v1/lectures/:id/visual-lesson/checkpoint`

Evaluate a Draw-to-Unlock checkpoint answer or unlock via the 3-attempt safety valve (`revealSolution: true`).

- **Request Body Zod Schema (`SubmitCheckpointBodySchema`):**
  ```ts
  export const SubmitCheckpointBodySchema = z.object({
    moduleId: z.string().min(1),
    stepIndex: z.number().int().min(0),
    kind: z.enum(["click_node", "multiple_choice", "short_answer"]),
    selectedNodeId: z.string().min(1).optional(),
    selectedOptionIndex: z.number().int().min(0).optional(),
    answerText: z.string().trim().max(1000).optional(),
    revealSolution: z.boolean().optional().default(false),
  });
  ```
- **Server Lookup & Validation Rules:**
  1. Verify lecture ownership (`404`) and load cached `VisualLesson` (`404` if not generated).
  2. Locate `moduleId` -> `steps[stepIndex]` -> `checkpoint`. If missing, throw `NotFoundError("Checkpoint not found.")` (`404`).
  3. Verify `body.kind === checkpoint.kind` (unless `revealSolution === true`); on mismatch throw `BadRequestError("Checkpoint type mismatch.")` (`400`).
  4. Load existing `VisualLessonProgress` (if any) and compute `stepKey = makeVisualStepKey(moduleId, stepIndex)` and `prevAttempts = checkpointAttempts[stepKey] ?? 0`.
  5. **Safety Valve (`revealSolution === true`):**
     - Requires `prevAttempts >= MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL` (`3`) OR already unlocked; otherwise throw `BadRequestError("Try answering at least 3 times before revealing the solution.", "REVEAL_NOT_UNLOCKED")` (`400`).
     - Adds `stepKey` to `unlockedCheckpoints`, persists `VisualLessonProgress`, returns `200`:
       `{ passed: false, score: 0, feedback: "Solution revealed — you can continue to the next step.", hint: "", attempts: prevAttempts, canRevealSolution: false, unlocked: true, explanation: checkpoint.explanationOnReveal, progress }`.
  6. **Standard Grading (`revealSolution !== true`):**
     - Compute `nextAttempt = prevAttempts + 1`.
     - **`click_node` (0ms, $0 deterministic):** Requires `selectedNodeId` (else `400`). `passed = selectedNodeId === checkpoint.targetNodeId`; `score = passed ? 100 : 0`.
     - **`multiple_choice` (0ms, $0 deterministic):** Requires `selectedOptionIndex !== undefined` (else `400`). `passed = selectedOptionIndex === checkpoint.correctOptionIndex`; `score = passed ? 100 : 0`.
     - **`short_answer` (AI grader `checkpoint_grade_v2`):** Requires non-empty `answerText` (else `400`). Calls `AIHarness` (`task: "checkpoint_grade"`, `promptVersion: CHECKPOINT_GRADER_PROMPT_VERSION`) passing `attemptNumber: nextAttempt` into `buildCheckpointGraderUserPrompt(...)` (Contract Addition #7!). Pass rule enforced server-side: `passed = result.passed && result.score >= 70`.
     - Persist updated `checkpointAttempts[stepKey] = nextAttempt`; if `passed`, add `stepKey` to `unlockedCheckpoints` (deduplicated).
     - Compute `unlocked = passed || unlockedCheckpoints.includes(stepKey)` and `canRevealSolution = !unlocked && nextAttempt >= MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL`.
- **Success `200` (`SubmitCheckpointResponse`):**
  ```json
  {
    "passed": true,
    "score": 100,
    "feedback": "Spot on — that block scales the future return by gamma.",
    "hint": "",
    "attempts": 1,
    "canRevealSolution": false,
    "unlocked": true,
    "explanation": "When gamma = 0, the term gamma * G_{t+1} disappears, leaving only R_{t+1}.",
    "progress": { "...VisualLessonProgressState..." }
  }
  ```
  *(Note: `explanation` is included ONLY when `unlocked === true`; omitted when `unlocked === false`.)*
- **Errors:** `400` (missing answer field, kind mismatch, premature `revealSolution`), `401`, `404` (lecture / lesson / checkpoint missing), `502` (`AI_UPSTREAM_ERROR` on short-answer grader failure).

---

### 3.4 `PATCH /api/v1/lectures/:id/visual-lesson/progress`

Persist mutable study progress (current module/step, completed step key, or flashcard mastery state).

- **Request Body Zod Schema (`UpdateProgressBodySchema`):**
  ```ts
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
  ```
- **Behavior:**
  - Verifies lecture ownership (`404`) and upserts `VisualLessonProgress` for `(lectureId, user.userId)`:
    - Updates `lastModuleId` / `lastStepIndex` when provided.
    - Appends `completedStepKey` into `completedStepKeys` array (deduplicated) when provided.
    - Sets `flashcardStates[flashcardUpdate.cardId] = flashcardUpdate.state` when provided.
- **Success `200` (`UpdateVisualLessonProgressResponse`):**
  ```json
  {
    "progress": {
      "lastModuleId": "mod_1_1",
      "lastStepIndex": 2,
      "completedStepKeys": ["mod_1_1:0", "mod_1_1:1"],
      "unlockedCheckpoints": ["mod_1_1:1"],
      "checkpointAttempts": { "mod_1_1:1": 1 },
      "flashcardStates": { "fc_mod_1_2_1": "got_it" },
      "updatedAt": "2026-11-25T16:56:00.000Z"
    }
  }
  ```
- **Errors:** `400` (invalid body or empty update), `401`, `404` (lecture missing / not owned).

---

## 4. Exact Guard & Invariant Contract (`src/lib/visual-lesson/guards.ts`)

All 9 guards below MUST be implemented in `src/lib/visual-lesson/guards.ts` and exported as named functions (so unit tests and `AIHarness` can invoke them directly).

### Input Pre-Filter & Chunking (Before LLM)

1. **`prepareStudySlides(lectureId, slides)`**:
   - Rejects any slide whose `lectureId` mismatches (per-PDF isolation).
   - Drops all slides where `slideCategory === "logistics"` OR `isBlank === true` (counts `skippedLogisticsCount`).
   - Merges adjacent `isIncrementalReveal === true` slides into one merged slide block (`slideNumbers: number[]`, concatenated deduplicated text/equations/tables/diagrams).
2. **`chunkStudySlides(mergedSlides)`**:
   - If `mergedSlides.length <= 35` (`CHUNK_STUDY_SLIDE_THRESHOLD`), returns `[mergedSlides]` (1 chunk).
   - If `> 35`, splits sequentially into chunks of ~25 (`CHUNK_TARGET_SLIDES`) slides respecting heading boundaries where possible, then stitches chunk `folders[]` sequentially with re-indexed `folderTitle` (`"01 · ..."`, `"02 · ..."`), unique `folderId`/`moduleId`/`checkpointId`/`cardId`, and final `autoFlattenSingleModule`.

### Two-Phase Output Guard Execution

- **Phase A (Validation for Self-Heal Retry):** `AIHarness.run()` runs the guard check function on Attempt 1. If any violation is returned, `AIHarness` formats them into numbered actionable error strings (see `prompts-spec.md` Section 5) and executes **1x self-healing retry** via `buildRemediationPrompt`.
- **Phase B (Post-Retry Deterministic Sanitization):** After the retry (or if Attempt 1 passes), `sanitizeVisualLessonBlueprint(blueprint, context)` runs deterministic repair so a broken node, orphan link, or malformed single module can **NEVER** crash the 2.5D SVG renderer.

### The 9 Mandatory Guard Functions

| # | Exported Function | Phase A (Retry Violation Trigger) | Phase B (Deterministic Repair / Invariant) |
| :--- | :--- | :--- | :--- |
| **1** | `validateSvgGraphLinks(blueprint)` | Reports actionable violation (with path + bad ID + list of valid IDs) if ANY `arrow.from`, `arrow.to`, `callout.targetNodeId`, `checkpoint.targetNodeId` (`kind === "click_node"`), or `mathSpec.tokens[].linkedNodeId` references a missing `node.id`, OR if ANY `packet.arrowId` references a missing `arrow.id` in that step. Also validates `arrow.from !== arrow.to` (unless `curved: true` self-loop). | Strips remaining orphan `arrows`, `packets`, and `callouts`; clears broken `mathSpec.tokens[].linkedNodeId` to `undefined`; if a `click_node` checkpoint still targets a missing node, drops that broken checkpoint (`null`). |
| **2** | `enforceNoNodeCollisions(blueprint)` | Detects duplicate `(gridX, gridY, gridZ ?? 0)` coordinate tuples within any step's `sceneState.nodes` and reports an actionable violation naming both colliding node IDs and suggesting a free slot. | Deterministically nudges any remaining colliding node to the nearest unoccupied `(gridX, gridY, gridZ)` slot within `gridX: 0..4, gridY: 0..3, gridZ: 0..4` (keeping `isometric_compare` left nodes in `gridX: 0..1` and right nodes in `gridX: 3..4`). |
| **3** | `enforceCanvasClutterCap(blueprint)` | Reports violation if any step has `nodes.length > 6`, any `node.label.length > 28`, or any coordinate outside `gridX: 0..4`, `gridY: 0..3`, `gridZ: 0..4`. | Clamps `gridX` to `0..4`, `gridY` to `0..3`, `gridZ` to `0..4`; trims `nodes` to first 6 (prioritizing `emphasis === "active"` and checkpoint targets); truncates `node.label` to `<= 28` chars, `callout.text` to `<= 36` chars, `heading` to `<= 60` chars, `title` to `<= 80` chars. |
| **4** | `rejectLogisticsModules(blueprint)` | Reports violation if any folder or module title matches `/^(course overview|grading|syllabus|office hours|attendance|thank you|q&a|references|bibliography|agenda|logistics|reading list)$/i`. | Strips matching logistics modules (and any empty folders left behind) and increments `skippedLogisticsCount`. |
| **5** | `clampSlideNumbers(blueprint, totalSlides)` | Flags out-of-range slide numbers (`< 1` or `> totalSlides`). | Clamps every `module.slideNumbers[]`, `checkpoint.slideNumber`, and `flashcard.slideNumber` into `1..Math.max(1, totalSlides)` and deduplicates `module.slideNumbers`. |
| **6** | `sanitizeMathSpecDelimiters(blueprint)` | Flags `mathSpec.equationLatex` or `mathSpec.tokens[].symbolLatex` containing leading/trailing `$` or `$$` delimiters. | Strips leading/trailing `$$` and `$` delimiters (and surrounding whitespace) from `equationLatex` and every `token.symbolLatex` so KaTeX `MathBlock` always receives raw LaTeX. |
| **7** | `enforceStepOrCardIntegrity(blueprint)` | Reports violation if: (a) a 2.5D module (`visualType !== "flashcard_deck"`) has `< 2` steps or `> 6` steps, or `math_intuition` step is missing `mathSpec`; (b) a `flashcard_deck` has `< 2` or `> 8` flashcards; (c) a `click_node` checkpoint lacks valid `targetNodeId` or step has `< 2` nodes; (d) a `multiple_choice` checkpoint has `< 2` options or out-of-bounds `correctOptionIndex`; (e) a `short_answer` checkpoint lacks `expectedAnswer`. | Re-indexes `stepIndex` sequentially (`0..N-1`); clears `steps = []` on `flashcard_deck` and `flashcards = []` on 2.5D engines; clamps `activeCodeLine` to valid `codeLines` range (or `null`); clamps `mathSpec.activePlotIndex` to `plotValues` bounds; drops unfixable malformed checkpoints rather than crashing. |
| **8** | `singleModuleFlashcardFallback(module, slides)` | *(Post-retry fault isolation)* Invoked if a single 2.5D module STILL violates step/scene integrity after the 1x self-heal retry. | Downgrades **ONLY that broken module** into a valid `visualType: "flashcard_deck"` (`steps: []`, `2..4` grounded `FlashcardItem` cards synthesized from the module's summary + cited slides' text/equations) while all sibling 2.5D modules remain untouched! |
| **9** | `autoFlattenSingleModule(blueprint)` | *(Final normalization)* Runs after filtering/stitching/fallback. | Sets `blueprint.isFlatSingleModule = blueprint.folders.length === 1 && blueprint.folders[0].modules.length === 1`. If `blueprint.folders.length === 0`, sets `hasStudyContent = false` and `isFlatSingleModule = false`. |

---

## 5. Strict Disjoint File Ownership Map (Stage 3 Parallel Execution)

**RULE:** ZERO files may be edited by both Stage 3 subagents. Every file in the project belongs to exactly one owner below.

### Locked by Stage 2 (READ-ONLY in Stage 3 — DO NOT EDIT)
- [`src/lib/visual-lesson/types.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/visual-lesson/types.ts)
- [`docs/implementation/VisualLesson/api-contract.md`](file:///home/mohamedhady/coding/AI_eduaction/docs/implementation/VisualLesson/api-contract.md)

### Untouched Shared Files (NEITHER Stage 3 Subagent Touches)
- `package.json` & `package-lock.json` (`motion` v14+ is already installed)
- `src/lib/errors/app-error.ts`, `src/lib/errors/with-error-handler.ts`, `src/lib/errors/index.ts` (use `new AppError({ code: "AI_UPSTREAM_ERROR", status: 502, ... })` directly)
- `src/lib/lectures/client.ts` & `src/lib/lectures/types.ts` (Frontend uses `src/lib/visual-lesson/client.ts` instead)
- `src/lib/demo/sample-lectures.ts` (Frontend imports IDs from it read-only; Demo visual blueprints live in `src/lib/demo/demo-visual-lessons.ts`)

### Backend Subagent Ownership (EXCLUSIVE)
1. `prisma/schema.prisma` (add `VisualLesson`, `VisualLessonProgress`, and relations on `User` & `Lecture`; run `npx prisma db push && npx prisma generate`)
2. `src/lib/ai/types.ts`
3. `src/lib/ai/routes.ts`
4. `src/lib/ai/telemetry.ts`
5. `src/lib/ai/providers/opencode-go.ts`
6. `src/lib/ai/providers/gemini-free.ts`
7. `src/lib/ai/harness.ts`
8. `src/lib/visual-lesson/schema.ts`
9. `src/lib/visual-lesson/guards.ts`
10. `src/lib/visual-lesson/prompts.ts` (re-exports the 4 canonical constants from `@/lib/visual-lesson/types`)
11. `src/lib/visual-lesson/service.ts`
12. `src/app/api/v1/lectures/[id]/visual-lesson/route.ts` (`GET` & `POST`)
13. `src/app/api/v1/lectures/[id]/visual-lesson/checkpoint/route.ts` (`POST`)
14. `src/app/api/v1/lectures/[id]/visual-lesson/progress/route.ts` (`PATCH`)

### Frontend Subagent Ownership (EXCLUSIVE)
1. `src/lib/visual-lesson/iso-math.ts`
2. `src/lib/visual-lesson/client.ts` (typed fetch client for all 4 `/api/v1/lectures/:id/visual-lesson*` endpoints using `apiPath` + `VisualLessonApiError`)
3. `src/lib/demo/demo-visual-lessons.ts` (pre-authored `VisualLessonBlueprint` v1.2 data for `demo-cs201-pointers`, `demo-cs304-tcp`, `demo-math210-gradient`)
4. `src/components/visual-lesson/IsoPrimitives.tsx`
5. `src/components/visual-lesson/engines/types.ts` (shared `VisualEngineProps` interface)
6. `src/components/visual-lesson/engines/IsometricFlowEngine.tsx`
7. `src/components/visual-lesson/engines/IsometricMemoryEngine.tsx`
8. `src/components/visual-lesson/engines/IsometricStackEngine.tsx`
9. `src/components/visual-lesson/engines/IsometricCompareEngine.tsx`
10. `src/components/visual-lesson/engines/MathIntuitionEngine.tsx`
11. `src/components/visual-lesson/engines/FlashcardDeckEngine.tsx`
12. `src/components/visual-lesson/TopicFolderSidebar.tsx`
13. `src/components/visual-lesson/StepDetailPanel.tsx`
14. `src/components/visual-lesson/LessonPlaybackBar.tsx`
15. `src/components/visual-lesson/CheckpointOverlay.tsx`
16. `src/components/visual-lesson/VisualLessonStudio.tsx`
17. `src/app/lectures/[id]/page.tsx` (wire Tab 1 `1. Visual Lesson` live alongside `Slides`, plus Demo Mode support for `demo-*` lecture IDs)
18. *(Optional, Frontend-only)* `src/app/library/page.tsx` (only if adding a button on Demo Library cards linking directly to `/lectures/demo-cs201-pointers`, etc.)
