# FR-4: Excalidraw Whiteboard Tutor — Guards

## Layout & Anti-Overlap Guards (Software)
- **Deterministic Coordinate Allocator:** Tracks occupied `(x, y, width, height)` rectangles for every topic frame (`01`, `02`, `03`...) and places Q&A boxes in guaranteed open margin slots next to the active topic.
- **Label Length Guard:** Clips/wraps Excalidraw box labels (`max 80 chars per node`) so text never overflows boxes.

## AI & Prompt Guards
- **Slide-Grounded Q&A & Grading:** Prompt forces citing slide numbers; if the student asks off-topic, AI notes it clearly instead of hallucinating.
- **Empty Sketch / Mic Guard:** If the student submits with an empty board and empty text, prompt them kindly before calling the LLM (saves quota).
- **DeepSeek Whitespace + Zod Guard:** All JSON outputs validated via Zod with 1x auto-retry.
- **Auto-Save Guard:** Debounced auto-save every 5 seconds + after every AI draw/Q&A event so browser refresh never wipes the board.
