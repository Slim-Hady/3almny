# 1. AI Providers & Models (OpenCode Go + Gemini Free)

We use **two API keys you already have access to** (zero extra spend) plus free built-in browser voice.

---

## Provider A: OpenCode Go (Primary Engine)

Your OpenCode Go subscription gives **1 API key (`oc_sk_...`)** with huge per-model monthly allowances (rolling caps: 20% per 5h, 50% per week, 100% per month).

| Model ID | Protocol & Base URL | Auth Header | Allowance (Go) | Capabilities | Best Used For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`deepseek-v4.1-flash`** | OpenAI Chat Completions<br>`https://opencode.ai/inference/go/openai/v1/chat/completions` | `Authorization: Bearer oc_sk_...` | **$100/mo**<br>(~43,300 req / 5h) | 1M context, text + images, super fast, ZDR | Summary, Cheat Sheet, Slide Chat, Excalidraw Tutor scripts & Q&A |
| **`gemini-4-argon`** | Google Gemini<br>`https://opencode.ai/inference/go/google/v1beta` | `x-goog-api-key: oc_sk_...` | **$30/mo**<br>(~566 req / 5h) | 1M context, **#1 Vision/Spatial**, native strict JSON Schema | Hard tasks only: Visual Lesson 2.5D JSON, Excalidraw Topic Layout & Sketch Grading |
| **`qwen3.8-flash`** / **`glm-5.3-flash`** | Anthropic / OpenAI Go routes | Same Go key | Included in Go | Fast open-weight backup | Secondary Go failover if DeepSeek hits 5h cap |

### Important OpenCode Go Setup Rules
1. **Required Header:** Every request **must** send `x-opencode-session: <stable-pdf-or-chat-uuid>` (otherwise OpenCode returns `400 MissingSessionID`).
2. **Enable DeepSeek Once:** DeepSeek is OFF by default. In OpenCode Console → **Settings → Privacy → Regions**, set to **Global**.
3. **Peak Hours:** Token allowance counts 2x during `01:00–04:00` and `06:00–10:00 UTC` (Mon–Fri) — our DB caching keeps burn tiny.

---

## Provider B: Google Gemini Free API (OCR Primary + Backup)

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
