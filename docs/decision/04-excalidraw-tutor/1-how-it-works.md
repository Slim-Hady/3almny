# FR-4: Excalidraw Whiteboard Tutor — How It Works

## Flow Diagram

```mermaid
flowchart TB
    PDF["Parsed Lecture Slides"] --> TP["1. Topic Planner AI<br/>Groups slides into ordered Topics<br/>01, 02, 03..."]
    TP --> EX["2. Real Excalidraw Canvas<br/>Numbered Topic Frames + Ordered Sub-Notes"]
    EX --> M1["Mode 2.1: Live Tutor<br/>TTS + CC Captions + Progressive Draw"]
    EX --> M2["Mode 2.2: Guided Check<br/>Pause → Student Mic/Type/Draw → AI Grades"]
    EX --> M3["Mode 2.3: Teach It Back<br/>Fresh Board → Student Explains → Readiness Score"]
    M1 -->|"Pause and Ask"| QA["Coordinate Finder<br/>Places Q&A Box beside Active Topic Frame"]
    EX --> Save["Auto-Save to DB + Download .excalidraw"]
```

## Why It Works Like This
- **Numbered Topic Frames (`01`, `02`, `03`) + Ruled "Tutor's Notes" Pad:** Every topic frame pairs an expressive hand-drawn **Visual Sketch Zone** (nodes, doodles, curved arrows with warm-paper pill labels, pencil underlines/circles/highlights) with a dedicated **Ruled Tutor's Notes Paper Pad** below it where the tutor writes complete, color-coded handwritten explanations (`Def:`, `Why:`, `e.g.`, `Eq:`, `Trap!`) for every step — eliminating sparse 2-word boxes.
- **Live Pen-Writing Engine (`pen-engine.ts` + `AlmyPenCursor.tsx`):** Instead of snapping elements onto the canvas all at once, an animated felt-tip/highlighter pen cursor moves across the Excalidraw canvas drawing freedraw strokes point-by-point, extending arrows smoothly, and writing Tutor's Notes line-by-line (plus Q&A cards and graded Mentor Review cards) while smoothly gliding the camera from diagram to notes.
- **Script-First YouTube Captions (`CC`):** AI generates the spoken text first, then feeds it to both Neural TTS and the bottom `CC` pill—guaranteeing zero caption typos and silent-library support when muted.
- **Zero-Overlap Coordinate Engine (`layout.ts`):** Software computes doodle-aware AABB node repulsion, detached warm-paper pill arrow labels with 2-stage radial collision avoidance, and collision-checked diagram callouts (auto-promoting crowded callouts into the ruled Tutor's Notes pad).
- **Organized Pen-and-Paper Practice Across All 3 Modes:**
  - *Mode 1 (Live Tutor):* Live pen-written diagrams + ruled Tutor's Notes + pen-written Col 3 Pause & Ask cards.
  - *Mode 2 (Guided Check):* Includes an on-board **"Sketch on Board"** green ruled mini-pad in Col 3 with non-blocking prompt banner, multimodal PNG + voice/text grading, and a handwritten **Mentor Review Card** written live onto the board.
  - *Mode 3 (Teach It Back):* Locked left Speaking Outline + organized, lightly ruled **Topic Sketch Pads** on the right workspace + live Mentor Checklist coverage pills + a handwritten **Mentor Review Card** written live beside the student's sketches after grading.
