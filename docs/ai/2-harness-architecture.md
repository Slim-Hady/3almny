# 2. Central AI Harness Architecture (v2)

Built on **Harness Engineering** principles (*Ryan Lopopolo, OpenAI 2026*): **humans steer invariants, the harness enforces boundaries and self-heals failures, and models execute**.

Every AI feature calls one central TypeScript module (`lib/ai/harness.ts`). No UI component or API route ever calls OpenCode Go or Gemini directly.

---

## The 6 Harness Pillars

1. **Just-in-Time Context Assembly:** Feed each task only the exact context it needs (e.g., active slide + neighbors + outline for chat; filtered study slides for Visual Lesson) — never noisy full-app dumps.
2. **Enforceable Boundary Invariants:** Validate every AI reply with **Zod + domain invariants** (graph links, score arithmetic, slide bounds, node limits) at the boundary.
3. **Remediation-Injected Self-Healing:** When an invariant fails, the harness injects a **concrete fix instruction** back into the retry prompt (not a cryptic error string) so the model repairs its output on the first retry.
4. **Deterministic Model Routing + Failover:** One config table (`TASK_ROUTES`) handles 1-model dev mode (`DEV_FREE_MODELS=true`), multi-model production routing, and automatic `429`/`5xx` failover.
5. **Zero-Cost Per-PDF Caching:** Validated blueprints save to PostgreSQL (`pdfId + task + promptVersion`) so repeat opens return in `< 50ms` for `$0`.
6. **Built-In Telemetry & Feedback Loop:** Every call logs latency, tokens, retries, and invariant hits to `ai_telemetry` so failures are promoted into permanent guards ([6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md)).

---

## Request Lifecycle

```mermaid
sequenceDiagram
    participant F as Feature Route
    participant H as AIHarness (Single Boundary)
    participant DB as Postgres Cache & Telemetry
    participant OG as OpenCode Go
    participant GF as Gemini Free

    F->>H: run({ task, pdfId, payload })
    H->>DB: Check cache (pdfId + task + promptVersion)
    alt Cache Hit
        DB-->>H: Cached validated JSON
        H->>DB: Log telemetry (cacheHit=true, $0)
        H-->>F: Instant typed response
    else Cache Miss
        H->>H: Assemble Just-in-Time Context + XML Guard
        H->>OG: Call Primary (+ x-opencode-session)
        alt Primary Fails (429 / 5xx / Timeout)
            H->>GF: Failover to Backup Model
        end
        H->>H: Check Zod + Domain Invariants
        alt Invariant Violated / Empty Whitespace
            H->>OG: 1x Self-Heal Retry (with Remediation Hint)
        end
        H->>DB: Save Cache + Log ai_telemetry
        H-->>F: Return Safe Typed Data
    end
```

---

## Task Routing Map (1-File Config)

```ts
export const TASK_ROUTES = {
  ocr_slide:        { primary: "gemini:gemini-3.5-flash-lite", fallback: "go:deepseek-v4.1-flash" },
  visual_lesson:    { primary: "go:gemini-4-argon",            fallback: "gemini:gemini-4-hydrogen" },
  excalidraw_plan:  { primary: "go:gemini-4-argon",            fallback: "go:deepseek-v4.1-flash" },
  excalidraw_grade: { primary: "go:gemini-4-argon",            fallback: "gemini:gemini-4-hydrogen" },
  excalidraw_qa:    { primary: "go:deepseek-v4.1-flash",       fallback: "gemini:gemini-3.5-flash-lite" },
  summary:          { primary: "go:deepseek-v4.1-flash",       fallback: "gemini:gemini-3.5-flash-lite" },
  cheat_sheet:      { primary: "go:deepseek-v4.1-flash",       fallback: "gemini:gemini-3.5-flash-lite" },
  slide_chat:       { primary: "go:deepseek-v4.1-flash",       fallback: "gemini:gemini-3.5-flash-lite" },
};
```

- **Dev Free Mode:** Set `DEV_FREE_MODELS=true` in `.env` while coding/testing to route all tasks to `gemini:gemini-3.5-flash-lite` (500 RPD free) for `$0` OpenCode Go spend.
- **Prod / Demo Mode:** Set `DEV_FREE_MODELS=false` so hard spatial/grading tasks use `go:gemini-4-argon` and high-volume tasks use `go:deepseek-v4.1-flash`.
