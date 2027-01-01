# FR-6: Colorful Cheat Sheet — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Generator** | **`gpt-6-luna`** | **OpenCode Go** | Reads an entire 80-slide lecture in 1 pass, extracts formulas & exam traps cleanly, and keeps the whole app on one model. |
| **Fallback** | **None** | — | A failed call retries `gpt-6-luna` only; Gemini Free / Argon / DeepSeek are forbidden. |

## Why
Cheat sheets are pure synthesis & distillation over extracted slide text + LaTeX. `gpt-6-luna` handles the structured JSON output, and the single-model policy keeps routing predictable and auditable.
