# FR-4 (`04-excalidraw-tutor`) — Implementation Guide

This document summarizes how **Excalidraw Tutor** (the Mode-First chooser, all 3 distinct study modes, the deterministic 3-Column Master Whiteboard Compiler, interactive on-board roaming **3almny Pixel**, studio-quality **Edge Neural TTS**, live microphone sound meter, and multimodal `AIHarness` powered by Gemini 3.5 + Gemma 4) is built in **3almny**.

---

## 1. Architecture & File Map

| Layer | Files | Responsibility |
| :--- | :--- | :--- |
| **Database** | [`prisma/schema.prisma`](../../../prisma/schema.prisma), [`src/lib/db.ts`](../../../src/lib/db.ts) | `enum ExcalidrawMode`, `model ExcalidrawPlan` (`@unique lectureId` — `$0` repeat loads), `model ExcalidrawSession` (`@@unique([lectureId, userId, mode])` — strict 3-mode board isolation). |
| **Shared Contract** | [`src/lib/excalidraw/types.ts`](../../../src/lib/excalidraw/types.ts), [`api-contract.md`](./api-contract.md) | Locked TypeScript DTOs (`excalidraw_plan_v2`, `WrittenCheck`, scope-aware grading), Warm Paper + Neo-Brutalist palette constants, 3-column lane coordinates, and limit constants. |
| **Neural TTS & Live Mic** | [`src/app/api/v1/tts/route.ts`](../../../src/app/api/v1/tts/route.ts), [`src/lib/excalidraw/speech.ts`](../../../src/lib/excalidraw/speech.ts), [`src/lib/excalidraw/mic-meter.ts`](../../../src/lib/excalidraw/mic-meter.ts), [`src/components/excalidraw/LiveMicIndicator.tsx`](../../../src/components/excalidraw/LiveMicIndicator.tsx), [`next.config.ts`](../../../next.config.ts) | Free studio-quality **Microsoft Edge Neural TTS** (`msedge-tts` + `ws` externalized in `serverExternalPackages`), 4 voices (`andrew`, `emma`, `brian`, `ava`), 120-clip LRU MP3 cache (`<25ms` hits), math/`3almny -> Allimni` normalization, next-step audio prefetching, Web Speech fallback, and real-time Web Audio API 7-bar green mic equalizer (`<LiveMicIndicator />`). |
| **Multimodal AI Harness** | [`src/lib/ai/types.ts`](../../../src/lib/ai/types.ts), [`src/lib/ai/routes.ts`](../../../src/lib/ai/routes.ts), [`src/lib/ai/harness.ts`](../../../src/lib/ai/harness.ts), [`src/lib/ai/providers/gemini-free.ts`](../../../src/lib/ai/providers/gemini-free.ts), [`src/lib/ai/providers/opencode-go.ts`](../../../src/lib/ai/providers/opencode-go.ts), [`src/lib/ai/ocr-slide.ts`](../../../src/lib/ai/ocr-slide.ts) | Multimodal `images?: AiInlineImage[]`, 3 tasks (`excalidraw_plan`, `excalidraw_qa`, `excalidraw_grade`), and 100% migration off removed `gemini-2.5-*` to **`gemini-3.5-flash-lite`**, **`gemma-4-31b-it` / `gemma-4-26b-a4b-it`**, and **`gemini-3.5-flash`**. |
| **Excalidraw Backend** | [`src/lib/excalidraw/schema.ts`](../../../src/lib/excalidraw/schema.ts), [`guards.ts`](../../../src/lib/excalidraw/guards.ts), [`layout.ts`](../../../src/lib/excalidraw/layout.ts), [`prompts.ts`](../../../src/lib/excalidraw/prompts.ts), [`service.ts`](../../../src/lib/excalidraw/service.ts) | Zod schemas (`spokenLine` up to 1200 chars, `WrittenCheckSchema`, multi-topic/whole-lecture grading), deterministic 3-Column Compiler, `normalizeWrittenCheck()` fallback guarantee, right-margin Q&A allocator, and DB-first caching. |
| **REST API** | [`src/app/api/v1/lectures/[id]/excalidraw/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/route.ts), [`plan/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/plan/route.ts), [`qa/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/qa/route.ts), [`grade/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/grade/route.ts), [`session/route.ts`](../../../src/app/api/v1/lectures/%5Bid%5D/excalidraw/session/route.ts) | Authenticated, lecture-scoped endpoints (`GET` state, `POST /plan`, `POST /qa`, `POST /grade`, `PUT /session`). |
| **Frontend Studio & Roaming 3almny** | [`src/lib/excalidraw/client.ts`](../../../src/lib/excalidraw/client.ts), [`src/lib/demo/demo-excalidraw.ts`](../../../src/lib/demo/demo-excalidraw.ts), [`src/components/excalidraw/ExcalidrawCanvasInner.tsx`](../../../src/components/excalidraw/ExcalidrawCanvasInner.tsx), [`ExcalidrawCanvas.tsx`](../../../src/components/excalidraw/ExcalidrawCanvas.tsx), [`AlmyLiveTutorOverlay.tsx`](../../../src/components/excalidraw/AlmyLiveTutorOverlay.tsx), [`AlmyTutorPopup.tsx`](../../../src/components/excalidraw/AlmyTutorPopup.tsx), [`ExcalidrawCaptionBar.tsx`](../../../src/components/excalidraw/ExcalidrawCaptionBar.tsx), [`ExcalidrawStudio.tsx`](../../../src/components/excalidraw/ExcalidrawStudio.tsx), [`src/app/lectures/[id]/page.tsx`](../../../src/app/lectures/%5Bid%5D/page.tsx) | Mode-First Chooser + Confirm flow, SSR-safe `@excalidraw/excalidraw@0.18.1` canvas with `getElementsStageAnchor()`, roaming 3almny Pixel presenter, Voice Picker, Guided Check MCQ+Written popup, and Teach It Back Scope Picker. |

