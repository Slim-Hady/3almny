# 1. AI Providers & Models (OpenCode Go + Gemini Free)

We use **two API keys you already have access to** (zero extra spend) plus free built-in browser voice.

---

## Provider A: OpenCode Go (Primary Engine)

Your OpenCode Go subscription gives **1 API key (`oc_sk_...`)** with huge per-model monthly allowances (rolling caps: 20% per 5h, 50% per week, 100% per month).

| Model ID | Protocol & Base URL | Auth Header | Allowance (Go) | Capabilities | Best Used For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`gpt-6-luna`** | OpenAI Chat Completions<br>`https://opencode.ai/inference/go/openai/v1/chat/completions` | `Authorization: Bearer oc_sk_...` | Included in Go | 1M context, text + Vision, crisp structured JSON & pedagogy | **Main primary** across ALL tasks: Slide Vision Parsing, Visual Lesson 2.5D, Excalidraw Whiteboard Tutor, Summaries, Cheat Sheets, Slide Chat |
| **`gemini-4-argon`** | Google Gemini<br>`https://opencode.ai/inference/go/google/v1beta` | `Authorization: Bearer oc_sk_...` | **$30/mo**<br>(~566 req / 5h) | 1M context, **Vision/Spatial**, native strict JSON Schema | Primary Go failover for Vision OCR, Visual Lesson 2.5D, Excalidraw Layout & Sketch Grading |
| **`deepseek-v4.1-flash`** | OpenAI Chat Completions<br>`https://opencode.ai/inference/go/openai/v1/chat/completions` | `Authorization: Bearer oc_sk_...` | **$100/mo**<br>(~43,300 req / 5h) | 1M context, text + images, super fast, ZDR | Primary Go failover for Summary, Cheat Sheet, Q&A, Slide Chat |

---

## Provider B: Google Gemini Free API (Fallback-Only)

> **Policy:** All Gemini Free models (`gemini-3.5-flash-lite`, `gemma-4-31b-it`, `gemma-4-26b-a4b-it`, `gemini-3.5-flash`) are strictly **last-resort fallback only** whenever `OPENCODE_API_KEY` is configured (unless `DEV_FREE_MODELS="true"` is explicitly enabled for local testing).

> **Note:** Consumer *Gemini Pro* plans do not increase API limits. The free API key comes from **Google AI Studio (`aistudio.google.com`)** with no credit card needed.

| Model ID | Free Limits / Behavior (Verified Live) | Best Used For |
| :--- | :--- | :--- |
| **`gemini-3.5-flash-lite`** | Fast SSE (`1–6s`), native JSON + Vision, requires `thinkingConfig: { thinkingLevel: "minimal" }` | **Primary `$0` dev-free model** for Excalidraw Plans, Pause & Ask Q&A, Multimodal Vision Grading, Visual Lessons, Checkpoints, and Scanned Slide OCR |
| **`gemma-4-31b-it`** / **`gemma-4-26b-a4b-it`** | Free open-weight multimodal models; system prompt folded into user turn & `part.thought === true` chunks stripped | **Primary free fallback** when `gemini-3.5-flash-lite` is throttled (`31b` for plans/grading, `26b` for fast Q&A) |
| **`gemini-3.5-flash`** | Higher reasoning capacity (slower free-tier cold latency >30s on large prompts) | Secondary free multimodal fallback behind `gemini-3.5-flash-lite` and `gemma-4-*` |

---

## Provider C: Voice — TTS & STT (100% Free)

| Need | Engine | Why |
| :--- | :--- | :--- |
| **TTS (AI Speaking)** | Browser **`window.speechSynthesis`** | Free, zero latency, unlimited, never hits rate limits. |
| **STT (Student Mic)** | Browser **`SpeechRecognition`** | Free live voice-to-Excalidraw note transcription (with Type-Instead-of-Mic fallback). |
