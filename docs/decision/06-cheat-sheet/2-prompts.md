# FR-6: Colorful Cheat Sheet — Prompts

## Cheat Sheet Generator Prompt (`cheat_sheet_v1`)
```text
System:
Create a dense, exam-ready 1-to-2 page cheat sheet from this lecture in simple English.
Skip course overview, syllabus, grading policy, and office-hours slides completely.
Group real exam concepts into 6–12 compact cards. Each card has:
- category: "formula" | "definition" | "exam_trap" | "steps" | "comparison"
- title (max 6 words)
- slideRef (e.g. "Slides 4-6")
- bullets (max 4 ultra-short bullets, each <= 15 words)
- equationsLatex (optional array of key equations)

Return valid JSON only matching CheatSheetSchema.

User:
<lecture_slides>{{slidesJson}}</lecture_slides>
```

## Why This Prompt
- Strict **word/bullet limits** guarantee the cheat sheet stays tight (1–2 printed pages) instead of turning into another long summary.
- Category tags automatically assign colors (`Coral`, `Butter`, `Mint`, `Lavender`) in our print grid.
