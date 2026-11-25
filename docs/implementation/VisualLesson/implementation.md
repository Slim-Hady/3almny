# FR-3 (`03-visual-lesson`) — Implementation Overview & Architecture

> **Status:** Implemented, Verified (Backend + Live Real-PDF + Browser UI/UX QA), Ready for Production  
> **Schema Version:** `1.2` | **Prompt Version:** `visual_lesson_v2` / `visual_lesson_chunk_v2` / `checkpoint_grade_v2`

---

## 1. Purpose & Product Vision

FR-3 transforms any uploaded university PDF lecture (already parsed into per-slide text, LaTeX equations, Markdown tables, and visual diagram descriptions during FR-2 ingestion) into an **interactive 2.5D Isometric Visual Lesson Studio** with:

- **Progressive Morphing 2.5D Stages** (inspired by *Algo Lab* and *Designed to Scale*): one persistent isometric scene per module that smoothly lifts active blocks, draws animated arrows, streams labeled data packets, updates live metric chips, and highlights pseudocode lines step-by-step.
- **Visualize First, Flashcards Second**: 5 bespoke animated 2.5D engines (`isometric_flow`, `isometric_memory`, `isometric_stack`, `isometric_compare`, `math_intuition`) plus an Active-Recall `flashcard_deck` engine for pure verbal definitions and axioms.
- **Draw-to-Unlock Active Checkpoints**: inline `click_node` (click directly on the 2.5D diagram), `multiple_choice`, and AI-graded `short_answer` checkpoints with a deterministic **3-attempt safety valve** (`Show Solution & Continue`) so students are never permanently trapped.
- **Zero-Wait Demo Mode**: 3 rich pre-authored blueprints (`CS201: Pointers & Memory`, `CS304: TCP Handshake & Routing`, `MATH210: Gradient Descent`) running 100% locally with zero API calls and zero auth required.

---

## 2. Multi-Stage Engineering Approach

To eliminate integration drift between backend, frontend, prompts, and QA, FR-3 was delivered through a strict 5-stage contract-first workflow:

1. **Stage 1 — Prompt & Blueprint Quality Review** ([prompts-spec.md](./prompts-spec.md)): Audited and upgraded the system/user/chunk/remediation/grader prompts to enforce progressive outlining (`_outline`), coordinate layout guides per engine, anti-slop style rules, gold morphing examples, and strict JSON schema alignment.
2. **Stage 2 — Locked API & TypeScript Contract** ([api-contract.md](./api-contract.md), [types.ts](../../../src/lib/visual-lesson/types.ts)): Defined exact request/response DTOs, error codes, `VisualLessonBlueprint` v1.2, and `SerializedVisualLessonProgress` so backend and frontend could be built in parallel against one source of truth.
3. **Stage 3 — Parallel Backend + 2.5D Frontend Build**:
   - **Backend Track:** Prisma models, Central AI Harness (`src/lib/ai/*`), Zod schema, 9 Deterministic Guards, chunked orchestration service, and 3 REST endpoints.
   - **Frontend Track:** Isometric geometry math (`iso-math.ts`), Motion morphing primitives (`IsoPrimitives.tsx`), 6 visual engines, 4-region `VisualLessonStudio`, Demo Mode blueprints, and unified 3almny pixel loading states.
4. **Stage 4 — Dual QA Track (Browser UI/UX + Sequential Backend Verification)**:
   - Live browser testing across Desktop (`1440×900`) and Mobile (`390×844`) covering all 6 engines, all 3 checkpoint types, KaTeX math rendering, layout bounds, and console hygiene.
   - Sequential backend verification (`test-1-iso-math.ts`, `test-2-schema-and-guards.ts`, `test-3-api-and-real-pdf.ts`) against PostgreSQL and a real 29-slide university PDF (**Lecture 4: Adv. ML**).
5. **Stage 5 — Polish & Implementation Documentation**: Applied Browser QA polish fixes and documented the final system across this folder.

---

