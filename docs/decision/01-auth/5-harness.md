# FR-1: Authentication & Access — Harness

`FR-1` does **not** call any AI model. Its harness role is **identity & quota boundary enforcement**:

- **Boundary Invariant:** Every protected API route parses the signed `HttpOnly` JWT cookie via `requireAuth()` middleware and binds `userId` to the request context before the AI Harness executes.
- **Demo Mode Boundary:** Unauthenticated `guest` requests are isolated to read-only pre-loaded demo fixtures so visitors cannot consume OpenCode Go or R2 quotas.
- **Telemetry Link:** Every `ai_telemetry` log tags `userId` so per-user rate limits (`20 chat/min`, `5 uploads/hr`) and quota auditing work cleanly.

See [docs/ai/6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md).
