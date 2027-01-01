# FR-5: Summary (Detailed & Fast) — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Primary** | **`gpt-6-luna`** | **OpenCode Go** | Huge **1M context window** (fits 80–100 slides in one pass), strong simple-English writing, and the only allowed model across the app. |
| **Fallback** | **None** | — | A failed call retries `gpt-6-luna` only; no Gemini Free / Argon / DeepSeek failover. |

## Why
Summaries are text-heavy and benefit from reading the **entire lecture in 1 pass** so topics stay coherent. `gpt-6-luna` handles 100-slide lectures in one shot, and validated summaries are cached per PDF for `$0` repeat opens.
