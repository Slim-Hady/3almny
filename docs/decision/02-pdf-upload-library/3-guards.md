# FR-2: PDF Upload & Library — Guards

## File & Storage Guards
- **Strict File Type:** Accept only `application/pdf` (check both extension and PDF magic bytes `%PDF-`).
- **Max Size Limit:** Hard cap at **20 MB** on both frontend and backend presigned URL policy.
- **Page Cap Protection:** Warn if a PDF exceeds 120 pages (still allowed, processed in safe slide batches).
- **Ownership Guard:** Only the owning `userId` can view, process, or delete a `pdfId`.

## OCR AI Guards (Scanned & Diagram Slides)
- **2-Signal Trigger (100% Content Coverage):** Call Vision OCR if `rawText.length < 30` **OR** `hasEmbeddedVisual === true` (ignoring small images repeated across >50% of slides, like university logos/footers).
- **Zod Output Guard:** Validates `{ slideText, equationsLatex, diagramDescription }` and falls back to local text + `slideImageUrl` if OCR fails so upload never hangs.
