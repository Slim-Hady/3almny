# FR-2: PDF Upload & Library — Guards & Edge Cases

## 1. File & Upload Guards
- **Strict PDF Validation:** Verify both `.pdf` MIME type AND magic bytes (`%PDF-`) — rejects renamed `.exe`/`.docx`/corrupt files.
- **Max Size Cap:** Hard limit of **20 MB** enforced on frontend, backend presigned R2 URL, and multipart handler.
- **Ownership Guard:** JWT `userId` must own `pdfId` for viewing, re-processing, or deleting.

## 2. Extraction & OCR Edge-Case Guards
| Edge Case | Guard Behavior |
| :--- | :--- |
| **Password-protected / encrypted PDF** | Detect on parse → mark status `Failed` with clear message: *"This PDF is password-protected. Unlock and re-upload."* |
| **Corrupted or 0-page PDF** | Reject immediately before creating DB workspace or calling AI. |
| **Slide with digital title + pasted diagram** | 2-signal trigger (`rawText.length < 30` **OR** `hasEmbeddedVisual === true`) guarantees diagram is captured by Vision OCR. |
| **University logo repeated on every slide** | Deduplicate image hashes/sizes appearing on `> 50%` of pages so logos do NOT trigger unnecessary OCR calls! |
| **Huge PDF (> 100 slides)** | Process in safe batches of 20 pages; cap OCR concurrency to 3 slides at a time so RPM stays smooth. |
| **Incremental animation slides (5 near-identical slides)** | Keep all PNGs in R2, flag high text-overlap (`> 85%`) slides with `isIncrementalReveal: true` so downstream prompts merge them cleanly. |
| **OCR fails on 1 single page** | Zod fallback stores local `rawText` + `slideImageUrl` and logs warning — never blocks the other 49 slides from reaching `Ready`. |
