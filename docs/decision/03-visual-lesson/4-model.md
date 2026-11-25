# FR-3: Isometric 2.5D Visual Lesson — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Primary (Prod / Demo)** | **`gemini-4-argon`** | **OpenCode Go** (`$30/mo` cap) | Native **1M context**, **#1 spatial reasoning**, and native **strict JSON Schema** — makes the hackathon demo shine! |
| **Dev Mode / Backup** | **`gemini-3.5-flash-lite`** (500 RPD) / **`gemini-4-hydrogen`** (20 RPD) | **Gemini Free API** | Flip `DEV_FREE_MODELS=true` in `.env` while coding & testing so you spend **`$0`** of your Argon allowance! |
| **Fast Check Grader** | **`deepseek-v4.1-flash`** | **OpenCode Go** (`$100/mo` cap) | Instant, super-cheap grading for Draw-to-Unlock checkpoints. |

## Why Keep Argon Here (Instead of Moving 100% to Flash-Lite)?
- Because every Visual Lesson JSON is **cached per PDF**, generating 1 full lecture takes only **1–2 calls total** (`$30/mo` on OpenCode Go easily covers hundreds of lectures!).
- Meanwhile, `gemini-3.5-flash-lite` is weaker at multi-step 2.5D spatial choreography, and free `gemini-3.8-flash` / `gemini-4-hydrogen` only allow **20 requests/day**.
- Using `DEV_FREE_MODELS=true` during dev + `gemini-4-argon` for demo/production gives you **zero wasted tokens AND judge-winning quality**.
