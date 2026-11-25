# FR-3: Isometric 2.5D Visual Lesson — Harness

## Harness Call
```ts
const blueprint = await harness.run("visual_lesson", {
  pdfId,
  justInTimeContext: { studySlidesOnly, totalSlides },
  schema: VisualLessonBlueprintSchema,
  invariants: [validateSvgGraphLinks, rejectLogisticsModules, clampSlideNumbers],
  cacheKey: `visual_lesson:${pdfId}:v2`,
});
```

## Enforceable Harness Contract
- **Just-in-Time Context:** Strips blank & `logistics` slides *before* the prompt so attention stays 100% on learnable concepts.
- **Boundary Invariants:**
  1. `validateSvgGraphLinks`: Every `arrow.from` / `arrow.to` and `packet.pathId` exists in `step.sceneState.nodes[]` (max 6 nodes).
  2. `rejectLogisticsModules`: Rejects any leaked `"Grading"` / `"Course Overview"` / `"Office Hours"` module.
  3. `clampSlideNumbers`: Every cited slide is within `1..totalSlides`.
- **Remediation-Injected Self-Healing:** On violation, harness retries once with the exact actionable fix (e.g., *"Arrow #2 points to missing node 'cache_2'. Valid IDs: ['client','server','db']. Fix arrow.to or add 'cache_2'."*). If one module still fails, only that module degrades cleanly to `flashcard_deck`.
- **Cache & Telemetry:** Sends `x-opencode-session: pdf_<pdfId>`, caches validated JSON in PostgreSQL (`$0` re-open), and logs `retryCount` + `invariantFailures` to `ai_telemetry`.

Full harness internals: [docs/ai/6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md).