---

## 2. Mode-First Chooser & Exact Separation of All 3 Modes

Clicking **`2. Excalidraw Tutor`** opens the **Mode Chooser + Confirm** screen first (`excalidraw-mode-chooser`) so learners choose *how* they want to study before launching (or building once & saving permanently if un-generated):

- **`2.1 Live Tutor` (`LIVE_TUTOR`):**
  - Pure progressive step-by-step whiteboard walkthrough with warm, simple 3–4 sentence Neural TTS narrations (45–85 words), scrollable dark `CC` bar, Neural Voice Picker, Bird's-Eye Map, roaming 3almny Pixel, and **Pause & Ask** anytime (Col 3 lavender margin card).
  - **Zero interrupting quiz pop-ups** — advances smoothly topic-to-topic.
- **`2.2 Guided Check` (`GUIDED_CHECK`):**
  - Same live whiteboard walkthrough + Neural TTS + Pause & Ask anytime, **PLUS** an interactive retro comic pop-up (`guided_check`) automatically after each explained topic (and on-demand via **`Pop Question`** / **`Check Topic Now`**).
  - Contains **BOTH** `1. Quick MCQ` (`[A]/[B]` instant reaction + confetti) **AND** `2. Written Question` (voice with live green mic meter or typed, graded inline by 3almny with `score/100` + actionable tip).
- **`2.3 Teach It Back` (`TEACH_BACK`):**
  - Strictly isolated **blank Warm Paper whiteboard** with an explicit **Scope Picker** (`Whole Lecture (All N Topics)` vs `Specific Part(s)` multi-select topic chips).
  - Prominent **`Open Mic & Teach`** button with real-time **`<LiveMicIndicator />`** (vivid green pulse + 7-bar audio equalizer + muted-mic amber warning) that drops Virgil sticky notes straight onto the canvas, optional typing/sketching, and AI **Exam Readiness Score (`0–100`)**.

---

## 3. Studio-Quality Neural Voice (`POST /api/v1/tts`)

- Replaces robotic browser `eSpeak` with free **Microsoft Edge Neural TTS** (`en-US-AndrewMultilingualNeural`, `Emma`, `Brian`, `Ava`) via IPv4-forced `https.Agent`.
- Normalizes whiteboard notation (`3almny -> Allimni`, `Sₜ₊₁ -> S of t plus 1`, `∇L -> the gradient of L`, `&x -> address of x`, `*p -> dereference p`, Greek symbols).
- Bounded 120-clip server LRU cache returns replays in **`~21ms`**; client prefetches the upcoming step (`prefetchTutorSpeech`) so step-to-step transitions have **0ms audio wait**; live `playbackRate` (`0.75× / 1× / 1.25×`) adjusts smoothly mid-sentence without restarting.

---

## 4. Super-Organized 3-Column Whiteboard & Roaming 3almny Pixel

- **3 Locked Columns:** Col 1 Chapter Index Spine (`x: 0..140`), Col 2 Main Teaching Lane (`x: 180..1360`, 8 visual patterns, dark chalkboard `#232326` formulas, bottom `★ Key Takeaway` strip, 0 overlaps), Col 3 Right-Margin Q&A Lane (`x: 1480..1920`, lavender cards with dashed anchor arrows).
- **Roaming 3almny Pixel (`AlmyLiveTutorOverlay.tsx`):** `ExcalidrawCanvasInner.getElementsStageAnchor(ids)` projects the active step's scene bounding box into stage pixels so 3almny physically glides beside the active diagram/formula with a coral pointer arrow (`←`/`→`), chalk sparkles, and `★ EXAM GOLD` sign on desktop/tablet (`>= 640px`), automatically parking cleanly at bottom-left on mobile (`< 640px`) or whenever the user toggles **"Park in Corner"**.

---

## 5. Key Real-World Fixes Caught & Resolved During QA

1. **Next.js `ws` Bundling Fix for Edge Neural TTS ([`next.config.ts`](../../../next.config.ts)):** Live `/api/v1/tts` testing caught `TypeError: bufferUtil.mask is not a function` when Turbopack bundled `ws` inside `msedge-tts`. Adding `"msedge-tts"` and `"ws"` to `serverExternalPackages` resolved it immediately (`HTTP 200 audio/mpeg`, `36KB` valid 48kbps/24kHz MP3, `21ms` LRU cache hits).
2. **Mobile `<640px` Roaming Auto-Park ([`ExcalidrawCanvasInner.tsx`](../../../src/components/excalidraw/ExcalidrawCanvasInner.tsx)):** Visual screenshot QA on `390×844` spotted that the roaming 3almny card sat over the right half of small scaled-down mobile cards. Returning `null` from `getElementsStageAnchor` when `rect.width < 640` cleanly parks 3almny on the bottom-left chalk ledge on phones while preserving full roaming on tablet/desktop.
3. **Cached `POST /plan` Query Optimization & Motion v12 Safety:** Deferred `prisma.slide.findMany()` until after cache lookup (`17–45ms` cache hits), and used `type: "tween"` for all 3-keyframe mascot animations.
