# FR-6: Colorful Cheat Sheet — Harness

## Software Pipeline
The `/api/cheatsheet/[pdfId]` route runs:
```ts
const sheet = await harness.run("cheat_sheet", {
  pdfId,
  slides,
  schema: CheatSheetSchema,
  cacheKey: `cheat_sheet:${pdfId}:v1`,
});
```

## Post-Harness Software Steps
1. **Cache in DB:** Stored per `pdfId` so re-downloading or re-opening is instant (`$0`).
2. **Masonry/Grid PDF Export:** Renders the color-coded cards with KaTeX math in our Warm Paper Neo-Brutalist print layout and streams a print-ready `.pdf` download.

Full harness details: [docs/ai/2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md).
