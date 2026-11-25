# FR-4: Excalidraw Whiteboard Tutor — Harness

## Three Harness Contracts
1. **Topic Plan (Cached once per PDF):** `harness.run("excalidraw_plan", { pdfId, studySlides, cacheKey })`
   - Software **Layout Compiler** turns numbered topics (`01`, `02`, `03`) into collision-free `@excalidraw/excalidraw` frames.
2. **Pause & Ask Q&A (Just-in-Time):** `harness.run("excalidraw_qa", { pdfId, activeTopicSlides, outline, question })`
   - Passes ONLY active topic slides + compact outline (not all 80 slides!) for `< 1.5s` latency; software **Margin Allocator** drops the Q&A box beside the active topic frame.
3. **Rubric Sketch Grader:** `harness.run("excalidraw_grade", { pdfId, targetSlides, transcript, boardPngBase64 })`
   - Pairs PNG snapshot + transcript for neutral weighted rubric grading.

## Enforceable Invariants & Remediation Self-Healing
- **Rubric Arithmetic Invariant:** Verifies `readinessScore === accuracy + coverage + logic + clarity`. If off, software auto-recomputes or retries with: *"rubricScores sum to 74, but readinessScore was 82. Align readinessScore with exact sum."*
- **Label Fit Invariant:** Clips/remediates any board node `> 60 chars` so handwritten Excalidraw boxes never clip.
- **Voice + CC Sync Loop:** Draw nodes → show `spokenScript` in bottom `CC` bar → speak via TTS (unless Muted) → auto-save board + log `ai_telemetry`.

Full harness internals: [docs/ai/6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md).
