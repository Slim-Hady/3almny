# FR-4 API & Shared Contract (`04-excalidraw-tutor`)

This is the **single-source-of-truth Stage 1 locked contract** for FR-4 (`04-excalidraw-tutor`). Both parallel implementation subagents (**Backend Engineer** and **Frontend Engineer**) MUST build strictly against this contract and import shared types/constants from the locked file [`src/lib/excalidraw/types.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/excalidraw/types.ts).

---

## 1. `@excalidraw/excalidraw` Package, CSS & React 19 Compatibility Notes

Installed and verified in [`package.json`](file:///home/mohamedhady/coding/AI_eduaction/package.json):

- **Package & Version:** `@excalidraw/excalidraw@^0.18.1` (exact installed version: `0.18.1`).
- **React 19 Compatibility:** Native support — `peerDependencies` explicitly declares `"react": "^17.0.2 || ^18.2.0 || ^19.0.0"` and `"react-dom": "^17.0.2 || ^18.2.0 || ^19.0.0"`, compatible with this repo's `react@19.1.0` and `next@15.5.29` without `--legacy-peer-deps`.
- **Exact CSS Import Path:**
  ```ts
  import "@excalidraw/excalidraw/index.css";
  ```
  *(Resolved via `exports["./index.css"]` to `./dist/dev/index.css` in development and `./dist/prod/index.css` in production.)*
- **Next.js App Router SSR-Free Loading (Mandatory):**
  - Excalidraw accesses `window`, `document`, `ResizeObserver`, and HTML Canvas at import/mount time.
  - Import `"@excalidraw/excalidraw"` and `"@excalidraw/excalidraw/index.css"` ONLY inside a `"use client"` inner component (e.g., `src/components/excalidraw/ExcalidrawCanvasInner.tsx`) loaded via:
    ```ts
    const ExcalidrawCanvasInner = dynamic(
      () => import("./ExcalidrawCanvasInner"),
      { ssr: false, loading: () => <AlmyPixelDeskLoader ... /> }
    );
    ```
- **Exact TypeScript Imports (verified with `moduleResolution: "bundler"`):**
  - Component & helpers: `import { Excalidraw, exportToBlob } from "@excalidraw/excalidraw";`
  - Imperative API types: `import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";`
  - When passing `CompiledExcalidrawElement[]` into `excalidrawAPI.updateScene({ elements })` or reading `onChange(elements, appState)`, cast cleanly at the component boundary (`as unknown as ...`) while keeping all persisted/wire data strictly typed as `CompiledExcalidrawElement[]`.
- **Verified Numeric `fontFamily` IDs (`EXCALIDRAW_FONT_FAMILY` in `types.ts`):**
  - `1` = `Virgil` (handwritten annotations/labels)
  - `5` = `Excalifont` (modern hand-drawn default in v0.18.1)
  - `6` = `Nunito` (warm editorial sans for titles/badges)
  - `3` = `Cascadia` (monospace for `#232326` dark chalkboard formula/code blocks)

---

## 2. Prisma Schema & DB Client (Completed & Synced by Stage 1)

Already added to [`prisma/schema.prisma`](file:///home/mohamedhady/coding/AI_eduaction/prisma/schema.prisma), pushed to PostgreSQL via `npx prisma db push` (preserving all existing user/lecture/visual-lesson rows), and generated via `npx prisma generate`. [`src/lib/db.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/db.ts) `hasCurrentDelegates()` now validates `excalidrawPlan` and `excalidrawSession` alongside `visualLesson` and `visualLessonProgress`.

```prisma
enum ExcalidrawMode {
  LIVE_TUTOR
  GUIDED_CHECK
  TEACH_BACK
}

model ExcalidrawPlan {
  id                  String   @id @default(cuid())
  lectureId           String   @unique
  lecture             Lecture  @relation(fields: [lectureId], references: [id], onDelete: Cascade)
  schemaVersion       String   @default("1.0")
  promptVersion       String   @default("excalidraw_plan_v1")
  sourceSlideCount    Int      @default(0)
  skippedSlideNumbers Json     @default("[]")
  modelUsed           String
  providerUsed        String
  topicCount          Int      @default(0)
  planJson            Json
  createdAt           DateTime @default(now())
  updatedAt           DateTime @updatedAt

  @@index([lectureId])
}

model ExcalidrawSession {
  id                 String         @id @default(cuid())
  lectureId          String
  lecture            Lecture        @relation(fields: [lectureId], references: [id], onDelete: Cascade)
  userId             String
  user               User           @relation(fields: [userId], references: [id], onDelete: Cascade)
  mode               ExcalidrawMode
  elementsJson       Json           @default("[]")
  appStateJson       Json           @default("{}")
  qaBoxesJson        Json           @default("[]")
  transcriptJson     Json           @default("[]")
  lastTopicIndex     Int            @default(0)
  lastStepIndex      Int            @default(0)
  examReadinessScore Int?
  lastGradeJson      Json?
  updatedAt          DateTime       @updatedAt

  @@unique([lectureId, userId, mode])
  @@index([userId, lectureId])
}
```

**Schema Guarantees:**
- `ExcalidrawPlan.lectureId` is `@unique`: 1 cached teaching plan per lecture (`$0` on repeat opens; `POST /plan { forceRegenerate: true }` upserts on `lectureId`).
- `ExcalidrawPlan.planJson` stores `{ plan: ExcalidrawTeachingPlan, compiled: CompiledExcalidrawBundle }` (or the `ExcalidrawTeachingPlan` compiled deterministically on read/write — storing both guarantees instant `<50ms` `GET` responses).
- `ExcalidrawSession` is isolated by `@@unique([lectureId, userId, mode])`: `LIVE_TUTOR`, `GUIDED_CHECK`, and `TEACH_BACK` persist independently and never overwrite each other.

---

## 3. Shared Types & Constants (`src/lib/excalidraw/types.ts` — LOCKED)

[`src/lib/excalidraw/types.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/excalidraw/types.ts) is **LOCKED by Stage 1**. Neither Backend nor Frontend subagents may modify it.

### 3.1 Canonical Version, Limit & Grid Constants

- `EXCALIDRAW_SCHEMA_VERSION = "1.0"`
- `EXCALIDRAW_PLAN_PROMPT_VERSION = "excalidraw_plan_v1"`
- `EXCALIDRAW_QA_PROMPT_VERSION = "excalidraw_qa_v1"`
- `EXCALIDRAW_GRADE_PROMPT_VERSION = "excalidraw_grade_v1"`
- `BOARD_GRID`:
  - `startY = 60`
  - **Col 1 — Left Chapter Index Spine:** `col1.x = 0`, `col1.endX = 140`, `col1.width = 140`, `col1.railX = 68`
  - **Col 2 — Main Teaching Lane:** `col2.x = 180`, `col2.endX = 1360`, `col2.width = 1180`, `col2.innerPadding = 72`, `col2.headerHeight = 68`, `col2.takeawayHeight = 64`, `col2.topicGapY = 220`, `col2.minNodeGapX = 96`, `col2.minNodeGapY = 72`
  - **Col 3 — Right Margin Q&A Lane:** `col3.x = 1480`, `col3.endX = 1920`, `col3.width = 440`, `col3.gutterX = 120`, `col3.qaGapY = 40`
- `EXCALIDRAW_PALETTE`:
  - `warmPaper: "#FAF6EE"`, `charcoal: "#18181B"`, `coral: "#E86F51"`, `mint: "#B8E0A8"`, `butter: "#F4D37B"`, `lavender: "#DDD6FE"`, `rose: "#F09AA0"`, `ochre: "#E09A52"`, `chalkboard: "#232326"`, `cream: "#FFFDF8"`, `softSand: "#E8E0D0"` (plus semantic contrast helpers `mutedInk`, `lavenderStroke`, `lavenderSoft`, `coralSoft`, `mintSoft`, `butterSoft`, `chalkText`, `chalkAccent`).
- `EXCALIDRAW_LIMITS`:
  - `MIN_TOPICS = 1`, `MAX_TOPICS = 8`
  - `MIN_STEPS_PER_TOPIC = 2`, `MAX_STEPS_PER_TOPIC = 6`
  - `MIN_NODES_PER_TOPIC = 2`, `MAX_NODES_PER_TOPIC = 6`
  - `MAX_QA_MINI_NODES = 3`, `MIN_KEY_CRITERIA = 2`, `MAX_KEY_CRITERIA = 5`
  - `GUIDED_CHECK_PASS_SCORE = 70`, `TEACH_BACK_EXAM_READY_SCORE = 75`
  - `MAX_BOARD_PNG_BYTES = 4 * 1024 * 1024` (4 MB raw)
  - `CHUNK_STUDY_SLIDE_THRESHOLD = 22`, `CHUNK_TARGET_SLIDES = 18`

### 3.2 Pure Shared Helpers Exported from `types.ts`

- `mapPlanStepMoodToStageMood(mood)` — maps `"question"` → `"pop_quiz"` while preserving `"explaining"`, `"formula_gold"`, `"pop_quiz"`.
- `isAiExcalidrawElement(el)` / `isStudentExcalidrawElement(el)` — distinguishes AI-generated board elements (`ai_spine`, `ai_frame`, `ai_plan`, `ai_takeaway`, `ai_qa`) from student strokes (`student`, `student_voice`, or undefined `customData`).
- `createEmptyExcalidrawSession(mode)` / `createEmptyExcalidrawSessionsMap()` / `serializeExcalidrawSession(mode, record)`.

---

## 4. Progressive-Reveal & Non-Destructive Canvas Contract

This contract governs how the Backend Layout Compiler emits `CompiledExcalidrawBundle` and how the Frontend Playback Engine reveals elements step-by-step without ever deleting student strokes.

### 4.1 Element Tagging (`customData`)

Every element generated by the Backend Compiler (`src/lib/excalidraw/layout.ts`) MUST include `customData`:

```ts
customData: {
  source: "ai_spine" | "ai_frame" | "ai_plan" | "ai_takeaway" | "ai_qa",
  topicNumber: number, // 1..N
  stepId?: string,     // present on every element belonging to a CompiledStepSlice
  qaId?: string,       // present on every element belonging to a Col 3 Q&A entry
  nodeId?: string,     // matches ExcalidrawNodeSpec.id for anchor arrows & focus targeting
}
```

Student-drawn elements on the Excalidraw canvas either have `customData === undefined`, `source: "student"`, or `source: "student_voice"` (when dropped by `Hold to Speak` STT).

### 4.2 Playback Reveal Choreography (`LIVE_TUTOR`)

For a given playback cursor `(topicIndex, stepIndex)` on `compiled: CompiledExcalidrawBundle`:
1. **Revealed AI Elements:**
   - For all topics `t < topicIndex`: include `spineElementIds`, `frameElementIds`, all `steps[*].elementIds`, and `takeawayElementIds`.
   - For active topic `t === topicIndex`: include `spineElementIds`, `frameElementIds`, `steps[0..stepIndex].elementIds`, and include `takeawayElementIds` once `stepIndex === topic.steps.length - 1`.
   - Plus all `qaBoxes[*].elements` (Col 3 lavender cards) already asked during the session.
2. **Staggered Micro-Draw:** When advancing to `stepIndex`, reveal the new `slice.elementIds` in staggered `180ms` micro-beats (container shape + its bound text together, then arrows), and pan the camera smoothly to `slice.focusBounds` (or the slice's elements via `excalidrawAPI.scrollToContent(sliceElements, { fitToViewport: true, animate: true })`).
3. **Non-Destructive Merge Rule (Mandatory):**
   - Before calling `excalidrawAPI.updateScene({ elements })`, ALWAYS extract current canvas elements where `isStudentExcalidrawElement(el) === true && !el.isDeleted`, and append them AFTER the revealed AI elements (`[...revealedAiElements, ...preservedStudentElements]`).
   - Student highlights, arrows, doodles, and voice sticky notes MUST NEVER be wiped when advancing steps, jumping topics, or inserting a Col 3 Q&A card.
4. **Col 3 Margin Allocator Rule (Zero Collision):**
   - Every Q&A card spawns strictly at `x = BOARD_GRID.col3.x` (`1480`), width `BOARD_GRID.col3.width` (`440`), `y = Math.max(topic.frameBounds.y, (existingQaBottomY ?? 0) + BOARD_GRID.col3.qaGapY)`.
   - A dashed lavender connector arrow connects the card's left edge (`x = 1480`) to either `anchorNodeId`'s right edge or the active topic's right frame edge (`x = 1360`).

---

## 5. Exact REST API Contract (`/api/v1/lectures/[id]/excalidraw*`)

### Shared Auth, Runtime, Ownership & Error Conventions

- **Runtime:** Every route exports `export const runtime = "nodejs";` and returns `Cache-Control: no-store`. Long AI routes (`plan`, `grade`) set `export const maxDuration = 300;`.
- **Auth:** Every route calls `const user = await requireAuthenticatedUser(request);` (from `@/lib/auth/require-auth`) and scopes queries by `user.userId` (NOT `user.id`).
- **Ownership:** Missing lecture OR lecture owned by another user ALWAYS throws `new NotFoundError("Lecture not found.")` (`404`).
- **Error Handler:** Every handler is wrapped in `withErrorHandler` from `@/lib/errors`.
- **Standard Error Envelope:**
  ```json
  {
    "error": {
      "code": "ERROR_CODE",
      "message": "Human-readable student-safe message",
      "fieldErrors": { "fieldName": ["Validation detail"] }
    }
  }
  ```

### Locked Error Code Table

| HTTP Status | Error Class / Pattern | `error.code` | When Returned |
| :--- | :--- | :--- | :--- |
| `400` | `ValidationError` / `ZodError` | `VALIDATION_ERROR` | Malformed JSON or failed Zod request body validation |
| `400` | `new BadRequestError(msg, "EMPTY_SUBMISSION")` | `EMPTY_SUBMISSION` | `POST /grade` called with empty `transcript` AND no `boardPngBase64` / zero student elements (0 AI tokens spent!) |
| `401` | `UnauthorizedError` | `UNAUTHORIZED` | Missing, expired, or invalid `HttpOnly` JWT session |
| `404` | `NotFoundError` | `NOT_FOUND` | Lecture missing, owned by another user, or requested `topicNumber` does not exist in plan |
| `404` | `new AppError({ code: "PLAN_NOT_FOUND", status: 404, message })` | `PLAN_NOT_FOUND` | `POST /qa` or `POST /grade` called before an `ExcalidrawPlan` has been generated for this lecture |
| `409` | `new ConflictError(msg, "LECTURE_NOT_READY")` | `LECTURE_NOT_READY` | `POST /plan` called while `lecture.processingStatus !== "ready"` |
| `502` | `new AppError({ code: "AI_UPSTREAM_ERROR", status: 502, message })` | `AI_UPSTREAM_ERROR` | All AI routing candidates failed or returned unrecoverable output |

---

### 5.1 `GET /api/v1/lectures/[id]/excalidraw`

Loads the cached `ExcalidrawPlan` (if present), its `CompiledExcalidrawBundle`, and all 3 per-mode `ExcalidrawSession` records for the current user. **Zero AI calls (`$0`, `< 50ms`).**

- **Auth:** `requireAuthenticatedUser(request)` + lecture ownership (`user.userId`).
- **Success `200` — Not Yet Generated (`GetExcalidrawNotGeneratedResponse`):**
  ```json
  {
    "status": "not_generated",
    "cached": false,
    "plan": null,
    "compiled": null,
    "sessions": {
      "LIVE_TUTOR": { "mode": "LIVE_TUTOR", "elements": [], "appState": { "viewBackgroundColor": "#FAF6EE", "gridSize": 20, "theme": "light" }, "qaBoxes": [], "transcript": [], "lastTopicIndex": 0, "lastStepIndex": 0, "examReadinessScore": null, "lastGrade": null, "updatedAt": null },
      "GUIDED_CHECK": { "mode": "GUIDED_CHECK", "elements": [], "appState": { "viewBackgroundColor": "#FAF6EE", "gridSize": 20, "theme": "light" }, "qaBoxes": [], "transcript": [], "lastTopicIndex": 0, "lastStepIndex": 0, "examReadinessScore": null, "lastGrade": null, "updatedAt": null },
      "TEACH_BACK": { "mode": "TEACH_BACK", "elements": [], "appState": { "viewBackgroundColor": "#FAF6EE", "gridSize": 20, "theme": "light" }, "qaBoxes": [], "transcript": [], "lastTopicIndex": 0, "lastStepIndex": 0, "examReadinessScore": null, "lastGrade": null, "updatedAt": null }
    },
    "meta": null
  }
  ```
- **Success `200` — Cached Plan Ready (`GetExcalidrawReadyResponse`):**
  ```json
  {
    "status": "ready",
    "cached": true,
    "plan": { "...ExcalidrawTeachingPlan..." },
    "compiled": {
      "elements": [ "...CompiledExcalidrawElement[]..." ],
      "topics": [ "...CompiledTopicLayout[]..." ],
      "totalBounds": { "x": 0, "y": 60, "width": 1360, "height": 1840 }
    },
    "sessions": {
      "LIVE_TUTOR": { "...SerializedExcalidrawSession..." },
      "GUIDED_CHECK": { "...SerializedExcalidrawSession..." },
      "TEACH_BACK": { "...SerializedExcalidrawSession..." }
    },
    "meta": {
      "cached": true,
      "schemaVersion": "1.0",
      "promptVersion": "excalidraw_plan_v1",
      "modelUsed": "gemini-3.5-flash-lite",
      "providerUsed": "gemini",
      "sourceSlideCount": 24,
      "skippedSlideNumbers": [1, 2, 24],
      "topicCount": 4,
      "updatedAt": "2026-11-25T20:30:00.000Z"
    }
  }
  ```
- **Errors:** `401 UNAUTHORIZED`, `404 NOT_FOUND`.

---

### 5.2 `POST /api/v1/lectures/[id]/excalidraw/plan`

Generates (or returns cached) `ExcalidrawPlan` + deterministically compiled `CompiledExcalidrawBundle`.

- **Request Body (`GenerateExcalidrawPlanRequest`, optional JSON — empty body treated as `{ forceRegenerate: false }`):**
  ```json
  {
    "forceRegenerate": false
  }
  ```
- **Preconditions & Guarantees:**
  1. Lecture must exist and belong to `user.userId` (`404 NOT_FOUND`).
  2. `lecture.processingStatus === "ready"`, else throw `409 LECTURE_NOT_READY`.
  3. If `!forceRegenerate` and a cached `ExcalidrawPlan` exists with matching `promptVersion`, return `200` with `cached: true` (`$0` LLM spend).
  4. Maintain an in-flight `Map<string, Promise<...>>` per `lectureId` so concurrent requests share one LLM run.
  5. Pre-filter logistics & blank slides; if 0 study slides remain, short-circuit with `hasStudyContent: false, topics: []` (`modelUsed: "none"`, `providerUsed: "short_circuit"`).
  6. Run `AIHarness` (`task: "excalidraw_plan"`), enforce deterministic guards, compile the 3-column layout via `compileExcalidrawPlan(plan)`, upsert `ExcalidrawPlan`, and return `200` (`GenerateExcalidrawPlanResponse`).
- **Success `200` (`GenerateExcalidrawPlanResponse`):**
  Same shape as `GetExcalidrawReadyResponse`, with `cached: boolean` and `meta.latencyMs`.
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 NOT_FOUND`, `409 LECTURE_NOT_READY`, `502 AI_UPSTREAM_ERROR`.

---

### 5.3 `POST /api/v1/lectures/[id]/excalidraw/qa`

**Pause & Ask** during `LIVE_TUTOR`. Answers the student's question grounded strictly in the lecture's cached plan + active topic slides, and deterministically compiles a lavender `Q&A · Topic 0N` card + optional 1–3 mini-nodes + dashed connector arrow in Column 3 (`x = 1480`).

- **Request Body (`ExcalidrawQaRequest`):**
  ```json
  {
    "topicNumber": 2,
    "question": "Why does gamma need to be strictly less than 1 for infinite horizons?",
    "currentStepId": "t2_s2",
    "existingQaCount": 0,
    "existingQaBottomY": 0,
    "anchorNodeId": "t2_n3"
  }
  ```
- **Behavior:**
  1. Verify lecture ownership (`404 NOT_FOUND`) and load cached `ExcalidrawPlan` (`404 PLAN_NOT_FOUND` if missing).
  2. Verify `topicNumber` exists in the plan (`404 NOT_FOUND` if invalid).
  3. Run `AIHarness` (`task: "excalidraw_qa"`, `promptVersion: "excalidraw_qa_v1"`).
  4. Compile Col 3 lavender card + mini-nodes via `allocateQaMarginSlot(...)` (`customData.source = "ai_qa"`, `qaId`, `topicNumber`).
  5. Append the new `ExcalidrawQaEntry` to the user's `LIVE_TUTOR` `ExcalidrawSession.qaBoxesJson` (upsert if session does not exist yet).
- **Success `200` (`ExcalidrawQaResponse`):**
  ```json
  {
    "qaEntry": {
      "qaId": "qa_2_1732566600000",
      "topicNumber": 2,
      "question": "Why does gamma need to be strictly less than 1 for infinite horizons?",
      "spokenAnswer": "If gamma equals 1 in a continuing task, the sum of future rewards can diverge to infinity...",
      "ccLine": "If γ = 1 in an infinite horizon, Σ γ^k R_{t+k+1} can diverge — γ < 1 guarantees convergence.",
      "elements": [ "...CompiledExcalidrawElement[] (all in Col 3 x=1480..1920 + dashed arrow)..." ],
      "marginBounds": { "x": 1480, "y": 540, "width": 440, "height": 260 },
      "createdAt": "2026-11-25T20:35:00.000Z"
    },
    "spokenAnswer": "If gamma equals 1 in a continuing task, the sum of future rewards can diverge to infinity...",
    "ccLine": "If γ = 1 in an infinite horizon, Σ γ^k R_{t+k+1} can diverge — γ < 1 guarantees convergence.",
    "elements": [ "...CompiledExcalidrawElement[]..." ],
    "marginBounds": { "x": 1480, "y": 540, "width": 440, "height": 260 },
    "meta": {
      "modelUsed": "gemini-3.5-flash-lite",
      "providerUsed": "gemini",
      "latencyMs": 940
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 NOT_FOUND`, `404 PLAN_NOT_FOUND`, `502 AI_UPSTREAM_ERROR`.

---

### 5.4 `POST /api/v1/lectures/[id]/excalidraw/grade`

**Multimodal Vision Grader** for `GUIDED_CHECK` (Mode 2.2) and `TEACH_BACK` (Mode 2.3). Evaluates the student's exported Excalidraw PNG sketch + spoken/typed transcript against the topic's `keyCriteria`.

- **Request Body (`ExcalidrawGradeRequest`):**
  ```json
  {
    "mode": "GUIDED_CHECK",
    "topicNumber": 1,
    "boardPngBase64": "iVBORw0KGgoAAAANSUhEUgAA...",
    "transcript": "The agent sends action A_t to the environment, which returns next state S_{t+1} and reward R_{t+1}.",
    "elementSummary": [
      { "type": "rectangle", "text": "Agent" },
      { "type": "arrow", "text": "A_t" },
      { "type": "rectangle", "text": "Environment" }
    ]
  }
  ```
- **Validation & Zero-Spend Guard:**
  1. Strip optional `data:image/png;base64,` prefix if sent by client; reject PNG payloads exceeding `EXCALIDRAW_LIMITS.MAX_BOARD_PNG_BYTES` (`4 MB` decoded) with `400 VALIDATION_ERROR`.
  2. **Empty Submission Guard (`$0` tokens):** If `transcript.trim().length === 0` AND (!`boardPngBase64` OR (`elementSummary` is explicitly empty `[]`)), throw `new BadRequestError("Draw a quick sketch or tell 3almny your idea first!", "EMPTY_SUBMISSION")` (`400 EMPTY_SUBMISSION`).
  3. Load cached `ExcalidrawPlan` (`404 PLAN_NOT_FOUND` if missing) and locate `topicNumber` (`404 NOT_FOUND` if missing).
  4. Run multimodal `AIHarness` (`task: "excalidraw_grade"`, `promptVersion: "excalidraw_grade_v1"`, `images: boardPngBase64 ? [{ mimeType: "image/png", dataBase64 }] : undefined`).
  5. Enforce server-side thresholds:
     - `score` clamped to integer `0..100`
     - `passed = score >= EXCALIDRAW_LIMITS.GUIDED_CHECK_PASS_SCORE` (`70`)
     - `examReady = mode === "TEACH_BACK" ? score >= EXCALIDRAW_LIMITS.TEACH_BACK_EXAM_READY_SCORE : passed` (`75` for Teach Back)
     - `almyMood = passed ? "cheering" : "hint"`
  6. Persist `lastGradeJson` and `examReadinessScore` (updating max/latest score on `ExcalidrawSession` for `(lectureId, user.userId, mode)`).
- **Success `200` (`ExcalidrawGradeResponse`):**
  ```json
  {
    "grade": {
      "mode": "GUIDED_CHECK",
      "topicNumber": 1,
      "score": 88,
      "passed": true,
      "examReady": true,
      "strengths": [
        "Clear Agent -> Action -> Environment feedback loop",
        "Correctly labeled Sₜ₊₁ and Rₜ₊₁ returning to the agent"
      ],
      "missingLinks": [
        "Mention that the reward is delayed to step t+1"
      ],
      "gentleHint": "Add a tiny note on the return arrow showing Rₜ₊₁ arrives with the new state Sₜ₊₁.",
      "spokenFeedback": "Awesome sketch! You nailed the Agent-Environment loop and state transition — just note that R t plus 1 arrives alongside S t plus 1.",
      "almyMood": "cheering",
      "gradedAt": "2026-11-25T20:40:00.000Z"
    },
    "session": { "...SerializedExcalidrawSession..." },
    "meta": {
      "modelUsed": "gemini-3.5-flash-lite",
      "providerUsed": "gemini",
      "latencyMs": 1820
    }
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `400 EMPTY_SUBMISSION`, `401 UNAUTHORIZED`, `404 NOT_FOUND`, `404 PLAN_NOT_FOUND`, `502 AI_UPSTREAM_ERROR`.

---

### 5.5 `PUT /api/v1/lectures/[id]/excalidraw/session`

Debounced auto-save (~2s) of the student's Excalidraw board (`elements`, `appState`, `qaBoxes`, `transcript`, playback cursor) scoped strictly to `(lectureId, user.userId, mode)`.

- **Request Body (`SaveExcalidrawSessionRequest`):**
  ```json
  {
    "mode": "LIVE_TUTOR",
    "elements": [ "...CompiledExcalidrawElement[]..." ],
    "appState": { "viewBackgroundColor": "#FAF6EE", "scrollX": -120, "scrollY": -40, "zoom": { "value": 0.9 }, "gridSize": 20 },
    "qaBoxes": [ "...ExcalidrawQaEntry[]..." ],
    "transcript": [
      { "id": "tr_1", "role": "student", "text": "Why gamma < 1?", "timestamp": "2026-11-25T20:35:00.000Z" }
    ],
    "lastTopicIndex": 1,
    "lastStepIndex": 2
  }
  ```
- **Validation Rules:**
  - `mode` MUST be one of `"LIVE_TUTOR" | "GUIDED_CHECK" | "TEACH_BACK"`.
  - At least one mutable field (`elements`, `appState`, `qaBoxes`, `transcript`, `lastTopicIndex`, `lastStepIndex`) must be provided, else `400 VALIDATION_ERROR`.
  - Partial updates preserve omitted fields on existing session rows (and never wipe `examReadinessScore` or `lastGradeJson`).
- **Success `200` (`SaveExcalidrawSessionResponse`):**
  ```json
  {
    "saved": true,
    "session": { "...SerializedExcalidrawSession..." },
    "updatedAt": "2026-11-25T20:42:00.000Z"
  }
  ```
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 NOT_FOUND`.

---

## 6. Strict Disjoint File Ownership Map (Parallel Subagents)

**RULE:** ZERO files may be edited by both subagents.

### Locked by Stage 1 (READ-ONLY — DO NOT EDIT)
- [`package.json`](file:///home/mohamedhady/coding/AI_eduaction/package.json) & `package-lock.json`
- [`prisma/schema.prisma`](file:///home/mohamedhady/coding/AI_eduaction/prisma/schema.prisma)
- [`src/lib/db.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/db.ts)
- [`src/lib/excalidraw/types.ts`](file:///home/mohamedhady/coding/AI_eduaction/src/lib/excalidraw/types.ts)
- [`docs/implementation/ExcalidrawTutor/api-contract.md`](file:///home/mohamedhady/coding/AI_eduaction/docs/implementation/ExcalidrawTutor/api-contract.md)

### Backend Subagent Ownership (EXCLUSIVE)
1. `src/lib/ai/types.ts` (add `AiInlineImage` + `images?: AiInlineImage[]` + `excalidraw_plan` / `excalidraw_qa` / `excalidraw_grade` task names)
2. `src/lib/ai/routes.ts` (add routing & failover chains for the 3 FR-4 tasks)
3. `src/lib/ai/providers/gemini-free.ts` (multimodal `inlineData` parts support)
4. `src/lib/ai/providers/opencode-go.ts` (multimodal Google `inlineData` + OpenAI `image_url` parts support)
5. `src/lib/ai/harness.ts` (pass `images` through `AIHarness.run()`)
6. `src/lib/excalidraw/schema.ts` (Zod schemas for LLM outputs + all 5 API endpoints)
7. `src/lib/excalidraw/guards.ts` (deterministic guards, LaTeX-to-handwritten sanitizer, slide clamping, clutter cap)
8. `src/lib/excalidraw/layout.ts` (deterministic 3-column Layout Compiler for all 8 `VisualPattern`s + `allocateQaMarginSlot`)
9. `src/lib/excalidraw/prompts.ts` (prompts for `excalidraw_plan_v1`, `excalidraw_qa_v1`, `excalidraw_grade_v1`)
10. `src/lib/excalidraw/service.ts` (plan cache + concurrency guard, Q&A, multimodal Vision grader, session persistence)
11. `src/app/api/v1/lectures/[id]/excalidraw/route.ts` (`GET`)
12. `src/app/api/v1/lectures/[id]/excalidraw/plan/route.ts` (`POST`)
13. `src/app/api/v1/lectures/[id]/excalidraw/qa/route.ts` (`POST`)
14. `src/app/api/v1/lectures/[id]/excalidraw/grade/route.ts` (`POST`)
15. `src/app/api/v1/lectures/[id]/excalidraw/session/route.ts` (`PUT`)

### Frontend Subagent Ownership (EXCLUSIVE)
1. `src/lib/excalidraw/client.ts` (typed fetch client for all 5 `/api/v1/lectures/[id]/excalidraw*` endpoints + `ExcalidrawApiError`)
2. `src/lib/excalidraw/speech.ts` (browser Web Speech TTS + STT with deterministic mute/caption fallback)
3. `src/lib/demo/demo-excalidraw.ts` (pre-authored Demo Mode plans, compiled bundles, local Q&A & local grader for the 3 demo lectures)
4. `src/components/excalidraw/ExcalidrawCanvasInner.tsx` (`"use client"` real `@excalidraw/excalidraw` wrapper + `@excalidraw/excalidraw/index.css` import + PNG export helper)
5. `src/components/excalidraw/ExcalidrawCanvas.tsx` (`next/dynamic(..., { ssr: false })` wrapper)
6. `src/components/excalidraw/AlmyLiveTutorOverlay.tsx` (3almny Pixel Live Presenter stage dock + chalk-dust sparkles + `EXAM GOLD ★` badge)
7. `src/components/excalidraw/AlmyTutorPopup.tsx` (retro 8-bit comic pop-up windows: Mid-Lesson Brain Check, Pause & Ask, Grade Feedback / Exam Ready confetti)
8. `src/components/excalidraw/ExcalidrawCaptionBar.tsx` (YouTube-style `CC` bar + playback controls + voice/type bar)
9. `src/components/excalidraw/ExcalidrawStudio.tsx` (3-mode switcher, progressive reveal engine, Bird's-Eye Map, Topic Jump, Export `.excalidraw`, Reset modal, Expand Stage)
10. `src/app/lectures/[id]/page.tsx` (wire Tab 2 `2. Excalidraw Tutor` live alongside `Slides` and `1. Visual Lesson`)
