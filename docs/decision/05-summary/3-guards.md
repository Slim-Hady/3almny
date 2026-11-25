# FR-5: Summary (Detailed & Fast) — Guards & Edge Cases

## 1. Input Guards
- **Per-PDF Isolation:** Strictly one `pdfId` per generation call. Multi-PDF requests execute sequentially (`1 → 2 → 3`).
- **Context Hygiene:** Strips blank pages and repeated footers before building prompt payload.

## 2. Output & PDF Export Guards
- **Valid `slideNumbers` & `primaryImageSlide` Guard:** Software validates every slide index is within `1..totalSlides` before signing R2 PNG URLs (prevents broken images in HTML & exported PDF!).
- **DeepSeek Whitespace Guard + Zod Self-Healing Retry:** Rejects empty `"   "` replies, validates full schema via Zod, retries once with exact error, falls back to `gemini-3.5-flash-lite`.
- **KaTeX Safety Guard:** Invalid LaTeX equations gracefully render in a styled monospace box instead of crashing PDF export.

## 3. Edge Cases Handled
| Edge Case | Guard Behavior |
| :--- | :--- |
| **Huge 100-Slide Lecture** | Splits into topic chunks of ~35 slides, merges `sections[]` in order, and guarantees PDF pagination breaks cleanly *between* cards (`break-inside: avoid`) so slide images never slice in half! |
| **Incremental Reveal Slides (Slides 10, 11, 12)** | Merges them into one section and embeds `primaryImageSlide: 12` (the complete version) instead of printing 3 nearly identical images. |
| **All-Logistics / Syllabus PDF** | Renders `logisticsNote` cleanly without crashing on empty `sections[]`. |
| **Broken / Missing R2 Slide Image** | Falls back to a clean bordered placeholder badge (`Slide X`) instead of failing PDF generation. |
| **PDF Download Timeout on Slow Network** | Caches rendered summary JSON in DB so clicking **Download PDF** again regenerates the print file locally in `< 2s` with `$0` AI calls. |
