# FR-4 (`04-excalidraw-tutor`) — Implementation Guide

This document summarizes how **Excalidraw Tutor** (all 3 modes, the deterministic 3-Column Master Whiteboard Compiler, the creative 3almny Pixel Live Presenter, and the multimodal `AIHarness` upgraded to Gemini 3.5 + Gemma 4) is built in **3almny**.

---

## 1. Architecture & File Map

| Layer | Files | Responsibility |
| :--- | :--- | :--- |
| **Database** | [`prisma/schema.prisma`](../../../prisma/schema.prisma), [`src/lib/db.ts`](../../../src/lib/db.ts) | `enum ExcalidrawMode`, `model ExcalidrawPlan` (`@unique lectureId` — `$0` repeat loads), `model ExcalidrawSession` (`@@unique([lectureId, userId, mode])` — strict 3-mode board isolation). |
| **Shared Contract** | [`src/lib/excalidraw/types.ts`](../../../src/lib/excalidraw/types.ts), [`api-contract.md`](./api-contract.md) | Locked TypeScript DTOs, Warm Paper + Neo-Brutalist palette constants, 3-column lane coordinates, and limit constants shared by backend and frontend. |
| **Multimodal AI Harness** | [`src/lib/ai/types.ts`](../../../src/lib/ai/types.ts), [`src/lib/ai/routes.ts`](../../../src/lib/ai/routes.ts), [`src/lib/ai/harness.ts`](../../../src/lib/ai/harness.ts), [`src/lib/ai/providers/gemini-free.ts`](../../../src/lib/ai/providers/gemini-free.ts), [`src/lib/ai/providers/opencode-go.ts`](../../../src/lib/ai/providers/opencode-go.ts), [`src/lib/ai/ocr-slide.ts`](../../../src/lib/ai/ocr-slide.ts) | Added multimodal `images?: AiInlineImage[]`, 3 tasks (`excalidraw_plan`, `excalidraw_qa`, `excalidraw_grade`), and migrated 100% of removed `gemini-2.5-*` routes to **`gemini-3.5-flash-lite`**, **`gemma-4-31b-it` / `gemma-4-26b-a4b-it`**, and **`gemini-3.5-flash`** (with OpenCode Go `gemini-4-argon` / `deepseek-v4.1-flash` in prod). |
| **Excalidraw Backend** | [`src/lib/excalidraw/schema.ts`](../../../src/lib/excalidraw/schema.ts), [`guards.ts`](../../../src/lib/excalidraw/guards.ts), [`layout.ts`](../../../src/lib/excalidraw/layout.ts), [`prompts.ts`](../../../src/lib/excalidraw/prompts.ts), [`service.ts`](../../../src/lib/excalidraw/service.ts) | Zod schemas, slide hygiene & logistics filtering, deterministic 3-Column Master Whiteboard Compiler, right-margin Q&A slot allocator, compact-JSON prompts, DB-first caching, and Vision grading orchestration. |
| **REST API** | [`src/app/api/v1/lectures/[id]/excalidraw/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/route.ts), [`plan/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/plan/route.ts), [`qa/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/qa/route.ts), [`grade/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/grade/route.ts), [`session/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/session/route.ts) | Authenticated, lecture-scoped endpoints (`GET` state, `POST /plan`, `POST /qa`, `POST /grade`, `PUT /session`). |
| **Frontend Studio & 3almny Presenter** | [`src/lib/excalidraw/client.ts`](../../../src/lib/excalidraw/client.ts), [`speech.ts`](../../../src/lib/excalidraw/speech.ts), [`src/lib/demo/demo-excalidraw.ts`](../../../src/lib/demo/demo-excalidraw.ts), [`src/components/excalidraw/ExcalidrawCanvasInner.tsx`](../../../src/components/excalidraw/ExcalidrawCanvasInner.tsx), [`ExcalidrawCanvas.tsx`](../../../src/components/excalidraw/ExcalidrawCanvas.tsx), [`AlmyLiveTutorOverlay.tsx`](../../../src/components/excalidraw/AlmyLiveTutorOverlay.tsx), [`AlmyTutorPopup.tsx`](../../../src/components/excalidraw/AlmyTutorPopup.tsx), [`ExcalidrawCaptionBar.tsx`](../../../src/components/excalidraw/ExcalidrawCaptionBar.tsx), [`ExcalidrawStudio.tsx`](../../../src/components/excalidraw/ExcalidrawStudio.tsx), [`src/app/lectures/[id]/page.tsx`](../../../src/app/lectures/%5Bid%5D/page.tsx) | SSR-safe `@excalidraw/excalidraw@0.18.1` whiteboard, 3-mode workspace, progressive micro-drawing + Web Speech TTS/STT (`$0`), Bird's-Eye Map, 3almny Pixel Chalk-Ledge Presenter, and Retro 8-Bit Comic Pop-Up Windows. |

---

## 2. How the Super-Organized 3-Column Whiteboard Works

Rather than letting an LLM guess raw pixel coordinates (which causes overlapping boxes and tangled arrows), the LLM outputs a compact **Semantic Teaching Plan** (`ExcalidrawTeachingPlan`), and our deterministic compiler ([`layout.ts`](../../../src/lib/excalidraw/layout.ts)) lays out every element mathematically across three locked lanes:

1. **Column 1 — Chapter Index Spine (`x: 0..140`):** Numbered Butter pill (`01`, `02`, …) + slide range label (`Slides 2–6`), connected vertically by a dashed ochre spine rail so Bird's-Eye Map reads like a clean study roadmap.
2. **Column 2 — Main Teaching Lane (`x: 180..1360`, fixed `1180px`):**
   - Each topic lives inside a softly tinted Topic Section Frame (`72px` padding, `220px` vertical gap between topics) with a clean header (`01 · Topic Title` + `Slides X–Y`) and a dedicated Warm Butter **`★ Key Takeaway`** strip pinned at the bottom.
   - Supports **8 distinct visual patterns** (`flow`, `fan_out`, `convergence`, `compare`, `timeline`, `tree`, `cycle`, `formula_breakdown`) — never a monotonous vertical list.
   - Keeps `<30%` boxed text via free-floating `Virgil` annotations, highlights key formulas in Dark Chalkboard (`#232326`) cards with crisp Unicode math (`sanitizeHandwrittenMath` turns `S_{t+1}` → `Sₜ₊₁`, `\gamma` → `γ`, `->` → `→`), runs a deterministic repulsion pass guaranteeing **0 overlaps**, and attaches valid `startBinding`/`endBinding` IDs to every arrow.
3. **Column 3 — Right-Margin Q&A Lane (`x: 1480..1920`, `+120px` gutter):**
   - Every **Pause & Ask** response spawns a lavender `Q&A · Topic 0N` card (plus optional 1–3 mini-nodes) via `allocateQaMarginSlot()`, stacked vertically below prior Q&As (`+40px` gap) with a dashed lavender arrow pointing back to the active diagram node—guaranteed never to collide with Column 2.

---

## 3. All 3 Modes & Board Isolation

- **`2.1 Live Tutor` (`LIVE_TUTOR`):**
  - Progressive step-by-step micro-drawing (`180ms` batches) synced with Browser Web Speech TTS (`window.speechSynthesis` at `0.75× / 1× / 1.25×`), live YouTube-style `CC` bar (default ON), **Bird's-Eye Map** zoom toggle, and **Pause & Ask** (Mic or Type → Col 3 lavender margin card).
  - Non-destructive canvas updates preserve student doodles (`source: "student" | "student_voice"`) across AI steps.
- **`2.2 Guided Check` (`GUIDED_CHECK`):**
  - Seeds the topic's starting frame on an isolated canvas; students sketch directly on Excalidraw and optionally click **Speak Sticky Note** (Web Speech STT drops live Virgil sticky notes straight onto the board) or **Type Explanation**, then click **Check My Work** for Multimodal Vision grading (`score/100`, Strengths, Missing Links, 3almny Hint).
- **`2.3 Teach It Back` (`TEACH_BACK`):**
  - Opens a strictly isolated **blank Warm Paper canvas** (`@@unique([lectureId, userId, mode])`) so Mode 2.1 notes are never touched. Grades the student's exported board PNG + explanation into an **Exam Readiness Score (`0–100`)**.

---

## 4. Creative 3almny Pixel Live Presenter & Comic Pop-Ups (`$0` Extra Tokens)

- **Chalk-Ledge Presenter ([`AlmyLiveTutorOverlay.tsx`](../../../src/components/excalidraw/AlmyLiveTutorOverlay.tsx)):** Docked bottom-left on a warm ochre chalk ledge with pixel chalk sticks. Bobs rhythmically on speech word boundaries, bursts pixel chalk-dust sparkles when new diagram steps land, flashes an **`★ EXAM GOLD`** sign on dark chalkboard formula beats, and opens a cheeky **Boop Menu** on click (Pause & Ask, Replay Step, Speed, Minimize). While `ExcalidrawStudio` is open, `body[data-almy-stage-presenter="active"]` cleanly hides the global bottom-right `AlmyMascot` so controls stay 100% unobstructed.
- **Retro 8-Bit Comic Pop-Up Windows ([`AlmyTutorPopup.tsx`](../../../src/components/excalidraw/AlmyTutorPopup.tsx)):**
  1. **Mid-Lesson Brain Check (`pop_check`):** Pops automatically at the end of a topic with typewriter question text, `[A]`/`[B]` intuition chips, instant pixel confetti burst on right answer, or gentle hint + **Replay Topic** / **Ask 3almny** on wrong answer (`$0` — pre-baked in the plan!).
  2. **Pause & Ask Window (`pause_and_ask`):** Mic + Type input, thinking sprite, instant lavender Col 3 pin confirmation, **Stay on Margin Note** / **Resume Lesson**.
  3. **Exam Readiness & Grade Cut-In (`grade_feedback`):** Animated score meter, pixel confetti burst on pass, Mint **Strengths**, Butter **Missing Links**, and **3almny Hint**.

---

## 5. Multimodal `AIHarness` & Gemini 3.5 / Gemma 4 Routing

All Excalidraw AI calls flow through `AIHarness.run()` with SSE streaming (`:streamGenerateContent?alt=sse`), IPv4-forced HTTPS, Zod validation + self-healing retry, and `AiTelemetry` logging:

- **Gemini 3.5 & Gemma 4 Compatibility (`gemini-free.ts` & `ocr-slide.ts`):**
  - `gemini-3.5-*` requires `thinkingConfig: { thinkingLevel: "minimal" }` (legacy `thinkingBudget: 0` returns HTTP 400 `INVALID_ARGUMENT`).
  - `gemma-4-*` (`gemma-4-31b-it`, `gemma-4-26b-a4b-it`) folds system instructions into the user prompt, omits `responseMimeType`, and strips `part.thought === true` chunks before JSON extraction.
- **Empirical Dev-Free Routing (`routes.ts`):**
  - Live Gate 1 probing showed `gemini-3.5-flash-lite` responds in **`1.1–6.4s`** with zero retries and strong multimodal Vision accuracy, whereas `gemini-3.5-flash` hit 30s idle timeouts on free tier. Ordering `gemini:gemini-3.5-flash-lite` → `gemini:gemma-4-*` → `gemini:gemini-3.5-flash` cut dev-free latency by **6×** while preserving full failover.

---

## 6. Key Real-World Fixes Caught & Resolved During QA

1. **Cached `POST /plan` Query Optimization ([`service.ts`](../../../src/lib/excalidraw/service.ts)):** Deferred loading `prisma.slide.findMany()` until *after* checking `prisma.excalidrawPlan.findUnique()`, cutting repeat `POST /plan` cache hit latency from **`80ms` → `17ms`** (`$0`).
2. **Motion v12 3-Keyframe Spring Crash ([`AlmyLiveTutorOverlay.tsx`](../../../src/components/excalidraw/AlmyLiveTutorOverlay.tsx)):** Playwright QA caught an uncaught `Error: Only two keyframes currently supported with spring and inertia animations` when `mood === "cheering"` animated `y: [0, -6, 0]` with `type: "spring"`. Switched `cheering` to `type: "tween"` (`0.5s`, `easeInOut`) — eliminating the crash completely.
3. **Bottom-Right Global Mascot Overlap ([`AlmyMascot.tsx`](../../../src/components/mascot/AlmyMascot.tsx), [`globals.css`](../../../src/app/globals.css), [`ExcalidrawStudio.tsx`](../../../src/components/excalidraw/ExcalidrawStudio.tsx)):** Hid the global bottom-right floating mascot whenever the Excalidraw stage is active so the `Pause & Ask` button and caption bar are 100% clear.
4. **Confirm-Before-Generate UX ([`ExcalidrawStudio.tsx`](../../../src/components/excalidraw/ExcalidrawStudio.tsx)):** Switching to Tab 2 on an un-generated real lecture opens an `AlmyConfirmModal` (previewing the 3 modes & slide count) instead of auto-spending AI tokens, while cached plans open instantaneously (`~20ms`, `$0`).
