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

## 3. Super-Creative 3almny Pixel Live Presenter & Interactive Pop-Ups (`$0` Tokens)

**Yes — 3almny lives right on the Excalidraw stage during the explanation**, turning passive watching into a surprising, playful, interactive buddy experience:

- **Stage Companion Dock (`AlmyLiveTutorOverlay`):**
  - Floating Neo-Brutalist chalk-ledge dock anchored bottom-left above the playback bar (collapsible to a sleek `44px` avatar pill anytime).
  - Features the animated 8-bit **`AlmyPixelSprite`** holding a glowing coral stylus, live status badge (`EXPLAINING · 02`, `POP CHECK!`, `LISTENING`, `CHECKING SKETCH`, `EXAM READY!`), and a tiny **pixel chalk-dust sparkle** each time a new diagram element lands on the whiteboard.
- **Creative Retro Comic Pop-Up Windows (`AlmyTutorPopup`):**
  1. **Mid-Lesson Brain-Check Pop-Up (`quickPopCheck`):** At the end of key topics, 3almny hops up with a glowing pixel `!` icon and opens a crisp 8-bit RPG/comic dialog window right over the stage (sharp `2px` ink border, hard `4px 4px 0px #18181B` shadow, comic tail aimed at 3almny, typewriter question text). Student taps `[A]` or `[B]` for instant `$0` zero-latency feedback—3almny cheers with mini pixel confetti on a hit or gives a warm 1-line explanation + `🔁 Replay Topic` on a miss before moving on!
  2. **Hand-Raise "Pause & Ask" Pop-Up:** Clicking/booping 3almny (or pressing `Space` / `Ask 3almny`) pauses narration, flashes a pixel lightbulb above 3almny's head, and opens the **Ask 3almny Dialog** (Mic `Hold to Speak` with animated pixel soundwave OR instant typing). Once answered, the camera pans smoothly to Column 3 (`Q&A · Topic 0N`), drops the lavender sticky card + dashed arrow, narrates the answer, and shows `▶ Resume Lesson`.
  3. **Live Micro-Reactions While Drawing:**
     - Dark chalkboard formula draws → 3almny holds up a `#F4D37B` **`EXAM GOLD ★`** mini sign.
     - Student passes Guided Check / Teach It Back (`score ≥ 70`) → pixel confetti burst + `#E09A52` **`EXAM READY!`** victory card.
     - Student misses a link → warm head-tilt smile + Butter Yellow hint bubble (never harsh).
     - Booping 3almny idle → cheeky one-liner + quick shortcuts (`Ask Now`, `Replay Step`, `0.75× / 1× / 1.25×`, `Minimize`).

---

## 4. Mode Switcher, Super-Organized Navigation & All 3 Modes UX

Top bar inside the **Excalidraw Tutor** workspace tab (`src/components/excalidraw/ExcalidrawStudio.tsx`):

- **Mode Segmented Switcher:** `2.1 Live Tutor` | `2.2 Guided Check` | `2.3 Teach It Back` (switching auto-saves the current mode's board before loading the target mode's saved board).
- **Organized Board Controls:**
  - **Topic Jump Menu:** `01 · Topic Name`, `02 · ...` showing completion checkmarks & Exam Readiness badges (1 click pans straight to that topic's Column 2 frame).
  - **`🗺️ Bird's-Eye Map` Toggle:** Zooms smoothly out to show the entire super-organized 3-column lecture roadmap (`01 → 02 → 03...` + right-margin Q&As) or zooms back in to the active step.
- **Mode 2.2 — Guided Check Flow:**
  1. Shows a focused prompt card (`"Sketch how the Agent & Environment exchange Sₜ, Aₜ, and Rₜ₊₁"`).
  2. Student draws on Excalidraw + clicks **`Hold to Speak`** (browser Web Speech STT drops spoken text onto the board as clean `Virgil` sticky notes!) or types in the quick explanation box.
  3. Clicking **`Check My Work`** exports the canvas PNG (`exportToBlob`, downscaled to max `1280px` width to stay lean), sends PNG + transcript to `POST .../grade`, and opens 3almny's creative feedback pop-up (`Strengths`, `Missing Link`, `Gentle Hint`, `Try Again` / `Next Topic`).
- **Mode 2.3 — Teach It Back Flow:**
  1. Opens an isolated **clean blank board** (`TEACH_BACK`) with the challenge header (`"Teach Topic 02 from scratch as if I missed class!"`).
  2. Student draws + speaks/types freely; clicking **`Grade My Explanation`** calls Vision grading and pops 3almny's **Exam Readiness Score (`0–100`)** card (`≥ 75 = EXAM READY` confetti celebration) or specific missing-concept pointers.
- **Utility Controls:** `Export .excalidraw` download, `Reset Board` (guarded by `AlmyConfirmModal`), `Mute / Unmute`, `CC On/Off`, and **`Expand Stage`** fullscreen toggle.

---

## 5. Slides-First Opt-In & Zero-Wait Demo Mode

- **Opt-In Confirmation:** Just like Visual Lesson, clicking the **Excalidraw Tutor** tab on a real lecture without a cached plan opens `AlmyConfirmModal` (*"Ready to open the live whiteboard for this lecture?"*) before triggering `POST .../excalidraw/plan`. Generation runs non-blocking so the student can browse Slides while it builds.
- **Zero-Wait Demo Mode (`src/lib/demo/demo-excalidraw.ts`):** Pre-authored Excalidraw plans for the 3 demo lectures (`CS201: Pointers`, `CS304: TCP`, `MATH210: Gradient Descent`) with instant local playback, local sample Q&A, and deterministic local grading—zero auth and zero API spend.
- **Unified Loading (Invariant #7):** Uses `AlmyPixelDeskLoader`, `AlmyConfirmModal`, and `AlmyInlineLoader` exclusively—zero `Loader2` or `animate-spin`.
