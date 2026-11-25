# FR-7: Slide Chatbot — Harness

## Harness Call (Streaming Mode)
```ts
const stream = await harness.stream("slide_chat", {
  pdfId,
  sessionId: `chat_${pdfId}_${userId}`, // Stable OpenCode Go prefix cache
  justInTimeContext: {
    activeSlide,
    activeSlideImageUrl,
    neighborSlides,      // N-1, N+1 only
    referencedSlide,     // Dynamically loaded if user mentions e.g. "Slide 5"
    compactOutline,
    highlightedText,
    history: last6Turns,
  },
  message,
});
```

## Enforceable Harness Contract
- **Just-in-Time Context Assembly:** Never dumps all 80 slides into chat! Dynamically pulls **active slide PNG + text**, immediate neighbors (`N-1`, `N+1`), any explicitly mentioned slide (`"Slide 5"`), and only the last 6 chat turns.
- **Boundary Invariants:**
  - `activeSlide` locked at message-send time and clamped to `1..totalSlides`.
  - Citation post-processor only creates clickable jump-pills for valid `1..totalSlides` citations.
  - Sanitized Markdown + safe KaTeX rendering on stream chunks.
- **Stream Failover & Telemetry:** If OpenCode Go (`deepseek-v4.1-flash`) drops or returns `429`, harness automatically streams from `gemini-3.5-flash-lite` (Gemini Free), persists completed turns to PostgreSQL, and logs latency/tokens/fallback to `ai_telemetry`.

Full harness internals: [docs/ai/6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md).
