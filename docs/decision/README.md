# 3almny — Technical Decisions (`docs/decision/`)

This folder holds the finalized technical decisions for **3almny** — split into **small, easy-to-read files** so any teammate can understand one piece in under a minute.

## Tech Stack
- [Finalized Tech Stack](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/tech-stack.md) — Frontend, backend, PDF parsing, Excalidraw, Cloudflare R2, database, and PDF export.

## Deep AI Harness Docs
- [AI Harness & Providers Overview](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/README.md) — selectable Gemini/OpenCode providers, routing, guards, and quota protection.

---

## All 7 High-Level Requirements

Each requirement has its own folder with 5 short files (`1-how-it-works.md`, `2-prompts.md`, `3-guards.md`, `4-model.md`, `5-harness.md`):

| # | Feature | Folder | Uses AI? | Runtime Provider |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Authentication & Access (`FR-1`) | [01-auth/](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/01-auth/1-how-it-works.md) | No | None |
| **2** | PDF Upload & Library (`FR-2`) | [02-pdf-upload-library/](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/02-pdf-upload-library/1-how-it-works.md) | Scanned slides only | Selected Gemini or OpenCode |
| **3** | Isometric 2.5D Visual Lesson (`FR-3`) | [03-visual-lesson/](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/03-visual-lesson/1-how-it-works.md) | Yes (Vision + JSON) | Selected Gemini or OpenCode |
| **4** | Excalidraw Whiteboard Tutor (`FR-4`) | [04-excalidraw-tutor/](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/04-excalidraw-tutor/1-how-it-works.md) | Yes (Layout + Vision + Chat) | Selected Gemini or OpenCode |
| **5** | Summary — Detailed & Fast (`FR-5`) | [05-summary/](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/05-summary/1-how-it-works.md) | Yes (Text + JSON) | Selected Gemini or OpenCode |
| **6** | Colorful Cheat Sheet (`FR-6`) | [06-cheat-sheet/](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/06-cheat-sheet/1-how-it-works.md) | Yes (Structured JSON) | Selected Gemini or OpenCode |
| **7** | Slide Chatbot (`FR-7`) | [07-slide-chatbot/](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/07-slide-chatbot/1-how-it-works.md) | Yes (Fast Stream + Vision) | Selected Gemini or OpenCode |

> **Ops feature (`FR-8`):** The admin-only AI Control Room at `/admin` reads `AiTelemetry` and shows per-feature generations, tokens, and spend. See [Observability → Admin AI Control Room](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/6-observability-and-feedback-loop.md#admin-ai-control-room-admin).

> **Provider policy:** Set `AI_PROVIDER=gemini` or `AI_PROVIDER=opencode` to choose the provider for every AI feature, including Vision OCR. OpenCode uses `gpt-6-luna`; Gemini uses `GEMINI_MODEL` (default `gemini-3.5-flash`). Provider failures do not fall back to the other provider.
