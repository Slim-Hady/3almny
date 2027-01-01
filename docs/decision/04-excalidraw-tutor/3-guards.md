# FR-4: Excalidraw Whiteboard Tutor — Guards & Edge Cases

## 1. Layout & Canvas Guards (Software — Deterministic)
- **Full-Width Collision-Free Compilation & Zero-Overlap Audit (`beat-compiler.ts` + `auditCompiledBoardOverlaps`):** Pre-scans beat slots across `Col 2 (1280px)`, routes tight horizontal card connectors as overhead/underneath arches so arrow payload pills sit in open whitespace, tags internal card text/chips cleanly, and audits every visual component, arrow pill, worked example, and takeaway strip for zero collisions.
- **Layout & Prompt Version Auto-Upgrade (`EXCALIDRAW_PLAN_PROMPT_VERSION = "excalidraw_plan_v11"`, `EXCALIDRAW_LAYOUT_VERSION = "board_v11_short_captions"`):** `extractPlanAndCompiled()` automatically recompiles stale cached `planJson` bundles on read while keeping legacy plans playable and surfacing a 1-click **Rebuild** banner so students can upgrade older uploaded lectures to beat-locked choreography.
- **Concept-Primer Guard:** Every topic must start with a `concept_map` "Zero-Prior-Knowledge Primer" step (≥3 beats) that defines each hard term/acronym/named platform with a plain-English meaning + analogy before any mechanism.
- **Caption Guard:** Every beat carries a 6–16 word `caption` for the CC bar, while the full 30–70 word `say` remains the spoken explanation.
- **Adaptive Guided-Check Guard:** Every topic must include 2–8 `guidedChecks` covering its steps/sections, with the model free to choose any mix of MCQs and written "explain why" questions.
- **Complete Slide-Coverage & 1-to-1 Speech-to-Drawing Invariants (`checkExcalidrawPlanInvariants`):** Verifies `>= 85%` study slide coverage against `expectedStudySlideNumbers` (smaller 11-slide chunking above 14 study slides so nothing gets summarized away), validates that each beat's `say` explicitly names the visual/acronyms/symbols drawn in `beat.draw` (remediating mismatches automatically on retry), bans placeholders, and enforces beat-by-beat worked examples with real numbers.
- **Fast Pooled Neural TTS + WordBoundary Reliability (`/api/v1/tts` + `speech.ts`):** Uses fast Standard Neural voices (`en-US-BrianNeural`, `en-US-EmmaNeural`, `en-US-GuyNeural`, `en-US-JennyNeural` with automatic backup voice), a 3-slot concurrent warm `MsEdgeTTS` socket pool per voice (eliminating single-file queue stalls), non-blocking `metadataStream.on("data")` WordBoundary extraction (`X-TTS-Timings`), 500-clip server LRU + 120-clip client Blob cache, and a 3-beat sliding prefetch window (`prefetchTutorBeats` shares exact cache keys with `speakTutorBeats`), never falling back silently to robotic browser OS voices.
- **Mount Hydration & Playback Stability Guards (`ExcalidrawCanvasInner.tsx` + `ExcalidrawStudio.tsx`):** Waits for Excalidraw canvas viewport measurement before firing `onApiReady()` (preventing first-mount blank wipes on Step 1), memoizes `initialData` once on mount, keeps `canvasOffsets.top = 78` clear of Excalidraw's floating toolbar, and decouples `sessions` autosave state via `sessionsRef` so scene saves never restart active beat playback.
- **Bounding-Box Collision Guard (Col 3):** Tracks occupied `(x, y, w, h)` frames for `Topic 01, 02, 03...`; places every Q&A box, Guided Check sketch pad, and Mentor Review card in a guaranteed free right-margin slot (`Col 3: x = 1580..2040`) beside the active topic frame (never overlapping AI notes or student drawings!).
- **Auto-Save Guard:** Debounced save + non-destructive student-stroke isolation (`isAiExcalidrawElement`, including `ai_feedback`) so live pen frames and mentor review cards never overwrite or pollute student drawings.

## 2. AI & Rubric Consistency Guards
- **Score Math Guard:** Software verifies `readinessScore === accuracy + coverage + logic + clarity` (recomputes if LLM arithmetic is off by 1–2 points!).
- **Valid `missedSlides` Guard:** Strips any slide number outside `1..totalSlides` or flagged as `logistics`.
- **Whitespace + Zod Guard:** 1x self-healing retry on `gpt-6-luna`; no cross-model fallback.

## 3. Real-World Edge Cases Handled
| Edge Case | Guard Behavior |
| :--- | :--- |
| **Student submits empty board & no speech/text** | Short-circuit BEFORE calling AI → show gentle **3almny** prompt: *"Try speaking, typing, or sketching at least 1 idea first!"* |
| **Student draws ONLY (no mic/text)** | Allow submission! Pass `[No spoken text — evaluate board drawing only]` so Vision model grades the sketch fairly. |
| **Student speaks/types ONLY (no drawing)** | Allow submission! Pass board text notes so quiet/non-drawing learners aren't blocked. |
| **Browser has no Web Speech API (Firefox / older Safari)** | Auto-switch gracefully to **Mute + YouTube `CC` Captions** for AI voice and **Type-Instead-of-Mic** box for student answers — zero crashes! |
| **Student asks 5 Q&A questions on the same topic** | Margin allocator stacks Q&A boxes vertically (`Q&A #1`, `Q&A #2`...) with clean 24px spacing and pans viewport smoothly. |
| **Student pauses mid-sentence & clicks Resume** | Playback saves the current beat + audio fraction and resumes *inside* the paused sentence, without replaying the whole beat or redrawing previous nodes. |
| **Student clicks Prev / Next** | Moves exactly one spoken beat (within the current step, then across step boundaries) — never skips a whole section. Prior beats stay visible as base context. |
| **User drags/edits AI notes on board** | Auto-save preserves user edits; subsequent AI steps append to clean new coordinates without overwriting user strokes. |
