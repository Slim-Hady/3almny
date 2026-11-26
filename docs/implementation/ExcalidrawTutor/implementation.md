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
  - Pure progressive step-by-step whiteboard walkthrough with warm, simple 3–4 sentence Neural TTS narrations (45–85 words), scrollable dark `CC` bar, Neural Voice Picker, Bird's-Eye Map, pure floating 3almny Pixel sprite, and **Pause & Ask** anytime (Col 3 lavender margin card).
  - **Zero interrupting quiz pop-ups** — advances smoothly topic-to-topic and triggers a celebratory **`LECTURE FINISHED! ★`** pop-up (`kind: "lecture_complete"`) with confetti and next-mode shortcuts at the end.
- **`2.2 Guided Check` (`GUIDED_CHECK`):**
  - Same live whiteboard walkthrough + Neural TTS + Pause & Ask anytime, **PLUS** an interactive retro comic pop-up (`guided_check`) automatically after each explained topic (and on-demand via **`Pop Question`** / **`Check Topic Now`**).
  - Contains **BOTH** `1. Quick MCQ` (`[A]/[B]` instant reaction + confetti) **AND** `2. Written Question` (voice with live green mic meter or typed, graded inline by 3almny with `score/100` + actionable tip).
  - Clicking **`Done · Continue Lesson →`** advances to the next topic and automatically resumes playback (`isPlaying = true`); on the final topic it shows **`Finish Lecture ★`** and launches the completion celebration.
- **`2.3 Teach It Back` (`TEACH_BACK`):**
  - Strictly isolated Warm Paper whiteboard with a **pinned, locked left Speaking Outline** (`buildTeachBackOutlineElements` showing numbered Topics + sub-headlines for the active scope) beside a wide open **`YOUR SKETCH ZONE`** on the right.
  - **Non-destructive canvas sync:** switching between `Whole Lecture (All N Topics)` and `Specific Part(s)` updates only the left outline (`updateSceneNonDestructive`) and **never wipes student drawings**.
  - **Clean dock transcript ribbon (zero yellow canvas sticky boxes):** live voice transcription (`Open Mic & Teach` + `<LiveMicIndicator />`) streams into an unobtrusive dock ribbon (`teach-transcript-ribbon`) with word count & clear action, keeping the whiteboard 100% open for freehand diagrams.
  - **Independent per-selection drafts & grading:** `draftsByScope[teachScopeKey]` isolates text/voice transcripts per topic selection so switching topics starts fresh and grades only the selected scope (`0–100` Exam Readiness Score).

---

## 3. Studio-Quality Neural Voice (`POST /api/v1/tts`) & Serialized Playback

- Free **Microsoft Edge Neural TTS** (`en-US-AndrewMultilingualNeural`, `Emma`, `Brian`, `Ava`) via IPv4-forced `https.Agent`, normalizing whiteboard notation (`3almny -> Allimni`, `Sₜ₊₁ -> S of t plus 1`, `∇L -> the gradient of L`, `&x -> address of x`, `*p -> dereference p`).
- Bounded 120-clip server LRU cache (`~21ms` hits), next-step prefetching (`prefetchTutorSpeech`), and live `playbackRate` (`0.75× / 1× / 1.25×`).
- **Single-Voice Serialization & Status Feedback ([`speech.ts`](../../../src/lib/excalidraw/speech.ts)):** Monotonic `activeSpeechGeneration` + `AbortController` singleton guarantees zero overlapping dual voices when switching modes, pausing, or using Pause & Ask. Emits `voiceStatus: "idle" | "preparing" | "speaking"` across the bottom-left dock, caption bar, and Pause & Ask pop-up so learners always see whether 3almny is preparing audio or actively speaking.
- **Pause & Ask Auto-Return:** After answering a student question and framing the Col 3 margin card, 3almny speaks the answer once and smoothly glides back to the active step and resumes playback — unless the learner clicks **`Stay on Margin Note`**.

---

