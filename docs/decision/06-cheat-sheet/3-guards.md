# FR-6: Colorful Cheat Sheet — Guards & Edge Cases

## 1. Input Guards
- **Per-PDF Isolation:** Strictly 1 lecture PDF per cheat sheet; multi-PDF jobs run sequentially (`1 → 2 → 3`).
- **Logistics Pre-Strip:** Removes slides tagged `logistics` or `isBlank` before prompt injection.

## 2. Output & Page-Fit Guards (Zod + Layout Engine)
- **Strict Density Guard:**
  - `cards.length` bounded `3..14`.
  - Each card `title <= 55 chars`, `bullets.length <= 4`, each bullet `<= 130 chars`.
  - `category` must match the 5 allowed color-mapped enum values.
- **Whitespace Guard + 1x Retry on `gpt-6-luna` (no cross-model fallback).**
- **KaTeX Safe Fallback:** Any malformed LaTeX renders in clean monospace instead of breaking PDF rendering.

## 3. Edge Cases Handled
| Edge Case | Guard Behavior |
| :--- | :--- |
| **Very Short Lecture (3–5 slides)** | Allows `cards.length` down to `2–4` cards and cleanly fits onto **1 single crisp A4 page** (never invents padded filler cards!). |
| **Dense 90-Slide Lecture** | Strict `max 14 cards` + `<= 15 words/bullet` caps force true distillation onto **2 tight print pages** instead of spilling into an ugly 8-page doc. |
| **Pure Theory Lecture (Zero Math Equations)** | `equationsLatex: []` omits formula boxes cleanly without leaving blank whitespace. |
| **Print / Color-Printer Safety** | CSS print rules set `print-color-adjust: exact` + `break-inside: avoid` so pastel Neo-Brutalist card colors print cleanly without splitting cards across page breaks. |
