# FR-7: Slide Chatbot — Harness

## Software Pipeline
The `/api/chat/[pdfId]` route runs the harness in **streaming mode**:
```ts
const stream = await harness.stream("slide_chat", {
  pdfId,
  sessionId: `chat_${pdfId}_${userId}`, // OpenCode Go prompt caching!
  activeSlide,
  activeSlideImageUrl,
  highlightedText,
  history: last6Messages,
  message,
});
```

## What the Harness Handles Automatically
1. **Prompt Prefix Caching:** Uses a stable `x-opencode-session` per `(pdfId, userId)` so OpenCode Go caches the lecture outline across follow-up questions.
2. **Streaming SSE Response:** Streams tokens directly to the split-screen UI so the student sees words appear within `< 1 second`.
3. **Auto-Failover:** If OpenCode Go returns `429` or `5xx`, seamlessly streams from `gemini-3.5-flash-lite` (Gemini Free).
4. **Persistence:** Once the stream finishes, saves both the student message (tagged with `slideNumber`) and the AI answer to PostgreSQL.

Full harness details: [docs/ai/2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md).
