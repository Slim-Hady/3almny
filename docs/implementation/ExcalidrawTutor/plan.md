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

1. **Semantic LLM Plan + Deterministic Software Layout Compiler (Never LLM Coordinates)**
   - *Why:* LLMs hallucinate overlapping `(x, y)` coordinates and broken arrow bindings. Instead, the LLM outputs **teaching structure** (`topics → steps → visualPattern + nodes + edges + spokenLine`), and our pure TypeScript **Layout Compiler** calculates collision-free `(x, y, w, h)`, real Excalidraw `startBinding`/`endBinding`, text wrapping, and right-margin `Q&A` slots (`x = topicFrame.right + 120px`).
2. **Diagrams That Argue, Not Generic Box Grids**
   - Following `.agents/skills/excalidraw-diagram/SKILL.md`: each topic picks a **distinct visual pattern** matching the concept (`flow`, `fan_out`, `convergence`, `compare`, `timeline`, `tree`, `cycle`, `formula_breakdown`) with **free-floating labels** (`<30%` boxed text), 3almny Warm Paper `#FAF6EE` canvas, semantic fills, and concrete micro-examples/formulas.
3. **3almny Pixel Live Presenter on the "Video Explain" Stage**
   - *Yes—100% possible and `$0` tokens!* Because Live Tutor is a real-time playback engine over Excalidraw, an animated **`AlmyLiveTutorOverlay`** sits right on the whiteboard stage (collapsible), bobbing and chalk-pointing in sync with TTS `onboundary` word beats / silent `CC`, shifting moods (`explaining`, `listening`, `thinking`, `cheering`, `hint`), and opening a **Pause & Ask** bubble whenever clicked.
4. **Multimodal Extension to `AIHarness` (Single AI Boundary Preserved)**
   - Extend `ProviderCallRequest` & `HarnessRunOptions` with optional `images?: Array<{ mimeType; dataBase64 }>` so Mode 2.2 & 2.3 Vision grading (`excalidraw_grade`) passes through the exact same retry, failover, Zod validation, and `AiTelemetry` pipeline.
5. **Isolated Mode Persistence + 1-Click Export**
   - `ExcalidrawSession` is keyed by `@@unique([lectureId, userId, mode])` so `LIVE_TUTOR`, `GUIDED_CHECK`, and `TEACH_BACK` auto-save independently every ~2s (debounced) and export cleanly as `.excalidraw` JSON or PNG.

---

## 4. Quality & Token-Cost Protection (Test Before Heavy Spend)

Because full lecture planning and Vision grading consume tokens, **we test and lock quality in 4 cheap gates before running full lectures or flipping to paid models**:

1. **Gate 0 — `$0` Offline Layout & Schema Suite:** Unit-test Zod schemas, 8 visual patterns, arrow binding integrity, text wrapping, margin Q&A collision checks, and Excalidraw element invariants on synthetic & demo plans (`0` LLM calls).
2. **Gate 1 — `$0` Single-Topic Probe (`DEV_FREE_MODELS=true`):** Run a tiny 3-slide probe through `AIHarness` (`excalidraw_plan`, `excalidraw_qa`, `excalidraw_grade` with a sample canvas PNG) on free Gemini first to verify prompt clarity, token counts, compact JSON compliance, and Vision accuracy before touching a 29-slide PDF.
3. **Gate 2 — Cached Real-PDF Benchmark:** Generate **once** on Lecture 4, inspect rendered Excalidraw output visually, verify repeat opens hit DB cache (`$0`, `<50ms`), and check `AiTelemetry` latency & token footprint.
4. **Gate 3 — Live Browser QA (All 3 Modes):** Test playback, `CC`, TTS/mute fallback, 3almny presenter reactions, Pause & Ask margin placement, Guided Check sketch+voice/type grading, Teach It Back fresh board, and `.excalidraw` export.

---

## 5. `.env` Audit (Nothing New Needed!)

Checked against `.env.example` and `src/lib/ai/`:
- **Already present & sufficient:** `GEMINI_API_KEY`, `OPENCODE_API_KEY`, `DEV_FREE_MODELS="true"`, `DATABASE_URL`, `JWT_SECRET`, Cloudflare R2 vars.
- **Zero new API keys or paid services required:** TTS (`window.speechSynthesis`) and STT (`webkitSpeechRecognition` / `SpeechRecognition`) run free in the browser (`$0`) with automatic silent `CC` + Type-Instead-of-Mic fallback.
- **One quick pre-demo reminder (OpenCode Dashboard only):** Before flipping `DEV_FREE_MODELS="false"` for final demos, confirm **Global Region** is enabled in OpenCode Console (`Settings → Privacy → Regions`) so `go:deepseek-v4.1-flash` works cleanly for `<1.5s` Pause & Ask.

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
