# FR-2: PDF Upload & Library — Model

- **Normal Digital PDFs:** **No AI model** (100% local `pdf.js` parsing — free & instant).
- **Scanned / Image-Only Slides (`< 30 chars`):** **`gpt-6-luna`** via **OpenCode Go** (native Vision, OpenAI multimodal SSE).
- **No fallback model:** if `gpt-6-luna` is unavailable, OCR fails with `PROVIDER_UNAVAILABLE`; it never switches to Gemini Free / Argon / DeepSeek.

## Why
A single `gpt-6-luna` model handles both text and Vision, so slide OCR uses the same harness policy as every other feature. Batching up to 4 slides per request keeps cost at roughly **~$0.009 per 30-slide lecture**, and parsed slides are cached in PostgreSQL + R2 for `$0` repeat opens.
