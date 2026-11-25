# FR-6: Colorful Cheat Sheet (PDF) — How It Works

## Flow Diagram

```mermaid
flowchart LR
    S["Parsed Lecture Slides<br/>(1 PDF Only)"] --> AI["AI Cheat Sheet Extractor<br/>(Definitions, Formulas, Traps, Steps)"]
    AI --> JSON["Structured Color-Tagged JSON<br/>(Cached in DB)"]
    JSON --> T["3almny Multi-Column Grid Template<br/>Warm Paper + Coral, Mint, Butter, Lavender Cards"]
    T --> PDF["1-2 Page Print-Ready PDF Download"]
```

## Why It Works Like This
- **AI picks the content, CSS builds the colorful layout:** Instead of asking AI to design pages (which overflows or looks messy), AI outputs compact, category-tagged cards (`formula`, `definition`, `exam_trap`, `comparison`, `steps`).
- **Matches 3almny's brand palette:** Each card category gets a consistent pastel Neo-Brutalist color from `docs/theme/theme.md`:
  - **Coral** (`#E86F51`) → Exam Traps & Warnings
  - **Butter Yellow** (`#F4D37B`) → Must-Know Formulas & Rules
  - **Sage Mint** (`#B8E0A8`) → Key Definitions & Fast Wins
  - **Lavender** (`#DDD6FE`) → Step-by-Step Algorithms / Comparisons
- **Tight 1–2 page exam density:** Strict character caps keep the sheet compact and print-ready.
