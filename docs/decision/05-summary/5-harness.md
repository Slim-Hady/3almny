# FR-5: Summary (Detailed & Fast) — Harness

## Harness Call
```ts
const summary = await harness.run("summary", {
  pdfId,
  mode, // "detailed" | "fast"
  justInTimeContext: { slides, totalSlides },
  schema: mode === "detailed" ? DetailedSummarySchema : FastSummarySchema,
  invariants: [validateSlideIndices, validatePrimaryImageSlide],
  cacheKey: `summary:${pdfId}:${mode}:v2`,
});
```

## Enforceable Harness Contract
- **Just-in-Time Context:** Strips blank pages and repeated footers before synthesis; chunks lectures `> 50` slides safely.
- **Boundary Invariants:**
  1. `validateSlideIndices`: Every `slideNumbers[]` and `primaryImageSlide` must lie within `1..totalSlides`.
  2. `nonEmptyDetailedExplanation`: Every section has a non-empty `simpleExplanation` and at least 1 bullet.
- **Remediation-Injected Self-Healing:** If `primaryImageSlide` is out of bounds or DeepSeek returns whitespace, harness injects: *"primaryImageSlide=45 exceeds totalSlides=32. Choose a valid slide from 1..32."* (1x retry → Gemini Free fallback).
- **Post-Harness Software:** Injects signed Cloudflare R2 slide PNGs deterministically, caches JSON in PostgreSQL (`$0` re-download), exports PDF, and logs `ai_telemetry`.

Full harness internals: [docs/ai/6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md).
