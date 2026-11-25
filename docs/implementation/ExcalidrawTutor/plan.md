# FR-4 (`04-excalidraw-tutor`) — Master Implementation Plan

> **Status:** Planned (Ready for Pre-Flight Prompt/Harness Testing & Phased Implementation)  
> **Feature:** Real Interactive Excalidraw Whiteboard Tutor across **3 Modes** (`2.1 Live Tutor`, `2.2 Guided Check`, `2.3 Teach It Back`) + **3almny Pixel Live Presenter**  
> **Source Specs:** [04-excalidraw-tutor decisions](../../decision/04-excalidraw-tutor/1-how-it-works.md) · [req.md (FR-4)](../../requirements/req.md) · [theme.md](../../theme/theme.md)

---

## 1. Product Vision & The 3 Modes

FR-4 embeds a **real `@excalidraw/excalidraw` whiteboard** inside the lecture workspace (scoped strictly to one `lectureId`) so students can watch a live chalkboard explanation, pause to ask questions, practice with guidance, or prove exam mastery by teaching the concept back on a fresh board:

| Mode | Student Experience | Board State | AI Call & Cost |
| :--- | :--- | :--- | :--- |
| **2.1 Live Tutor** *(Default)* | 3almny draws the lecture **topic-by-topic, step-by-step** in real time with voice (Web Speech TTS) + live YouTube-style **`CC`**, auto-panning camera, and **Pause & Ask** (answers spawn a lavender `Q&A · Topic 0N` side-note in the right margin—never overwriting the main board). | Numbered topic frames (`01 · Topic Name`, `02 · ...`), editable by student, auto-saved per lecture. | 1 cached `excalidraw_plan` per lecture (**$0** on repeat opens) + fast `excalidraw_qa` only when student asks. |
| **2.2 Guided Check** | 3almny asks a focused concept challenge; student **sketches directly on the board** and **speaks (`Hold to Speak`) or types** their reasoning. 3almny grades the combined **board PNG + transcript**, highlights strengths/gaps, and offers a gentle hint or unlocks next topic. | Persistent Guided Check board (or starts from active topic frame) with live voice-to-note text drop. | 1 multimodal Vision `excalidraw_grade` call per submission. |
| **2.3 Teach It Back** | **Fresh blank canvas** ("Now teach me Topic 02 as if I missed class!"). Student draws from scratch + speaks/types. 3almny evaluates conceptual accuracy, missing links, and awards an **Exam Readiness Score (`0–100`)** + actionable coaching notes. | Isolated clean board (`mode: "TEACH_BACK"`) so Live Tutor notes stay untouched. | 1 multimodal Vision `excalidraw_grade` call per submission. |

---

## 2. Architecture Overview

```mermaid
flowchart LR
  UI["ExcalidrawStudio (React 19 + @excalidraw/excalidraw)"]
  PRES["AlmyLiveTutorOverlay\n(3almny Pixel Presenter + CC + TTS/STT)"]
  COMP["Deterministic Layout Compiler\n& Margin Allocator (src/lib/excalidraw/layout.ts)"]
  API["/api/v1/lectures/[id]/excalidraw/*"]
  HRN["Central AIHarness (Multimodal)\nRouting · Failover · Zod · 1x Repair"]
  LLM["Gemini Free / OpenCode Go SSE\n(Plan · Fast Q&A · Vision Grader)"]
  DB[("PostgreSQL\nExcalidrawPlan (cached)\nExcalidrawSession (per mode)")]

  UI <--> PRES
  UI -->|"GET / POST / PUT"| API
  API <-->|"Cache Hit ($0) / Auto-Save"| DB
  API --> COMP
  API --> HRN
  HRN --> LLM
```

---

## 3. Key Design Decisions (And Why)

