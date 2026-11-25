# FR-3 Implementation Plan — Isometric 2.5D Visual Lesson (`03-visual-lesson`)

This is the master implementation plan for **FR-3: Isometric 2.5D Visual Lesson**, the flagship learning experience of **3almny**. It transforms any uploaded university lecture PDF into a living, interactive, step-by-step 2.5D animated lesson (inspired by *Algo Lab* and *Designed to Scale*) paired with 3almny's *Tactile Study Studio* aesthetic.

> **Companion Specs in This Folder:**
> - [backend-and-ai-harness.md](/home/mohamedhady/coding/AI_eduaction/docs/implementation/VisualLesson/backend-and-ai-harness.md) — Prisma schema, Central AI Harness (`src/lib/ai/`), Zod blueprint schemas, boundary invariants, chunking, and `/api/v1/` routes.
> - [frontend-25d-engine.md](/home/mohamedhady/coding/AI_eduaction/docs/implementation/VisualLesson/frontend-25d-engine.md) — Isometric 2.5D math, Motion (Framer Motion) morphing SVG engine, all 6 templates, Draw-to-Unlock checkpoints, Workspace UI, and Demo Mode blueprints.
> - [verification-plan.md](/home/mohamedhady/coding/AI_eduaction/docs/implementation/VisualLesson/verification-plan.md) — Unit tests, real-PDF validation (Adv. ML), edge-case matrix, and live browser QA checklist.

---

## 1. End-to-End Architecture

```mermaid
flowchart LR
    DB["PostgreSQL<br/>Lecture + Study Slides<br/>(Text, LaTeX, Diagrams)"] --> FLT["1. Pre-Filter<br/>Drop logistics & blank slides<br/>Merge incremental reveals"]
    FLT --> H["2. Central AIHarness<br/>(src/lib/ai/harness.ts)<br/>OpenCode Go / Gemini Free"]
    H --> INV["3. Zod + Domain Invariants<br/>Graph links, <=6 nodes,<br/>slide bounds, zero logistics"]
    INV -->|"Violation"| HEAL["1x Self-Heal Retry<br/>(Exact Remediation Hint)"]
    HEAL --> INV
    INV -->|"1 broken module"| FB["Downgrade ONLY that<br/>module to flashcard_deck"]
    INV -->|"Valid"| CACHE["4. PostgreSQL Cache<br/>VisualLesson table<br/>($0 repeat opens)"]
    FB --> CACHE
    CACHE --> UI["5. Lecture Workspace (Tab 1)<br/>Left Folder Tree + Center 2.5D Stage<br/>+ Right Synced Card + Bottom Timeline"]
    UI --> ENG["5 Animated 2.5D SVG Engines<br/>+ 1 Flip Flashcard Deck"]
    UI --> CHK["Draw-to-Unlock Checkpoints<br/>(Click Node / MCQ / Short Answer)"]
```

---

## 2. Core Design Decisions — What We Will Do and **Why**

