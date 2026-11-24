# FR-5: Summary (Detailed & Fast) — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Primary** | **`deepseek-v4.1-flash`** | **OpenCode Go** (`$100/mo` cap) | Huge **1M context window** (fits 80–100 slides in one pass), massive ~43k req/5h quota, super fast & crisp simple-English writing. |
| **Fallback** | **`gemini-3.5-flash-lite`** | **Gemini Free API** (500 RPD) | Free, fast backup if OpenCode Go hits a rate limit. |

## Why
Summaries are text-heavy and benefit from reading the **entire lecture in 1 pass** so topics stay coherent. `deepseek-v4.1-flash` handles 100-slide lectures in one shot while barely touching your OpenCode Go monthly allowance.
