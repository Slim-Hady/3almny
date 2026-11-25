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
- **Numbered Topic Frames (`01`, `02`, `03`):** On a 30-slide lecture, grouping slides into numbered topic zones (connected by arrows when related, spaced apart when independent) keeps the whiteboard readable when zoomed out.
- **Script-First YouTube Captions (`CC`):** AI generates the spoken text first, then feeds it to both Browser TTS and the bottom `CC` pill—guaranteeing zero caption typos and silent-library support when muted.
- **Smart Coordinate Engine (Software, Not AI):** Software calculates exact `(x, y)` bounding boxes for each topic frame and Q&A box so AI notes **never overlap**.
- **Vision + Text Grading:** In *Guided Check* and *Teach It Back*, Excalidraw exports a PNG snapshot of the student's drawing + their voice/typed text so AI grades **both** explanation and diagram!
