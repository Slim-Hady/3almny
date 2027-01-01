# 1. AI Providers & Models

Set `AI_PROVIDER` in `.env` to select the provider for both text generation and slide Vision OCR. The default is `opencode`; selecting one provider never silently falls back to the other.

## OpenCode Go

| Model ID | Protocol & Base URL | Auth Header | Capabilities | Used For |
| :--- | :--- | :--- | :--- | :--- |
| **`gpt-6-luna`** | OpenAI Chat Completions<br>`https://opencode.ai/inference/go/openai/v1/chat/completions` | `Authorization: Bearer OPENCODE_API_KEY` | Text + Vision, structured JSON | Every AI task when `AI_PROVIDER=opencode` |

Set `OPENCODE_API_KEY` when using this provider.

## Google Gemini API

| Model | API | Auth | Use |
| :--- | :--- | :--- | :--- |
| Configured by `GEMINI_MODEL` (default `gemini-3.5-flash`) | Google Generative Language `streamGenerateContent` API | `GEMINI_API_KEY` header | Every AI task, including Vision OCR, when `AI_PROVIDER=gemini` |

## Switching providers

Use `./scripts/switch-ai-provider.sh` or set `AI_PROVIDER` directly. Configure the selected provider's API key in `.env`, then restart the app. `GEMINI_MODEL` is used only when Gemini is selected. Provider failures are reported; there is no cross-provider fallback.

---

## Voice — TTS & STT

| Need | Engine | Why |
| :--- | :--- | :--- |
| **TTS (AI Speaking)** | Browser **`window.speechSynthesis`** | Local browser speech synthesis. |
| **STT (Student Mic)** | Browser **`SpeechRecognition`** | Live voice-to-Excalidraw note transcription (with Type-Instead-of-Mic fallback). |
