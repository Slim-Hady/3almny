# 3almny — AI Architecture & Harness (`docs/ai/`)

All AI calls in 3almny go through **one shared backend AI Harness**. No feature calls an AI API directly.

## Files in This Folder

1. [1-providers-and-models.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/1-providers-and-models.md) — Selectable Gemini API and OpenCode Go providers, models, and configuration.
2. [2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md) — How the central `AIHarness` routes requests to the configured provider.
3. [3-guards-and-safety.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/3-guards-and-safety.md) — Input, output, and edge-case guards (grounding, anti-injection, anti-sycophancy, Zod check, empty-whitespace guard).
4. [4-caching-and-quotas.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/4-caching-and-quotas.md) — How we stay fast, `$0` on repeat opens, and safe inside the OpenCode Go quota.
5. [5-prompt-engineering-standards.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/5-prompt-engineering-standards.md) — Andrew Ng's 7 professional prompting principles applied across all 3almny prompts.
6. [6-observability-and-feedback-loop.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md) — Remediation-injected self-healing, `ai_telemetry`, codebase lint boundary, and garbage-collection feedback loop.
7. [7-models-tokens-and-cost-overview.md](./7-models-tokens-and-cost-overview.md) — Complete breakdown of the active model (`gpt-6-luna` only), per-feature token consumption, and real monthly cost.

## Big Picture

```mermaid
flowchart LR
    Feat["Feature<br/>(FR-2 to FR-7)"] --> H["AIHarness.run(task, input)"]
    H --> Cache{"Cached<br/>in DB?"}
    Cache -->|"Yes"| Out["Return Instant ($0)"]
    Cache -->|"No"| GuardIn["Input Guard + Prompt"]
    GuardIn --> Select{"AI_PROVIDER"}
    Select -->|"opencode"| OpenCode["gpt-6-luna<br/>(OpenCode Go)"]
    Select -->|"gemini"| Gemini["GEMINI_MODEL<br/>(Gemini API)"]
    OpenCode --> GuardOut["Zod Output Guard"]
    Gemini --> GuardOut
    GuardOut -->|"Invalid JSON"| Retry["Auto-Retry (1x)<br/>with Error Hint"]
    Retry --> GuardOut
    GuardOut -->|"Valid"| Save["Save Cache → Out"]
```
