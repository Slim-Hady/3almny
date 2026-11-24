# FR-3: Isometric 2.5D Visual Lesson — Harness

## Software Pipeline
The `/api/lessons/[pdfId]` route calls one harness method:
```ts
const blueprint = await harness.run("visual_lesson", {
  pdfId,
  slides,
  schema: VisualLessonBlueprintSchema,
  cacheKey: `visual_lesson:${pdfId}:v1`,
});
```

## What the Harness Handles Automatically
1. **DB Cache Hit:** Returns saved `VisualLessonBlueprint` in `< 50ms` (`$0` AI cost).
2. **Session Header:** Sends `x-opencode-session: pdf_<pdfId>` to OpenCode Go for prompt caching.
3. **Graph Integrity Validator:** Runs a custom post-Zod check ensuring every arrow/packet points to valid node IDs.
4. **Failover & Self-Heal:** Auto-retries once on schema error, switches to Gemini Free on `429`, and falls back per-slide to `clean_reference` if needed.

Full harness details: [docs/ai/2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md).
