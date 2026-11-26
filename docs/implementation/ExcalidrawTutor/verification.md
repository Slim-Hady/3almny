# FR-4 (`04-excalidraw-tutor`) — Verification & QA Report

All verification gates (TypeScript Typecheck, Live Neural TTS MP3/Cache Audit, Offline Gate 0, Free-Gemini Gate 1, Real Lecture 4 End-to-End Gate 2 with `excalidraw_plan_v2`, and Desktop + Mobile Playwright Browser QA with visual screenshot inspection) were executed sequentially and passed **100%**.

---

## 1. Static Checks & Live Neural TTS Audit

| Check | Command / Scope | Result |
| :--- | :--- | :--- |
| TypeScript typecheck | `npm run typecheck` (`tsc --noEmit`) | **PASS** (`0` errors) |
| Live Neural TTS — `andrew` (MISS) | `POST /api/v1/tts` (`en-US-AndrewMultilingualNeural`) | **PASS** — `HTTP 200`, `audio/mpeg`, `X-TTS-Cache: MISS`, `36 KB` valid MPEG Layer III (`48 kbps, 24 kHz`) |
| Live Neural TTS — `andrew` (LRU HIT) | Repeat `POST /api/v1/tts` | **PASS** — `HTTP 200`, `X-TTS-Cache: HIT` in **`21ms`** |
| Live Neural TTS — `emma` (MISS) | `POST /api/v1/tts` (`en-US-EmmaMultilingualNeural`) | **PASS** — `HTTP 200`, `audio/mpeg`, `34 KB` valid MP3 in `2.98s` |
| Deprecated model & spinner ban | `gemini-2.5-*` = `0`, `.animate-spin` = `0`, raw AI jargon = `0` | **PASS** |

---

## 2. Backend Gate 0 — Offline Organization, Quality & Performance (`$0`)

**Script:** [`scripts/tests/excalidraw/test-1-layout-and-guards.ts`](../../../scripts/tests/excalidraw/test-1-layout-and-guards.ts)  
**Result:** **10 / 10 PASSED**

- Validated `ExcalidrawTeachingPlanSchema` (including `WrittenCheckSchema` and 1200-char `spokenLine`), `ExcalidrawQaAiOutputSchema`, `ExcalidrawGradeAiOutputSchema`, and all HTTP request schemas.
- Verified `sanitizeHandwrittenMath`, `prepareExcalidrawStudySlides`, `sanitizeExcalidrawPlan`, and chunk stitching.
- **All 8 visual patterns** compiled with **269 elements**, **0 node overlaps**, **100% valid arrow bindings**, strict 3-column bounds, and bottom `★ Key Takeaway` strips in **`0.99ms` cold / `0.86ms` warm** (`< 50ms` budget).
- `allocateQaMarginSlot` stacked 5 sequential Q&As in Col 3 with **0 collisions**.

---

## 3. Backend Gate 2 — Real Lecture 4 End-to-End API (`excalidraw_plan_v2`), Caching & Isolation

**Script:** [`scripts/tests/excalidraw/test-3-api-and-real-pdf.ts`](../../../scripts/tests/excalidraw/test-3-api-and-real-pdf.ts)  
**Target Lecture:** Real uploaded **Lecture 4 (Adv. ML)** (`lec_c8c7a1063f5c536f067497a4`, 29 slides, 1 skipped logistics slide)  
**Result:** **9 / 9 PASSED**

| Check | Measured Result |
| :--- | :--- |
| Auth & ownership guards | `401 UNAUTHORIZED` without cookie; `404 NOT_FOUND` on nonexistent `lectureId`. |
| Real 29-slide Lecture 4 `excalidraw_plan_v2` generation | **`15.15s`** via `gemini-3.5-flash-lite` — **4 topics, 75 elements, 0 collisions, 0 logistics topics**, every topic includes rich spoken explanations, `quickPopCheck`, and `writtenCheck`. |
| Repeat `GET /excalidraw` DB cache hit | **`17ms`** (`cached=true`, `$0`) |
| Repeat `POST /plan` DB cache hit | **`45ms`** (`cached=true`, `$0`) |
| Empty submission `$0` guard | `400 EMPTY_SUBMISSION` (0 AI calls) |
| 3-mode session isolation (`PUT /session` → `GET`) | `LIVE_TUTOR`, `GUIDED_CHECK`, and `TEACH_BACK` isolated cleanly |
| Live `POST /qa` (`Pause & Ask`) | **`4.71s`**, Col 3 card pinned at `x=1480, y=60` & persisted |
| Live `POST /grade` (Multimodal Vision PNG + transcript) | **`5.52s`**, `score=65`, `passed=false`, `mood=hint`, persisted cleanly |

---

## 4. Frontend Browser QA — Desktop (`1440×900`) & Mobile (`390×844`)

**Tested Route:** `/lectures/demo-cs201-pointers` (Desktop `1440×900` + Mobile `390×844`)  
**Result:** **ALL CHECKS & 5/5 SCREENSHOTS PASSED**

| Metric / Interaction | Measured Result |
| :--- | :--- |
| Mode Chooser FIRST (`excalidraw-mode-chooser`) | **PASS** — 3 tactile mode cards (`2.1 Live Tutor`, `2.2 Guided Check`, `2.3 Teach It Back`) + `Confirm & Start` CTA appear immediately on opening tab |
| `2.1 Live Tutor` canvas, rich CC, roaming 3almny & Voice Picker | **PASS** (`1631ms` mount) — `ccWordCount: 65` (warm 3–4 sentence narration), roaming 3almny positioned dynamically at `left: 805px; top: 219px` beside active formula box, Neural Voice selector switched `andrew -> emma`, **zero** Pop Question button (`hasPopQuestionBtnInLiveTutor: false`) |
| Pause & Ask → Col 3 Lavender Margin Card | **PASS** (`966ms`) |
| `2.2 Guided Check` walkthrough + MCQ & Written Pop-Up | **PASS** — live walkthrough + `Pop Question` button + retro comic popup with `1. Quick MCQ` AND `2. Written Question` graded inline (`87/100 GREAT EXPLANATION!` in `80ms`) |
| `2.3 Teach It Back` Scope Picker (`Whole Lecture` / `Specific Part(s)`) | **PASS** — toggles between `Whole Lecture (All 3 Topics)` and `Specific Part(s)` (3 topic chips), grades full lecture (`97/100 WHOLE LECTURE` in `89ms`) |
| Mobile `390×844` layout & auto-parked 3almny | **PASS** — `scrollWidth: 390 / innerWidth: 390` (`0` overflow), 3almny auto-parks neatly at bottom-left leaving diagram 100% unobstructed |
| Console / Page errors & Hygiene | **0** Excalidraw console errors, **0** uncaught page errors, **0** `.animate-spin`, **0** forbidden jargon |
