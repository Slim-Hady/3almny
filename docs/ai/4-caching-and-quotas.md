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

1. **Primary Engine — `gpt-6-luna` (OpenCode Go, ~$0.10/1M in, ~$0.50/1M out):**
   - Runs as the primary model across **all** tasks (including 4-slide batched Vision OCR on every non-blank slide) at **~$0.03 per full 30-slide lecture**, with every output permanently cached in PostgreSQL (`$0` on repeat opens).
2. **Automatic OpenCode Go Failover (`gemini-4-argon` & `deepseek-v4.1-flash`):**
   - If `gpt-6-luna` hits a 5-hour cap or transient error, Vision/Spatial tasks automatically fail over to `gemini-4-argon` (`$30/mo` Go cap) and Text/Q&A tasks fail over to `deepseek-v4.1-flash` (`$100/mo` Go cap).
3. **Google Gemini Free (`gemini-3.5-flash-lite` / `gemma-4-*`) — Last-Resort Fallback Only:**
   - Reserved strictly as a `$0` safety net if all OpenCode Go models are unavailable (or when `DEV_FREE_MODELS="true"` is enabled locally).
4. **Per-User Rate Limit (App-Level):**
   - Simple sliding limit per user (e.g., max 20 chat messages/min, max 5 PDF uploads/hour) to prevent accidental loops or abuse.
5. **Sequential Queue for Multi-PDF Jobs:**
   - When a student selects PDFs `1, 2, 3`, process them **one by one (`1 → 2 → 3`)** so we never burst RPM limits at the same second.
