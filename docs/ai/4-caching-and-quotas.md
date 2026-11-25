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

1. **Protect `gemini-4-argon` ($30/mo Go cap) for Hard Tasks Only:**
   - Use it ONLY for heavy spatial/reasoning tasks (Visual Lesson 2.5D JSON, Excalidraw Topic Layout, and Sketch Grading) — and cache every output.
2. **Use `gemini-3.5-flash-lite` (Gemini Free, 500 RPD) for Scanned Slide OCR + Backup:**
   - Offloads OCR completely off your OpenCode Go allowance and acts as the safety net on `429`/`5xx`.
3. **Lean on `deepseek-v4.1-flash` ($100/mo Go cap, ~43k req/5h):**
   - Handle all high-frequency text/vision tasks (Summary, Cheat Sheet, Slide Chat, Live Q&A) here.
4. **Per-User Rate Limit (App-Level):**
   - Simple sliding limit per user (e.g., max 20 chat messages/min, max 5 PDF uploads/hour) to prevent accidental loops or abuse.
5. **Sequential Queue for Multi-PDF Jobs:**
   - When a student selects PDFs `1, 2, 3`, process them **one by one (`1 → 2 → 3`)** so we never burst RPM limits at the same second.
