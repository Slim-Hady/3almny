# FR-3: Isometric 2.5D Visual Lesson — How It Works

## Flow Diagram

```mermaid
flowchart LR
    S["Parsed Slides\n(Text + Images)"] --> AI["AI Visual Classifier &\nTimeline Planner"]
    AI --> JSON["Strict Scene JSON\n(Cached in DB)"]
    JSON --> R{"Visual Type?"}
    R -->|Visualizable| E["2.5D Morphing SVG Engine\n(5 Isometric Templates + Framer Motion)"]
    R -->|Logistics / Syllabus| C["Clean Reference Card\n(No Fake Diagrams)"]
    E --> P["Playback Controls\nPlay / Pause / Replay / Timeline"]
    E --> D["Draw-to-Unlock Check\n(Every 1–2 Steps)"]
```

## Why It Works Like This
- **AI writes JSON, NEVER raw SVG:** LLMs break coordinates and animations when writing raw SVG. Instead, the AI outputs a **strict step-by-step Scene JSON**, and our hand-crafted React/Framer Motion templates animate it smoothly like *System Design* and *Algo Lab*.
- **One persistent scene morphing across steps:** Cubes drop in with spring physics, arrows self-draw (`stroke-dashoffset`), packets travel along paths, and pseudocode lines highlight in sync—never static flat photos.
- **No fake art:** Logistics slides (syllabus, grading, references) automatically route to `clean_reference`.
- **Cached per PDF:** Generated once and stored in PostgreSQL—re-opening is instant and costs `$0`.
