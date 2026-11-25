# FR-6: Colorful Cheat Sheet — Harness

## Harness Call
```ts
const sheet = await harness.run("cheat_sheet", {
  pdfId,
  justInTimeContext: { studySlidesOnly },
  schema: CheatSheetSchema,
  invariants: [enforcePageFitDensity, validateCategoryPalette],
  cacheKey: `cheat_sheet:${pdfId}:v2`,
});
```

## Enforceable Harness Contract
- **Just-in-Time Context:** Pre-strips `logistics` and `isBlank` slides so every token focuses on high-yield exam formulas, definitions, steps, and traps.
- **Boundary Invariants:**
  1. `enforcePageFitDensity`: `cards.length` in `2..14`, `<= 4 bullets` per card, `<= 130 chars` per bullet (guarantees crisp 1–2 page print fit).
  2. `validateCategoryPalette`: Every card maps to one of the 5 allowed theme categories (`formula`, `definition`, `exam_trap`, `steps`, `comparison`).
- **Remediation-Injected Self-Healing:** If a card overflows (e.g. 7 bullets), harness retries once with: *"Card #4 has 7 bullets (max 4). Condense into <= 4 crisp bullets, each <= 15 words."*
- **Post-Harness Software:** Caches JSON in PostgreSQL (`$0` repeat export), renders Warm Paper multi-column grid PDF, and logs `ai_telemetry`.

Full harness internals: [docs/ai/6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md).
