# 2. Central AI Harness Architecture (v2)

Built on **Harness Engineering** principles (*Ryan Lopopolo, OpenAI 2026*): **humans steer invariants, the harness enforces boundaries and self-heals failures, and models execute**.

Every AI feature calls one central TypeScript module (`lib/ai/harness.ts`). The harness reads `AI_PROVIDER` and dispatches to either OpenCode Go or the Gemini API. Slide Vision OCR uses the same provider selection.

---

## The 6 Harness Pillars

1. **Just-in-Time Context Assembly:** Feed each task only the exact context it needs (e.g., active slide + neighbors + outline for chat; filtered study slides for Visual Lesson) — never noisy full-app dumps.
2. **Enforceable Boundary Invariants:** Validate every AI reply with **Zod + domain invariants** (graph links, score arithmetic, slide bounds, node limits) at the boundary.
3. **Remediation-Injected Self-Healing:** When an invariant fails, the harness injects a **concrete fix instruction** back into the retry prompt (not a cryptic error string) so the model repairs its output on the first retry.
4. **Explicit Provider Routing:** `AI_PROVIDER=opencode` selects `gpt-6-luna`; `AI_PROVIDER=gemini` selects `GEMINI_MODEL`. There is no cross-provider failover, so failures are surfaced rather than silently switching providers.
5. **Zero-Cost Per-PDF Caching:** Validated blueprints save to PostgreSQL (`pdfId + task + promptVersion`) so repeat opens return in `< 50ms` for `$0`.
6. **Built-In Telemetry & Feedback Loop:** Every call logs latency, tokens, retries, and invariant hits to `ai_telemetry` so failures are promoted into permanent guards ([6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md)).

---

## Request Lifecycle

```mermaid
sequenceDiagram
    participant F as Feature Route
    participant H as AIHarness
    participant DB as Postgres Cache and Telemetry
    participant P as Provider selected by AI_PROVIDER

    F->>H: run(task, pdfId, payload)
    H->>DB: Check cache (pdfId, task, promptVersion)
    alt Cache Hit
        DB-->>H: Cached validated JSON
        H->>DB: Log telemetry (cacheHit=true, $0)
        H-->>F: Instant typed response
    else Cache Miss
        H->>H: Assemble Just-in-Time Context + XML Guard
        H->>P: Call configured provider and model
        H->>H: Check Zod + Domain Invariants
        alt Invariant Violated or Empty Whitespace
            H->>P: 1x Self-Heal Retry (with Remediation Hint)
        end
        H->>DB: Save Cache + Log ai_telemetry
        H-->>F: Return Safe Typed Data
    end
```

---

## Task Routing Map (1-File Config)

```ts
// Every task uses the provider selected in .env.
// AI_PROVIDER=opencode
// Or AI_PROVIDER=gemini with GEMINI_MODEL=gemini-3.5-flash
```

- **Provider-specific credentials:** configure `OPENCODE_API_KEY` or `GEMINI_API_KEY` for the selected provider.
- **No cross-provider fallback:** a failure on Gemini remains a Gemini failure; OpenCode is not called unless selected explicitly.
- **One provider for text and Vision:** `ocr-slide.ts` dispatches both batched and single-slide OCR through the selected provider adapter.
