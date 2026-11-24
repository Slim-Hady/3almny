# FR-5: Summary (Detailed & Fast) — Harness

## Software Pipeline
The `/api/summary/[pdfId]` route runs:
```ts
const summary = await harness.run("summary", {
  pdfId,
  mode, // "detailed" | "fast"
  slides,
  schema: mode === "detailed" ? DetailedSummarySchema : FastSummarySchema,
  cacheKey: `summary:${pdfId}:${mode}:v1`,
});
```

## Post-Harness Software Steps
1. **Image Injection (Detailed Mode):** Maps each `section.slideNumbers` → signed Cloudflare R2 slide PNG URLs.
2. **DB Cache:** Stores generated JSON per `(pdfId, mode)` so switching between Detailed and Fast or re-downloading PDF costs `$0`.
3. **PDF Renderer:** Feeds the cached JSON + R2 images into our Warm Paper HTML print template and exports a clean downloadable `.pdf`.

Full harness details: [docs/ai/2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md).