## 3. End-to-End Architecture

```mermaid
flowchart LR
  UI["VisualLessonStudio (React 19 + Motion)"]
  API["/api/v1/lectures/[id]/visual-lesson/*"]
  SVC["visual-lesson/service.ts\n(Cache + Concurrency + Chunking)"]
  GRD["visual-lesson/guards.ts\n(Pre-filter + 9 Guards + Stitch)"]
  HRN["AIHarness (src/lib/ai/harness.ts)\n(Routing + Failover + Zod + 1x Repair)"]
  SSE["Providers\nGemini Free / OpenCode Go SSE"]
  DB[("PostgreSQL\nVisualLesson\nVisualLessonProgress\nAiTelemetry")]

  UI -->|"GET / POST / PATCH"| API
  API --> SVC
  SVC <-->|"Cache Hit ($0) / Persist"| DB
  SVC --> GRD
  SVC --> HRN
  HRN --> SSE
  HRN -->|"Non-blocking Telemetry"| DB
```

---

## 4. Key Engineering Decisions & Real-World Fixes

During live testing on the real 29-slide **Lecture 4 (Adv. ML)** deck, several real-world systems issues surfaced and were solved cleanly:

1. **OpenCode Go SSE Streaming (`opencode-go.ts` + `ipv4-https.ts`)**
   - *Problem:* Non-streaming `:generateContent` and `/chat/completions` calls buffer the entire multi-kilobyte JSON response on the gateway before sending byte 1, hitting upstream proxy / socket idle timeouts (`ETIMEDOUT`) on dense university slide decks.
   - *Solution:* Switched both OpenCode Go adapters to **SSE streaming** (`:streamGenerateContent?alt=sse` for Google, `stream: true` for OpenAI) with `Accept: text/event-stream`, per-chunk socket idle timeout (`45s`), and a hard wall-clock `totalTimeoutMs` (`150s`) in [`ipv4HttpsRequest`](../../../src/lib/http/ipv4-https.ts). Streaming begins in 2–9 seconds and delivers complete blueprints reliably with zero timeouts.
2. **Compact Minified JSON Prompt Directive (`prompts.ts`)**
   - *Problem:* Pretty-printed JSON with 2-space indentation and repeated empty arrays/nulls inflated output tokens by ~40%.
   - *Solution:* Added a compact single-line JSON directive (while Zod defaults handle omitted optional arrays/nulls), cutting generation time nearly in half without losing visual or pedagogical richness.
3. **Failover Priority & Schema-Failure Candidate Rotation (`routes.ts` + `harness.ts`)**
   - *Problem:* In `DEV_FREE_MODELS=true` mode, when `gemini-2.5-flash` hit HTTP `429`, falling back to `gemini-2.5-flash-lite` on `visual_lesson` produced truncated/invalid nested 2.5D JSON (`ZOD_VALIDATION_FAILED`) because the lite model lacks capacity for large spatial schemas.
   - *Solution:* Routed `visual_lesson` failover in dev mode as `gemini:gemini-2.5-flash` → `go:gemini-4-argon` → `go:deepseek-v4.1-flash` → `gemini:gemini-2.5-flash-lite`, reserving `flash-lite` primarily for fast `checkpoint_grade` calls. In `AIHarness.run`, if Attempt 1 fails Zod/JSON parsing, the failing candidate is rotated to the back of the list for Attempt 2 remediation so a stronger fallback takes over automatically.
4. **HMR Stale Prisma Singleton Guard (`src/lib/db.ts`)**
   - *Problem:* During `next dev` after adding new Prisma models (`VisualLesson`, `VisualLessonProgress`), `globalThis.prisma` retained an old client instance missing the new model delegates.
   - *Solution:* Added `hasCurrentDelegates()` validation in `src/lib/db.ts` before reusing `globalForPrisma.prisma`.
