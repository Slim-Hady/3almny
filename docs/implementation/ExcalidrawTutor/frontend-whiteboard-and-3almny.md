# FR-4 (`04-excalidraw-tutor`) — Frontend Whiteboard & 3almny Live Presenter

This document covers the real `@excalidraw/excalidraw` integration, progressive playback engine, YouTube `CC` + Voice stack, **3almny Pixel Live Presenter**, 3-mode UX, and Demo Mode.

---

## 1. Real `@excalidraw/excalidraw` Client Integration

- **Dynamic SSR-Free Wrapper (`src/components/excalidraw/ExcalidrawCanvas.tsx`):**
  - Loaded via `next/dynamic(() => import(...), { ssr: false })` with `AlmyPixelDeskLoader` (`"Setting up your whiteboard..."`) while the chunk initializes.
  - Exposes `excalidrawAPI` ref to drive `updateScene()`, `scrollToContent(targetElements, { fitToViewport: true, animate: true })`, and `exportToBlob({ mimeType: "image/png" })` for Vision grading.
- **3almny Theme Alignment:**
  - `viewBackgroundColor: "#FAF6EE"` (Warm Paper), `gridSize: 20` (subtle toggleable grid), `theme: "light"`.
  - Curated palette overrides so student pens and AI shapes stay cohesive (`#18181B` ink, `#E86F51` coral, `#B8E0A8` mint, `#F4D37B` butter, `#DDD6FE` lavender, `#232326` dark chalkboard).
- **Non-Destructive Canvas Updates:**
  - Every AI-authored element carries `customData: { source: "ai_plan" | "ai_qa", topicNumber, stepId }`.
  - When stepping forward or inserting a right-margin `Q&A` box, the engine **merges** new AI elements with any user-drawn strokes—never erasing the student's own highlights or sketches.

---

## 2. Progressive "Video Explain" Playback Engine (`Mode 2.1`)

Gives students a smooth, Khan-Academy-meets-live-tutor feel on top of a **100% editable whiteboard**:

1. **Step-by-Step Draw Choreography:**
   - Pressing **Play** reveals each topic step sequentially: first the topic banner (`01 · Topic Name`), then step nodes/arrows in staggered `180ms` micro-beats so the board visibly "draws itself" instead of dumping 20 boxes at once.
   - Smoothly calls `excalidrawAPI.scrollToContent(activeStepElements, { animate: true })` so the camera glides right to what 3almny is drawing.
2. **Audio (TTS) + Synchronized YouTube `CC` Bar:**
   - Speaks `step.spokenLine` via free browser `window.speechSynthesis` (rate `0.75× / 1× / 1.25×`, voice auto-picked for natural clarity).
   - Displays a crisp high-contrast **YouTube-style `CC` pill bar** at the bottom-center of the stage (`toggleable`, always visible if muted or if browser TTS is unavailable, using deterministic word-count timers ~`150 wpm` so silent playback still flows naturally!).
3. **Pause & Ask (Interrupt Anytime):**
   - Clicking **Pause & Ask** (or clicking 3almny on stage) immediately pauses TTS + draw timer, opens an inline **Mic (`Hold to Speak`) or Type** input, calls `POST .../excalidraw/qa`, pans smoothly to the right margin, drops a lavender **`Q&A · Topic 0N`** card + dashed connector arrow, speaks/captions the answer, and offers **`Resume Lesson`** (which pans smoothly back to the active step).

---

## 3. 3almny Pixel Live Presenter (`AlmyLiveTutorOverlay`)

**Yes — 3almny appears directly on the Excalidraw stage during the explanation** so students feel like a real buddy is teaching them even while just watching:

- **Visual Dock:** Floating Neo-Brutalist presenter card anchored at bottom-left above the playback bar (collapsible to a compact `44px` corner avatar pill anytime):
  - Animated 8-bit **`AlmyPixelSprite`** with a glowing coral chalk stylus + live badge (`EXPLAINING · 02`, `LISTENING`, `CHECKING SKETCH`, `EXAM READY!`).
  - Optional subtle **Chalk Pointer Halo** pulsing near the active step frame while 3almny draws.