1. **Super-Organized 3-Column Master Whiteboard Grid (Zero Chaos, Never LLM Coordinates)**
   - *Why:* LLMs hallucinate overlapping `(x, y)` coordinates and messy wall-of-boxes boards. Instead, the LLM outputs compact **teaching structure** (`topics → steps → visualPattern + nodes + edges + spokenLine + quickPopCheck`), and our deterministic TypeScript **Layout Compiler** builds an ultra-organized 3-column board:
     - **Col 1 — Left Chapter Index Spine (`x: 0..140`):** Numbered chapter badges (`01`, `02`, `03`...) + slide pills linked by a vertical rail (instant Bird's-Eye Map when zoomed out).
     - **Col 2 — Main Teaching Lane (`x: 180..1360`, fixed `1180px`):** Cleanly framed Topic Section Containers (`72px` inner padding, `220px` gap between topics, `≥ 96px` horizontal / `72px` vertical clearance between shapes), max `5–6` main nodes, `<30%` boxed text (`Virgil` free-floating labels), dark `#232326` formula/code blocks, and a bottom **Key Takeaway Strip**.
     - **Col 3 — Right Margin Q&A Lane (`x: 1480..1920`):** Strictly reserved for lavender `Q&A · Topic 0N` cards (`+120px` clear gutter + `40px` vertical stack + dashed connector arrow)—never colliding with the main drawing.
2. **Diagrams That Argue, Not Generic Box Grids**
   - Following `.agents/skills/excalidraw-diagram/SKILL.md`: each topic uses a **distinct visual pattern** matching the concept (`flow`, `fan_out`, `convergence`, `compare`, `timeline`, `tree`, `cycle`, `formula_breakdown`) with 3-tier typography and concrete examples/formulas.
3. **Super-Creative 3almny Pixel Live Presenter & Interactive Pop-Up Windows (`$0` Extra Tokens)**
   - **Yes — 100% possible, interactive, and `$0` extra AI tokens!** Because Live Tutor is a live playback engine over `@excalidraw/excalidraw`, **3almny Pixel** appears right on stage (`AlmyLiveTutorOverlay`) with a glowing coral stylus, speech-synced chalk bobbing, pixel chalk-dust sparkles when nodes draw, an **`EXAM GOLD ★`** sign for key formulas, pixel confetti on passing checks, and **Retro 8-Bit Comic Pop-Up Windows (`AlmyTutorPopup`)**:
     - **Mid-Lesson Brain-Check Pop-Ups:** At key turning points between topics, 3almny hops up with a `!` pixel alert and pops open a tactile comic window with a quick 1-tap intuition check (`[A]` / `[B]`), `💡 Got it!`, `🔁 Replay`, or `🎤 Ask 3almny`.
     - **Hand-Raise Pause & Ask Theater:** Clicking 3almny (or `Space`) pauses narration, flashes a pixel lightbulb, opens the interactive Mic/Type ask window, and drops the answer neatly into Column 3 (`Q&A · Topic 0N`).
4. **Multimodal Extension to `AIHarness` (Single AI Boundary Preserved)**
   - Extend `ProviderCallRequest` & `HarnessRunOptions` with optional `images?: Array<{ mimeType; dataBase64 }>` so Mode 2.2 & 2.3 Vision grading (`excalidraw_grade`) passes through the exact same retry, failover, Zod validation, and `AiTelemetry` pipeline.
5. **Isolated Mode Persistence + 1-Click Export**
   - `ExcalidrawSession` is keyed by `@@unique([lectureId, userId, mode])` so `LIVE_TUTOR`, `GUIDED_CHECK`, and `TEACH_BACK` auto-save independently every ~2s (debounced) and export cleanly as `.excalidraw` JSON or PNG.

---

## 4. Quality & Token-Cost Protection (Test Before Heavy Spend)

Because full lecture planning and Vision grading consume tokens, **we test and lock quality in 4 cheap gates before running full lectures or flipping to paid models**:

1. **Gate 0 — `$0` Offline Layout & Schema Suite:** Unit-test Zod schemas, 3-column grid bounds, minimum clearances (`96px/72px`), all 8 visual patterns, arrow binding integrity, text wrapping, and margin Q&A collision checks on synthetic & demo plans (`0` LLM calls).
2. **Gate 1 — `$0` Single-Topic Probe (`DEV_FREE_MODELS=true`):** Run a tiny 3-slide probe through `AIHarness` (`excalidraw_plan`, `excalidraw_qa`, `excalidraw_grade` with sample canvas PNGs) on free Gemini first to verify prompt clarity, token counts, compact JSON compliance, and Vision accuracy before touching a 29-slide PDF.
3. **Gate 2 — Cached Real-PDF Benchmark:** Generate **once** on Lecture 4, inspect rendered Excalidraw organization visually, verify repeat opens hit DB cache (`$0`, `<50ms`), and check `AiTelemetry` latency & token footprint.
4. **Gate 3 — Live Browser QA (All 3 Modes + Pop-Ups):** Test playback, `CC`, TTS/mute fallback, 3almny live presenter + creative pop-up windows, Pause & Ask margin placement, Guided Check sketch+voice/type grading, Teach It Back fresh board, Bird's-Eye Map zoom, and `.excalidraw` export.

---

## 5. Exact `.env` Setup & Where to Get Everything

**Zero new API keys or paid services are required.** Your existing `.env` already has the only 3 AI lines FR-4 reads:

```env
# 1. Google Gemini Free API (free dev testing + Vision fallback)
# Get it free (no credit card): https://aistudio.google.com/apikey
GEMINI_API_KEY="your-gemini-key"

# 2. OpenCode Go API Key (Gemini 4 Argon + DeepSeek V4.1 Flash)
# Get it at: https://opencode.ai (OpenCode Go dashboard -> API Keys)
OPENCODE_API_KEY="oc_sk_your-opencode-key"

# 3. Routing switch:
# "true"  = Free Gemini first during dev & prompt testing ($0)
# "false" = OpenCode Go primary for final demos / production
DEV_FREE_MODELS="true"
```

- **Voice TTS & STT (`$0` — Nothing to add to `.env`!):** Uses the free built-in Browser Web Speech API (`window.speechSynthesis` + `SpeechRecognition`), already included in Chrome, Edge, Safari, and Chromium. If muted or unsupported, it falls back automatically to timed YouTube-style `CC` captions + Type-Instead-of-Mic input.
- **One-Time OpenCode Console Toggle (needed before setting `DEV_FREE_MODELS="false"`):** Go to [opencode.ai](https://opencode.ai) → **Settings → Privacy → Regions** → enable **Global** so `go:deepseek-v4.1-flash` responds in `<1.5s` for Pause & Ask.

---

## 6. Phased Implementation Roadmap

1. **Phase 4A — Prompt Audit, API Contract & Harness Multimodal Upgrade:** Review prompts, lock `api-contract.md`, add `images[]` to `AIHarness`, add 3 routes in `routes.ts`, add Prisma models + migration, install `@excalidraw/excalidraw`.
2. **Phase 4B — Parallel Backend + Frontend Build:**
   - *Backend:* Layout Compiler + Margin Allocator, Zod schemas & guards, service layer (plan cache, Q&A, Vision grader, session save), and `/api/v1/lectures/[id]/excalidraw/*` endpoints.
   - *Frontend:* Dynamic Excalidraw canvas wrapper, progressive draw + camera pan engine, YouTube `CC` + TTS/STT/type bar, **3almny Pixel Live Presenter**, 3 mode controllers, Demo Mode boards, and `.excalidraw` export.
3. **Phase 4C — Pre-Spend Gate Tests & Live Browser QA:** Run Gates 0 → 3 sequentially (never batched) and fix any visual/prompt edge cases.
4. **Phase 4D — Implementation Docs & Polish:** Write final implementation & verification reports in this folder.

---

## 7. Companion Planning Documents

- [Backend, Multimodal AI Harness & API Contract](./backend-and-ai-harness.md)
- [Frontend Excalidraw Studio & 3almny Live Presenter](./frontend-whiteboard-and-3almny.md)
- [Pre-Spend Verification & Quality Gates](./verification-plan.md)
