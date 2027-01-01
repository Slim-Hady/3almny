# 4. Caching & Quota Protection

Our goal: **fast UX**, **`$0` repeat cost**, and **never hitting a rate limit during exams or demos**.

---

## 3-Layer Caching Strategy

| Artifact | Cache Key | Stored In | Re-Open Cost |
| :--- | :--- | :--- | :--- |
| **Extracted Slide Text + PNGs** | `pdfId` | PostgreSQL + Cloudflare R2 | `$0` (parsed once on upload) |
| **Visual Lesson / Summary / Cheat Sheet** | `pdfId + task + mode + promptVersion` | PostgreSQL (`jsonb`) | `$0` (instant load) |
| **Excalidraw Topic Plan & Board** | `pdfId + mode + userId` | PostgreSQL (`jsonb`) | `$0` (auto-saved) |
| **Prompt Prefix Caching (OpenCode Go)** | `x-opencode-session: pdf_<pdfId>` | OpenCode Go edge | Reuses lecture context cheaply across questions |

---

## Quota Protection Rules

1. **Explicit Provider Selection:**
   - `AI_PROVIDER=opencode` routes all tasks, including batched Vision OCR, through OpenCode Go with `gpt-6-luna`. `AI_PROVIDER=gemini` routes them through the Google Gemini API using `GEMINI_MODEL`.
2. **No cross-provider failover:**
   - A provider error is returned as `AI_UPSTREAM_ERROR`; the other provider is never called automatically. This keeps cost and behavior aligned with the provider explicitly selected in `.env`.
3. **Provider-specific API keys:**
   - Configure `OPENCODE_API_KEY` for OpenCode or `GEMINI_API_KEY` for Gemini. Changing `AI_PROVIDER` requires restarting the app to load the updated environment.
4. **Per-User Rate Limit (App-Level):**
   - Simple sliding limit per user (e.g., max 20 chat messages/min, max 5 PDF uploads/hour) to prevent accidental loops or abuse.
5. **Sequential Queue for Multi-PDF Jobs:**
   - When a student selects PDFs `1, 2, 3`, process them **one by one (`1 → 2 → 3`)** so we never burst RPM limits at the same second.