- **Zero-Token Reactive Animation (`$0`):**
  - Syncs subtle talking/chalk-bob motion to `SpeechSynthesisUtterance.onboundary` word callbacks (or silent `CC` timer ticks when muted).
  - Mood state machine:
    - `explaining` → steady rhythmic chalk bob while drawing & narrating.
    - `listening` → animated pixel mic equalizer bars during student STT / Guided Check / Teach It Back.
    - `thinking` → `AlmyInlineLoader` pixel dots while `excalidraw_qa` or `excalidraw_grade` runs.
    - `cheering` → raised arms + `#E09A52` `EXAM READY!` / `NAILED IT!` sign when score ≥ 70.
    - `hint` → gentle head-tilt smile + warm Butter Yellow tip bubble when score < 70.
- **Interactive While Watching:** Clicking/booping 3almny pops a tactile comic speech bubble (`"Wait—got a question on Topic 02?"`) with 1-click **`Ask Now`**, **`Replay Step`**, speed selector, or **`Hide Buddy`**.

---

## 4. Mode Switcher & All 3 Modes UX

Top bar inside the **Excalidraw Tutor** workspace tab (`src/components/excalidraw/ExcalidrawStudio.tsx`):

- **Mode Segmented Switcher:** `2.1 Live Tutor` | `2.2 Guided Check` | `2.3 Teach It Back` (switching auto-saves the current mode's board before loading the target mode's saved board).
- **Topic Jump Dropdown / Mini-Rail:** `01 · Topic Name`, `02 · ...` showing completion checkmarks & Exam Readiness badges.
- **Mode 2.2 — Guided Check Flow:**
  1. Shows a concise prompt card (`"Sketch how the Agent & Environment exchange Sₜ, Aₜ, and Rₜ₊₁"`).
  2. Student draws on Excalidraw + clicks **`Hold to Speak`** (browser Web Speech STT drops spoken text onto the board as clean `Virgil` sticky notes!) or types in the quick explanation box.
  3. Clicking **`Check My Work`** exports the canvas PNG (`exportToBlob`, downscaled to max `1280px` width to stay lean), sends PNG + transcript to `POST .../grade`, and renders 3almny's feedback card (`Strengths`, `Missing Link`, `Gentle Hint`, `Try Again` / `Next Topic`).
- **Mode 2.3 — Teach It Back Flow:**
  1. Opens an isolated **clean blank board** (`TEACH_BACK`) with the challenge header (`"Teach Topic 02 from scratch as if I missed class!"`).
  2. Student draws + speaks/types freely; clicking **`Grade My Explanation`** calls Vision grading and awards an **Exam Readiness Score (`0–100`)** with a celebratory 3almny badge (`≥ 75 = EXAM READY`) or specific missing-concept pointers.
- **Utility Controls:** `Export .excalidraw` download, `Reset Board` (guarded by `AlmyConfirmModal`), `Mute / Unmute`, `CC On/Off`, and **`Expand Stage`** fullscreen toggle.

---

## 5. Slides-First Opt-In & Zero-Wait Demo Mode

- **Opt-In Confirmation:** Just like Visual Lesson, clicking the **Excalidraw Tutor** tab on a real lecture without a cached plan opens `AlmyConfirmModal` (*"Ready to open the live whiteboard for this lecture?"*) before triggering `POST .../excalidraw/plan`. Generation runs non-blocking so the student can browse Slides while it builds.
- **Zero-Wait Demo Mode (`src/lib/demo/demo-excalidraw.ts`):** Pre-authored Excalidraw plans for the 3 demo lectures (`CS201: Pointers`, `CS304: TCP`, `MATH210: Gradient Descent`) with instant local playback, local sample Q&A, and deterministic local grading—zero auth and zero API spend.
- **Unified Loading (Invariant #7):** Uses `AlmyPixelDeskLoader`, `AlmyConfirmModal`, and `AlmyInlineLoader` exclusively—zero `Loader2` or `animate-spin`.
