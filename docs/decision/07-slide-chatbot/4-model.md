# FR-7: Slide Chatbot — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Streaming + Vision** | **`gpt-6-luna`** | **OpenCode Go** | Native text + image support, fast streaming, and strong lecture grounding. |
| **Fallback** | **None** | — | Retries `gpt-6-luna` only; no Gemini Free / Argon / DeepSeek failover. |

## Why
Students ask 10–30 quick questions per lecture. Keeping every turn on `gpt-6-luna` means one predictable model, one rate card, and one telemetry label — with slide images sent directly to its multimodal endpoint.