5. **Safe In-Flight Concurrency Cleanup (`service.ts`)**
   - *Problem:* Calling `promise.finally(...)` without attaching a `.catch` created a derived rejected promise (`unhandledRejection`) whenever upstream generation threw.
   - *Solution:* Replaced with `try { savedLesson = await generationPromise; } finally { ... }` so errors propagate cleanly to the HTTP handler with zero unhandled rejections.
6. **Frontend Inline Code Pill Support & A11y Polish**
   - Upgraded [`RichMathText`](../../../src/components/math/MathRenderer.tsx) to render inline `` `code` `` spans as styled monospace pills alongside KaTeX math and bold emphasis, neutralized `click_node` helper copy for both blocks and curve milestones, and added `aria-pressed` to interactive math symbol chips.
7. **Slides-First Flow, React 19 Strict Mode Fix & Non-Blocking Session ([page.tsx](../../../src/app/lectures/[id]/page.tsx), [VisualLessonStudio.tsx](../../../src/components/visual-lesson/VisualLessonStudio.tsx), [AlmyPixelLoader.tsx](../../../src/components/mascot/AlmyPixelLoader.tsx))**
   - *Problem:* React 19 Strict Mode double-invoked `useEffect` in `VisualLessonStudio` while an `initStartedRef` guard skipped mount #2 after cleanup cancelled mount #1, leaving `"Opening your visual lesson..."` stuck indefinitely. Opening a real lecture also jumped directly into Visual Lesson without user opt-in.
   - *Solution:* Defaulted real lectures to the **Slides** tab first, lifted the Strict-Mode-safe Visual Lesson session check & generation promise to `LectureWorkspacePage`, added the reusable 3almny pixel confirmation modal (`AlmyConfirmModal`) before generating/rebuilding a Visual Lesson or re-scanning slides, kept generation non-blocking across tab switches with live `Building...` / `Ready` tab badges, and preserved studio state when switching back and forth between Slides and Visual Lesson.
8. **Fast Multimodal Vision OCR Failover ([ocr-slide.ts](../../../src/lib/ai/ocr-slide.ts))**
   - *Problem:* When Gemini Free daily quota returned HTTP `429`, re-scanning slides slept up to 36s per batch across 3 retry rounds and fell back to a legacy OpenCode text URL.
   - *Solution:* Upgraded `callOpenCodeVisionFallback` to canonical OpenCode Go Google v1beta multimodal SSE (`gemini-4-argon`) and reduced Gemini retry rounds to 1 fast pass whenever OpenCode fallback is configured.
9. **Isometric 2.5D Clarity, Collision-Free Layout & Expand Stage Toggle ([iso-math.ts](../../../src/lib/visual-lesson/iso-math.ts), [IsoPrimitives.tsx](../../../src/components/visual-lesson/IsoPrimitives.tsx), [VisualLessonStudio.tsx](../../../src/components/visual-lesson/VisualLessonStudio.tsx))**
   - *Problem:* Dense multi-node 2.5D diagrams (e.g., MDP loops with badges, callouts, and raw `S_{t+1}` subscripts) caused overlapping callouts, cramped blocks, and arrows cutting across top-face labels.
   - *Solution:* Upgraded the stage to `960×600` with larger bold primitives (`cubeSize: 54–70px`, `15–16px` top-face text), added deterministic `relaxIsoPositions()` node repulsion, a 12-position collision-free `resolveCalloutPlacements()` solver, `formatIsoMathText()` Unicode subscript/Greek formatting (`S_{t+1}` → `Sₜ₊₁`), diamond-perimeter arrow trimming with bidirectional arc separation, adaptive sizing per engine, and a 1-click **`Expand Stage / Split View`** toggle in a wider `max-w-[1560px]` studio.

---

## 5. Related Documentation

- [Backend & Central AI Harness](./backend.md)
- [Frontend 2.5D Isometric Engine & Studio](./frontend.md)
- [Verification & QA Report](./verification.md)
- [Locked API Contract](./api-contract.md)
- [Prompt & Blueprint Spec](./prompts-spec.md)
