# 2. Central AI Harness Architecture

The **AI Harness** is a small TypeScript module (`lib/ai/harness.ts`) that wraps every model behind **one clean interface**.

## Why Use a Harness?
- **Swap models in 1 line:** Change a feature from 1 model to many models without touching UI or route code.
- **No broken JSON in production:** Every structured call is checked by **Zod** and auto-retried if malformed.
- **Demo-proof failover:** If OpenCode Go returns `429` or times out, the Harness switches to Gemini Free automatically.

---

## Request Lifecycle

```mermaid
sequenceDiagram
    participant F as Feature Route
    participant H as AIHarness
    participant DB as DB Cache
    participant OG as OpenCode Go
    participant GF as Gemini Free

    F->>H: run({ task, pdfId, payload })
    H->>DB: Check cache (pdfId + task + promptVersion)
    alt Cache Hit
        DB-->>H: Cached validated JSON
        H-->>F: Instant response ($0)
    else Cache Miss
        H->>H: Run Input Guard + Build Prompt
        H->>OG: Call Primary Model (+ x-opencode-session)
        alt Primary Fails (429 / 5xx / Timeout)
            H->>GF: Call Fallback Model (Gemini Free)
        end
        H->>H: Validate Output with Zod Schema
        alt Invalid JSON / Whitespace Bug
            H->>OG: Auto-Retry Once (send exact Zod error)
        end
        H->>DB: Save Validated Output
        H-->>F: Return Clean Typed Data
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

> **1-Model / Dev Free Mode:**
> - Set `DEV_FREE_MODELS=true` in `.env` while coding/testing to route all tasks to `gemini:gemini-3.5-flash-lite` (500 RPD free) so you burn **`$0`** of OpenCode Go tokens during development.
> - Set `DEV_FREE_MODELS=false` for demo day & production so hard tasks automatically use `go:gemini-4-argon` and high-volume tasks use `go:deepseek-v4.1-flash`. Zero feature code changes!
