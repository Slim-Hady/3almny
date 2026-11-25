# FR-3: Isometric 2.5D Visual Lesson — How It Works

## Flow Diagram

```mermaid
flowchart LR
    S["Parsed Slides<br/>(Text + Diagram Descriptions)"] --> FLT["1. Logistics Filter<br/>Drops Syllabus, Grading, Office Hours"]
    FLT --> AI["2. Topic Folder Splitter<br/>and Timeline Planner AI"]
    AI --> JSON["Strict Folder + Scene JSON<br/>(Cached in DB)"]
    JSON --> SB["Left Sidebar:<br/>Collapsible Topic Folders<br/>(Or 1 Flat Item if Short)"]
    JSON --> R{"Study Content Type?"}
    R -->|"Visualizable first"| E["2.5D Morphing SVG Engine<br/>(5 Isometric Templates + Framer Motion)"]
    R -->|"Plain verbal concept"| FC["Interactive Flip Flashcard Deck<br/>(Active Recall Front and Back)"]
    E --> P["Playback Controls<br/>Play, Pause, Replay, Timeline"]
    E --> D["Draw-to-Unlock Check<br/>(Every 1-2 Steps)"]
```

## Why It Works Like This
- **Zero fluff (No grading/overview slides):** Course syllabus, grading weights, office hours, and "Thank You" slides are completely removed before generating the Visual Lesson.
- **Creative Left Folder Sidebar *(Algo Lab / System Design style)*:** Multi-topic lectures automatically organize into collapsible **Topic Folders → Sub-Topics** on the left. If a PDF is short (1 topic or 1 slide), it stays clean as a single flat lesson item without forced folders.
- **Visualize first, Interactive Flashcards second:** We visualize every concept we can in 2.5D. When a genuine exam concept is purely verbal/definitional, turning it into a **Flip Flashcard Deck** (`Front Question` ↔ `Back Answer`) keeps learning active instead of passive reading!
- **AI writes JSON, NEVER raw SVG:** Our React/Framer Motion engine morphs one persistent 2.5D scene across steps (cubes drop in, arrows self-draw, packets travel) and caches the JSON per PDF for `$0` re-opens.
