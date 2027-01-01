# FR-3: Isometric 2.5D Visual Lesson — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Visual Lesson Generator** | **`gpt-6-luna`** | **OpenCode Go** | 1M context, text + Vision, and strong structured JSON for 2.5D scene blueprints. |
| **Checkpoint Grader** | **`gpt-6-luna`** | **OpenCode Go** | Instant, inexpensive short-answer grading through the same harness. |

## Policy
- **No dev-free mode, no backup model.** `DEV_FREE_MODELS` is ignored and `parseModelSpec` rejects any spec other than `go:gpt-6-luna`.
- Each Visual Lesson is cached per PDF, so a full lecture usually costs **1–2 calls** and repeat opens are **`$0`**.
- On a `429` / `5xx`, the harness retries `gpt-6-luna` only; it never falls back to Gemini 4 Argon or Gemini Free.