## 4. Super-Organized 3-Column Whiteboard, Movie Camera & Pure 3almny Sprite

- **3 Locked Columns & Zero Overlap ([`layout.ts`](../../../src/lib/excalidraw/layout.ts)):** Col 1 Chapter Index Spine (`x: 0..140`), Col 2 Main Teaching Lane (`x: 180..1360`, 8 visual patterns, wider `132px × 96px` node gaps, obstacle-avoidance quadratic arrow bowing around third nodes, span-aware dynamic `12px` arrow label wrapping, dark chalkboard `#232326` formulas, bottom `★ Key Takeaway` strip), Col 3 Right-Margin Q&A Lane (`x: 1480..1920`).
- **Cinematic Movie Camera ([`ExcalidrawCanvasInner.tsx`](../../../src/components/excalidraw/ExcalidrawCanvasInner.tsx)):** Custom `requestAnimationFrame` `easeOutCubic` viewport animator (`zoomToFitBounds`) smoothly tracks every newly revealed node/arrow while clamping walkthrough zoom to **`0.78–1.15`** (eliminating Excalidraw's built-in `scrollToContent` 30% Bird's-Eye snap-outs and 470% single-box blow-ups).
- **Pure Floating Sprite + Fixed Bottom-Left Dock ([`AlmyLiveTutorOverlay.tsx`](../../../src/components/excalidraw/AlmyLiveTutorOverlay.tsx)):** The Neo-Brutalist chalk-ledge control box stays permanently anchored at `bottom-3 left-3`; ONLY the pure, borderless `<AlmyPixelSprite />` (`data-testid="almy-board-sprite"`, zero card/border/text) glides beside the active whiteboard element on desktop/tablet (`>= 640px`).

---

## 5. Key Real-World Fixes Caught & Resolved During QA

1. **Next.js `ws` Bundling Fix for Edge Neural TTS ([`next.config.ts`](../../../next.config.ts)):** Externalized `"msedge-tts"` and `"ws"` in `serverExternalPackages` to resolve Turbopack `bufferUtil.mask` error (`HTTP 200 audio/mpeg`, `21ms` LRU hits).
2. **Cinematic Camera Clamp & Arrow-Text Anti-Overlap ([`ExcalidrawCanvasInner.tsx`](../../../src/components/excalidraw/ExcalidrawCanvasInner.tsx), [`layout.ts`](../../../src/lib/excalidraw/layout.ts)):** Replaced jittery `scrollToContent` zooms (`30%` / `470%`) with clamped `0.78–1.15` `easeOutCubic` camera gliding, widened node gaps (`132×96`), added 3rd-node obstacle-avoidance bowing, and dynamically wrapped arrow labels to span width.
3. **Working Fullscreen Rebuild ("Redeploy") ([`AlmyPixelLoader.tsx`](../../../src/components/mascot/AlmyPixelLoader.tsx), [`page.tsx`](../../../src/app/lectures/%5Bid%5D/page.tsx), [`service.ts`](../../../src/lib/excalidraw/service.ts)):** Raised confirm/loading modals to `z-[90]` above the `z-50` fullscreen studio, transitioned state to `"generating"` on rebuild, and reset `LIVE_TUTOR` / `GUIDED_CHECK` session indices and Q&As on `forceRegenerate`.
4. **Teach It Back Non-Destructive Board, Pinned Outline & Per-Topic Drafts ([`ExcalidrawStudio.tsx`](../../../src/components/excalidraw/ExcalidrawStudio.tsx), [`layout.ts`](../../../src/lib/excalidraw/layout.ts)):** Split canvas init vs outline update effects so student drawings are never wiped, replaced yellow voice sticky notes with a pinned left Speaking Outline + clean dock transcript ribbon, and isolated drafts in `draftsByScope[teachScopeKey]`.
5. **Cached `POST /plan` Query Optimization & Motion v12 Safety:** Deferred `prisma.slide.findMany()` until after cache lookup (`17–45ms` cache hits), and used `type: "tween"` for all multi-keyframe mascot animations.