| Decision | What We Will Build | Why This Is the Best Approach |
| :--- | :--- | :--- |
| **1. JSON Blueprints, Never Raw LLM SVG** | AI outputs a strict typed `VisualLessonBlueprint` JSON (`folders → modules → steps → sceneState`). React renders deterministic 2.5D SVG from that JSON. | LLMs frequently produce clipped coordinates, broken `<path>` syntax, overlapping labels, and static SVGs. Separating **pedagogical choreography (LLM)** from **2.5D geometry & animation (React + SVG)** guarantees zero broken visuals and silky 60fps morphing. |
| **2. Build the Central `AIHarness` Now** | Implement `src/lib/ai/harness.ts` + isolated provider adapters (`src/lib/ai/providers/opencode-go.ts`, `gemini-free.ts`) and route FR-3 (and all future FR-4–FR-7 calls) through it. | Enforces `AGENTS.md` Invariant #1 (**Single AI Boundary**). Gives every upcoming feature automatic DB caching, `AiTelemetry` logging, Zod + domain invariant enforcement, remediation self-healing, `DEV_FREE_MODELS` switching, and `429`/`5xx` failover without duplicating code. |
| **3. Verified Canonical OpenCode Go Protocols** | Route `gemini-4-argon` to `https://opencode.ai/inference/go/google/v1beta` (native Gemini protocol) and `deepseek-v4.1-flash` to `https://opencode.ai/inference/go/openai/v1/chat/completions`, sending mandatory `x-opencode-session: pdf_<lectureId>` and `User-Agent: 3almny/1.0`. | OpenCode Go rejects cross-protocol calls with `400 ModelProtocolUnsupported` and rejects missing session headers with `400 MissingSessionID`. Sending a stable per-PDF session ID also maximizes upstream prompt-cache affinity. |
| **4. Install `motion` (Framer Motion v12+)** | Install `motion` (imported via `"motion/react"` in Client Components) for React 19 + Next.js 15 compatibility. | Legacy `framer-motion` v11 causes React 19 peer dependency & type conflicts. `motion` natively supports React 19, `AnimatePresence`, `layoutId`, spring physics, normalized SVG `pathLength` (`0→1`), and `useReducedMotion`. |
| **5. True 2.5D Projection + Painter's Algorithm** | Build `src/lib/visual-lesson/iso-math.ts` with 2:1 isometric projection (`projectIso(x, y, z)`) and back-to-front sorting by `(x + y + z)`. | SVG has no native Z-buffer. A tiny 50-line projection + Painter's Algorithm layer guarantees every 3D cube, stacked plate, and comparison platform renders with authentic 3-face shading (`top`, `left`, `right`) and zero Z-fighting overlap bugs. |
| **6. One Persistent SVG Scene Per Module (True Morphing)** | Never unmount/remount the SVG on step change. Keep stable React `key={node.id}` and animate props (`x`, `y`, `z`, `scale`, `opacity`, `highlight`) across steps. | This is the exact secret behind *Algo Lab* and *Designed to Scale*: moving Step 1 → Step 2 smoothly drops new cubes in with spring physics, slides active stack plates outward, draws arrows via `pathLength`, and updates callouts in place. |
| **7. `getPointAtLength()` Packet Motion (Not CSS `offsetPath` or SMIL)** | Animate traveling data/signal packets along each arrow `<path>` using a Framer Motion `useMotionValue` + `SVGPathElement.getPointAtLength()` loop. | CSS `offsetPath` drifts when an `<svg viewBox>` scales responsively, and SMIL `<animateMotion>` is hard to pause/scrub cleanly from React state. `getPointAtLength()` stays pixel-locked inside any responsive viewBox AND pauses/replays/changes speed cleanly! |
| **8. Visualize First, Flashcards Second, Zero Logistics** | Pre-strip `slideCategory === "logistics"` & blank slides before the LLM sees them; instruct the model to prefer the 5 animated 2.5D engines and reserve `flashcard_deck` strictly for pure verbal definitions. | Students don't want 2.5D diagrams of "Office Hours" or boring walls of text. Pre-stripping logistics also saves 15–25% of input tokens and prevents prompt clutter. |
| **9. Hybrid Deterministic + AI Checkpoint Grading** | `click_node` and `multiple_choice` Draw-to-Unlock checkpoints grade instantaneously on the server (`0ms`, `$0`, 100% deterministic); `short_answer` checkpoints grade via `AIHarness` (`checkpoint_grade_v2`) with a strict neutral rubric (`>= 70/100`). Unlock a **"Show Solution & Continue"** safety button after 3 failed tries. | Breaks the *Illusion of Competence* without frustrating students on slow networks or trapping anyone behind a strict grader. |
| **10. Unified 3almny Pixel Loading & Zero Tech Jargon** | All generation and checkpoint loading uses `AlmyPixelDeskLoader`, `AlmyLoadingModal`, and `AlmyInlineLoader` with warm student-friendly sentences. | Enforces `AGENTS.md` Invariant #7 and keeps the UI playful, cohesive, and free of backend/AI implementation jargon. |

---

## 3. Environment Variables (`.env`) Audit

Good news: **all required `.env` keys are already present and populated in your local `.env`!** You do **not** need to add any new secrets to start implementing.

| Variable | Current Status in `.env` | Used For in FR-3 | Action Needed |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | **Already set** | Dev Free Mode (`DEV_FREE_MODELS=true`) + automatic fallback if OpenCode Go hits rate limits | None |
| `OPENCODE_API_KEY` | **Already set** | Production/Demo Mode (`gemini-4-argon` for 2.5D spatial blueprint + `deepseek-v4.1-flash` for fast checkpoint grading) | None *(just verify DeepSeek Global Region is enabled in OpenCode Console → Settings → Privacy → Regions when using `DEV_FREE_MODELS=false`)* |
| `DEV_FREE_MODELS` | **Already set (`true`)** | When `true`, routes all AI tasks to free Gemini (`gemini-2.5-flash` / `gemini-2.5-flash-lite`) so dev & testing spend **`$0`** of your OpenCode Go allowance. Flip to `false` for full `gemini-4-argon` quality during demos. | Keep `true` while building; flip to `false` when testing final demo quality |
| `DATABASE_URL` | **Already set** | PostgreSQL caching (`VisualLesson` & `VisualLessonProgress`) + `AiTelemetry` | None |

**Optional overrides (not required — sensible defaults built in):**
- `GEMINI_VISUAL_MODEL` (default: `gemini-2.5-flash`)
- `OPENCODE_VISUAL_MODEL` (default: `gemini-4-argon`)
- `OPENCODE_GRADER_MODEL` (default: `deepseek-v4.1-flash`)

---

## 4. Phased Implementation Roadmap

We will implement FR-3 in **5 clean, verifiable phases** (each ending in `npm run typecheck` + targeted tests):

