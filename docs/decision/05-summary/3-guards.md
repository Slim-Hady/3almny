# FR-5: Summary (Detailed & Fast) — Guards

## Input Guards
- **Per-PDF Isolation:** Only slides from one `pdfId` are passed per call.
- **Anti-Injection:** Lecture text is isolated inside `<lecture_slides>` tags.

## Output Guards
- **Valid `slideNumber` Guard:** Software checks every returned `slideNumbers` entry is between `1` and `pdf.totalSlides` before fetching its R2 PNG URL (prevents broken images!).
- **DeepSeek Whitespace Guard:** Rejects empty/whitespace-only responses and triggers automatic retry/fallback.
- **Zod Schema Guard:** Validates `DetailedSummarySchema` or `FastSummarySchema` with 1x auto-retry on mismatch.
- **KaTeX Safety Guard:** Malformed LaTeX strings fall back cleanly to monospace text instead of crashing PDF generation.
