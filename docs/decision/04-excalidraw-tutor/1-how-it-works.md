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
- **Beat-Locked 1-to-1 Speech & Drawing (`excalidraw_plan_v8` + `beat-compiler.ts`):** Every teaching step consists of explicit ordered `beats[]` where each beat pairs `say` (1–2 conversational mentor sentences) directly with `draw` (one atomic visual action across 23 primitives: `component_card` with nested `chips[]`, `connect_arrow` with overhead-arch payload pills, `formula_block` + `formula_callout`, `table_setup` + progressive `table_row`, `timeline_setup` + `timeline_step`, `stack_layer`, `graph_setup` + multi-curve `graph_curve` + `graph_marker`, `memory_strip` + `memory_pointer`, `tree_root` + `tree_branch`, `cycle_stage`, beat-by-beat `worked_given` → `worked_step` → `worked_answer`, `mentor_callout`, `emphasis_mark`, and `point_at`). Every beat compiles into a deterministic `CompiledBeatSlice` (`elementIds`, `focusBounds`, `pointTargetBounds`, `penPhaseLabel`, `mood`), eliminating heuristic voice-to-drawing drift.
- **Full-Width Mentor Studio Canvas (`board_v9_mentor_studio`, `Col 2 = 1280px`):** Replaces cramped 50/50 split boxes + prose walls with a spacious, full-width visual stage across 11 scene archetypes, tactile drop shadows, nested sub-component chips, crisp Excalidraw stroke mini-icons, and a 4-stage pedagogy arc (intuition → mechanism → comparison/dissection → beat-by-beat worked example) covering `>= 85%` of study slides.
- **Fast Pooled Neural TTS + Real Edge `WordBoundary` Sync (`/api/v1/tts` + `speech.ts`):** Uses fast Standard Neural voices (`en-US-BrianNeural`, `en-US-EmmaNeural`, `en-US-GuyNeural`, `en-US-JennyNeural`), a 3-slot concurrent warm `MsEdgeTTS` socket pool per voice, `GET /api/v1/tts?voice=...` early warm-up, a 500-clip server LRU + 120-clip client Blob cache, and a 3-beat sliding prefetch window crossing step boundaries. Real `WordBoundary` millisecond offsets arrive in `X-TTS-Timings` for crisp karaoke captions and millisecond-locked pen pacing (~300ms Play-to-SPEAKING startup, ~18ms server cache hit).
- **Nib-Calibrated Illustrated SVG Studio Pen & Laser Pointer (`AlmyPenCursor.tsx` + `pen-engine.ts`):** Replaces legacy dot/stick cursors with a custom 52×52 SVG Whiteboard Marker (`sketch`/`arrow`), Fine-Liner Stylus (`write`), Chisel Highlighter (`highlight`), and pulsing Mentor Laser Pointer (`point`), calibrated precisely to its `(0, 0)` nib tip with `buildCompiledBeatDrawSequences` and live `BEAT X/Y` + `penPhaseLabel` badges in `ExcalidrawCaptionBar.tsx`.
- **Zero-Overlap Coordinate Engine (`beat-compiler.ts` + `layout.ts`):** Deterministic collision-free slot pre-scan, automatic overhead/underneath arch arrow routing when horizontal card gutters are narrower than payload pills, and `auditCompiledBoardOverlaps` verifying zero collisions across all visual elements.
- **Organized Pen-and-Paper Practice Across All 3 Modes:**
  - *Mode 1 (Live Tutor):* Beat-locked parallel voice + live SVG pen choreography across full-width visual scenes, beat-by-beat worked examples, and Col 3 Pause & Ask cards.
  - *Mode 2 (Guided Check):* Includes an on-board **"Sketch on Board"** green ruled mini-pad in Col 3 with non-blocking prompt banner, multimodal PNG + voice/text grading, and a handwritten **Mentor Review Card** written live onto the board.
  - *Mode 3 (Teach It Back):* Locked left Speaking Outline + organized, lightly ruled **Topic Sketch Pads** on the right workspace + live Mentor Checklist coverage pills + a handwritten **Mentor Review Card** written live beside the student's sketches after grading.