### Phase 3A — Foundation: Dependency, Prisma Models & Central AI Harness
- Install `motion` (`npm install motion`).
- Add `VisualLesson` and `VisualLessonProgress` models to `prisma/schema.prisma` and push/generate Prisma Client.
- Build the central **AI Harness** (`src/lib/ai/harness.ts`, `src/lib/ai/providers/opencode-go.ts`, `src/lib/ai/providers/gemini-free.ts`, `src/lib/ai/routes.ts`, `src/lib/ai/telemetry.ts`).
- Wire `DEV_FREE_MODELS` switching, `x-opencode-session` sticky header, `429`/`5xx` failover, Zod parsing, and 1x remediation-injected self-healing retry.

### Phase 3B — Visual Lesson Domain, Prompts, Guards & Versioned API
- Create `src/lib/visual-lesson/schema.ts` (strict Zod schema for `VisualLessonBlueprint` v1.2 + all 6 engine payloads).
- Create `src/lib/visual-lesson/guards.ts` (all 5 boundary invariants + automatic per-module downgrade to `flashcard_deck` + long-lecture chunking for > 35 study slides).
- Create `src/lib/visual-lesson/prompts.ts` (`visual_lesson_v2` Director prompt + `checkpoint_grade_v2` neutral grader prompt).
- Create `src/lib/visual-lesson/service.ts` (end-to-end generator + DB cache read/write + checkpoint evaluator).
- Implement `/api/v1/lectures/[id]/visual-lesson`, `/api/v1/lectures/[id]/visual-lesson/checkpoint`, and `/api/v1/lectures/[id]/visual-lesson/progress` using `withErrorHandler` + `requireAuth()`.
- Update `src/lib/lectures/client.ts` with typed visual-lesson client helpers.

### Phase 3C — 2.5D Isometric Math & Morphing SVG Engines
- Build `src/lib/visual-lesson/iso-math.ts` (2:1 isometric projection, Painter's Algorithm sort, responsive auto-fit viewBox calculation, cubic Bezier arrow builder).
- Build `src/components/visual-lesson/IsoPrimitives.tsx` (`IsoGridBackground`, `IsoCube`, `IsoPlate`, `IsoPlatform`, `IsoArrow` with `pathLength` + `getPointAtLength()` animated packets, `IsoCalloutPill`, diagonal coral/ochre SVG hatch `<defs>`).
- Build the **6 Interactive Engines**:
  1. `IsometricFlowEngine.tsx` (`isometric_flow`)
  2. `IsometricMemoryEngine.tsx` (`isometric_memory`)
  3. `IsometricStackEngine.tsx` (`isometric_stack`)
  4. `IsometricCompareEngine.tsx` (`isometric_compare`)
  5. `MathIntuitionEngine.tsx` (`math_intuition` — clickable KaTeX equation anatomy + 2.5D geometric plot)
  6. `FlashcardDeckEngine.tsx` (`flashcard_deck` — 3D flip cards + `Got It` / `Review Again` active recall)

### Phase 3D — Visual Lesson Workspace UI, Checkpoints, 3almny & Demo Blueprints
- Build the complete **Tab 1 (`1. Visual Lesson`)** studio in `src/components/visual-lesson/VisualLessonStudio.tsx`:
  - Collapsible left **Topic Folder Tree** (`TopicFolderSidebar.tsx`, auto-flattening when `isFlatSingleModule === true`).
  - Center **2.5D Isometric Stage** + interactive click-to-inspect & click-to-unlock nodes.
  - Right **Synchronized Explanation & Code/State Card** (`StepDetailPanel.tsx`) with KaTeX math rendering + "Peek Original Slide" modal/drawer using `AlmySlideImage`.
  - Bottom **Playback & Timeline Bar** (`LessonPlaybackBar.tsx`: `Play`/`Pause`, `Replay`, speed control, clickable step timeline, keyboard shortcuts `←`/`→`/`Space`/`R`).
  - **Draw-to-Unlock Checkpoint Panel** (`CheckpointOverlay.tsx`: `click_node`, `multiple_choice`, `short_answer`, neutral feedback, 3-attempt `"Show Solution & Continue"` safety valve).
  - **Interactive 3almny Companion** reactions + `AlmyPixelDeskLoader` / `AlmyLoadingModal` during generation.
- Wire Tab 1 into [src/app/lectures/[id]/page.tsx](/home/mohamedhady/coding/AI_eduaction/src/app/lectures/[id]/page.tsx) (making `1. Visual Lesson` live alongside `Extracted Slides`).
- Add full pre-authored interactive `VisualLessonBlueprint` objects for the 3 Demo Mode lectures (`Memory & Pointers`, `TCP Handshake`, `Gradient Descent`) so Demo Guests can test all 6 engines immediately.

### Phase 3E — Testing, Real-PDF Stress Test & Documentation Sync
- Run unit tests for `iso-math.ts`, blueprint Zod schema, and boundary guards.
- Generate & inspect a real Visual Lesson from your uploaded **Lecture 4 (Adv. ML)** PDF (`29 slides` with RL diagrams, Markov formulas, Episodic vs Continuing comparisons).
- Run live browser QA (desktop + mobile) covering playback, morphing animations, flashcards, checkpoints, caching (`$0` instant reload), and zero console errors.
- Write final implementation/verification logs in `docs/implementation/VisualLesson/`.
