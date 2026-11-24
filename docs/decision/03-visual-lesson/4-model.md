# FR-3: Isometric 2.5D Visual Lesson — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Primary (Blueprint + Vision)** | **`gemini-4-argon`** | **OpenCode Go** (`$30/mo` cap) | Native **1M context**, **#1 spatial/vision reasoning**, and native **strict JSON Schema** enforcement. |
| **Backup (Blueprint)** | **`gemini-4-hydrogen`** | **Gemini Free API** (20 RPD) | Free high-intelligence multimodal failover if OpenCode Go hits its 5-hour window. |
| **Fast Check Grader** | **`deepseek-v4.1-flash`** | **OpenCode Go** (`$100/mo` cap) | Instant, super-cheap grading for Draw-to-Unlock checkpoints. |

## Why Not Use Only DeepSeek Here?
Designing multi-step 2.5D spatial animations requires strong visual & spatial reasoning plus strict nested JSON—`gemini-4-argon` excels here, and because we **cache the JSON per PDF**, we only call it **once per lecture**!
