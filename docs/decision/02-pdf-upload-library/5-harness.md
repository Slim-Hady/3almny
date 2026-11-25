# FR-2: PDF Upload & Library — Harness

## Harness Call
Triggered **only** when `pdf.js` flags a slide with `rawText.length < 30` **OR** `hasEmbeddedVisual === true`:
```ts
const ocr = await harness.run("ocr_slide", {
  pdfId,
  slideNumber,
  justInTimeContext: { rawText, slideImageUrl, totalSlides },
  schema: OcrSlideSchema,
  promptVersion: "v2",
});
```

## Enforceable Harness Contract
- **Just-in-Time Context:** Passes ONLY the single target slide's PNG + its local `<local_text>` snippet (never the full PDF).
- **Boundary Invariants:**
  - `slideCategory` must be `"study_content" | "logistics"`.
  - If `hasEmbeddedVisual === true` and `isBlank === false`, `diagramDescription` must be non-empty (`>= 20 chars`).
- **Remediation-Injected Retry:** If `diagramDescription` is missing on a visual slide, harness retries once with: *"Slide has an embedded visual, but diagramDescription was empty. Fully describe every node, label, arrow, and axis visible in the image."*
- **Batch Throttle & Telemetry:** Max 3 OCR calls in flight; caches straight to `slides` table (`$0` re-run); logs `ocr_slide` latency & token count to `ai_telemetry`.

Full harness internals: [docs/ai/2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md).
