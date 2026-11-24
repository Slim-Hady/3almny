# FR-6: Colorful Cheat Sheet — Guards

## Input Guards
- **Per-PDF Isolation:** Strictly 1 lecture PDF per cheat sheet (multi-PDF selection runs `1 → 2 → 3` separately).
- **Anti-Injection:** Lecture slides wrapped inside `<lecture_slides>` tags.

## Output Guards
- **Density & Page-Fit Guard (Zod):**
  - `cards.length` bounded between `4` and `14`.
  - Each card `bullets.length <= 5` and max `140 chars` per bullet (prevents ugly page overflow when printing!).
  - `category` must match the 5 allowed color-coded enum values.
- **DeepSeek Whitespace Guard + 1x Auto-Retry:** Catches empty JSON responses and retries cleanly.
- **LaTeX Fallback Guard:** Safe KaTeX rendering so one bad formula never breaks the PDF export.
