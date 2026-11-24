# 3almny — AI Architecture & Harness (`docs/ai/`)

All AI calls in 3almny go through **one shared backend AI Harness**. No feature calls an AI API directly.

## Files in This Folder

1. [1-providers-and-models.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/1-providers-and-models.md) — Exact models we have (**OpenCode Go** + **Gemini Free** + **Browser Voice**), URLs, headers, and limits.
2. [2-harness-architecture.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/2-harness-architecture.md) — How the central software `AIHarness` routes requests, retries, and falls back.
3. [3-guards-and-safety.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/3-guards-and-safety.md) — Input & output guards (grounding, anti-injection, Zod schema check, DeepSeek quirk guard).
4. [4-caching-and-quotas.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/4-caching-and-quotas.md) — How we stay fast, `$0` on repeat opens, and safe inside OpenCode Go & Gemini Free quotas.

## Big Picture

```mermaid
flowchart LR
    Feat["Feature\n(FR-2 to FR-7)"] --> H["AIHarness.run(task, input)"]
    H --> Cache{"Cached\nin DB?"}
    Cache -->|Yes| Out["Return Instant ($0)"]
    Cache -->|No| GuardIn["Input Guard + Prompt"]
    GuardIn --> Primary["Primary Model\n(OpenCode Go)"]
    Primary -->|Fail / 429| Backup["Fallback Model\n(Gemini Free)"]
    Primary --> GuardOut["Zod Output Guard"]
    Backup --> GuardOut
    GuardOut -->|Invalid JSON| Retry["Auto-Retry (1x)\nwith Error Hint"]
    Retry --> GuardOut
    GuardOut -->|Valid| Save["Save Cache -> Out"]
```
