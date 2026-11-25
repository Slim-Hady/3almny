# FR-4: Excalidraw Whiteboard Tutor — Guards & Edge Cases

## 1. Layout & Canvas Guards (Software — Deterministic)
- **Bounding-Box Collision Guard:** Tracks occupied `(x, y, w, h)` frames for `Topic 01, 02, 03...`; places every Q&A box in a guaranteed free right-margin slot beside the active topic frame (never overlapping AI notes or student drawings!).
- **Text-Wrap & Length Guard:** Clips/wraps Excalidraw labels (`max 60 chars` per box) so text never overflows borders.
- **Auto-Save Guard:** Debounced save every 5 seconds + immediate save after each AI step, Q&A box, or grade so page reload/Wi-Fi drop never loses work.

## 2. AI & Rubric Consistency Guards
- **Score Math Guard:** Software verifies `readinessScore === accuracy + coverage + logic + clarity` (recomputes if LLM arithmetic is off by 1–2 points!).
- **Valid `missedSlides` Guard:** Strips any slide number outside `1..totalSlides` or flagged as `logistics`.
- **DeepSeek Whitespace + Zod Guard:** 1x self-healing retry + Gemini Free fallback.

## 3. Real-World Edge Cases Handled
| Edge Case | Guard Behavior |
| :--- | :--- |
| **Student submits empty board & no speech/text** | Short-circuit BEFORE calling AI → show gentle **3almny** prompt: *"Try speaking, typing, or sketching at least 1 idea first!"* |
| **Student draws ONLY (no mic/text)** | Allow submission! Pass `[No spoken text — evaluate board drawing only]` so Vision model grades the sketch fairly. |
| **Student speaks/types ONLY (no drawing)** | Allow submission! Pass board text notes so quiet/non-drawing learners aren't blocked. |
| **Browser has no Web Speech API (Firefox / older Safari)** | Auto-switch gracefully to **Mute + YouTube `CC` Captions** for AI voice and **Type-Instead-of-Mic** box for student answers — zero crashes! |
| **Student asks 5 Q&A questions on the same topic** | Margin allocator stacks Q&A boxes vertically (`Q&A #1`, `Q&A #2`...) with clean 24px spacing and pans viewport smoothly. |
| **Student pauses mid-sentence & clicks Resume** | Playback controller cancels active TTS utterance cleanly and resumes from the paused sub-step index without duplicating already-drawn Excalidraw nodes. |
| **User drags/edits AI notes on board** | Auto-save preserves user edits; subsequent AI steps append to clean new coordinates without overwriting user strokes. |
