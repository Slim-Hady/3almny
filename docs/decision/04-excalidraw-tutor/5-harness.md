# FR-4: Excalidraw Whiteboard Tutor — Harness

## Software Pipeline
Three clean harness tasks power all 3 Excalidraw modes:
1. `harness.run("excalidraw_plan", { pdfId, slides })` → **Cached once per PDF**, converted by our software **Excalidraw Layout Compiler** into real `@excalidraw/excalidraw` JSON elements with numbered topic frames.
2. `harness.run("excalidraw_qa", { pdfId, activeTopic, question })` → Fast uncached call; software **Open-Zone Finder** inserts the Q&A box cleanly beside the active topic frame.
3. `harness.run("excalidraw_grade", { pdfId, slides, transcript, boardPngBase64 })` → Multimodal call that validates student speech/text + Excalidraw PNG snapshot and updates the **Exam Readiness Score**.

## Caption & Voice Sync Loop (Frontend Software)
Each step runs: **Draw elements onto Excalidraw → Show `spokenScript` in bottom `CC` bar → Speak via TTS (unless Muted) → Auto-save board state**.

Full harness details: [docs/ai/2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md).
