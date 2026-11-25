# FR-2: PDF Upload & Library — Harness

## Software Role
When the upload worker detects a scanned slide (`< 30 chars`) **or** an embedded diagram (`hasEmbeddedVisual`), it calls:
```ts
harness.run("ocr_slide", { pdfId, slideNumber, imageUrl })
```
- **Caching:** OCR results are saved straight into the `slides` table—never re-run on future opens.
- **Batch Throttle:** Processes scanned slides max 3 at a time so RPM limits stay safe.
- **Fail-Safe:** If OCR fails on one page, the rest of the PDF still completes and marks `Ready` using the rendered slide image.

See full harness internals in [docs/ai/2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md).
