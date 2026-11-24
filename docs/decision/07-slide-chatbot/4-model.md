# FR-7: Slide Chatbot — Model

| Role | Model | Provider | Why |
| :--- | :--- | :--- | :--- |
| **Primary (Streaming + Vision)** | **`deepseek-v4.1-flash`** | **OpenCode Go** (`$100/mo` cap) | Native **text + image** support, super-fast streaming, and huge ~43,300 req/5h allowance for heavy back-and-forth chatting! |
| **Fallback** | **`gemini-3.5-flash-lite`** | **Gemini Free API** (500 RPD) | Fast, free multimodal failover if OpenCode Go hits a temporary rate limit. |

## Why
Students ask 10–30 quick questions per lecture in the Slide Chatbot. `deepseek-v4.1-flash` supports **both slide images and fast streaming** while giving you the highest quota on OpenCode Go—saving `gemini-4-argon` for heavy Visual Lesson & Excalidraw grading tasks!
