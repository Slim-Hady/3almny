# 7. Models, Token Consumption & Cost Overview

This document estimates token consumption and OpenCode Go costs when `AI_PROVIDER=opencode` selects `gpt-6-luna`. The Admin AI Control Room reports telemetry for whichever provider and model are selected.

> **Live numbers:** the admin-only **AI Control Room** at `/admin` reads `AiTelemetry` and shows actual per-feature generations, token usage, and spend for the last 7/30/90 days or all time. Access is controlled by the comma-separated `ADMIN_EMAILS` environment variable (see [`docs/ai/6-observability-and-feedback-loop.md`](./6-observability-and-feedback-loop.md#admin-ai-control-room-admin)).

---

## 1. Provider Selection (No Cross-Provider Failover)

All LLM traffic runs through the central boundary ([harness.ts](../../src/lib/ai/harness.ts) + [routes.ts](../../src/lib/ai/routes.ts)); Vision OCR ([ocr-slide.ts](../../src/lib/ai/ocr-slide.ts)) uses the same `AI_PROVIDER` selection.

| Tier | Provider | Model ID | Protocol | Used For |
| :--- | :--- | :--- | :--- | :--- |
| **When `AI_PROVIDER=opencode`** | OpenCode Go | **`gpt-6-luna`** | OpenAI Chat Completions SSE + Vision | All AI tasks, including OCR |
| **When `AI_PROVIDER=gemini`** | Google Gemini API | `GEMINI_MODEL` (default `gemini-3.5-flash`) | Gemini `streamGenerateContent` + Vision | All AI tasks, including OCR |
| **Voice (TTS & STT)** | Neural TTS / Browser | **Edge TTS / Web Speech API** | Free audio stream / browser native | Spoken Private-TA narration & student voice dictation (`$0`) |

Select the provider in `.env`, configure its matching API key, then restart the app. A provider failure does not trigger a call to the other provider.

---

## 2. OpenCode Go Pricing & Allowances

OpenCode Go is a **flat-rate subscription** (`$10/mo` Go or `$40/mo` Go Plus) that gives you a monthly dollar allowance per model, consumed at each model's underlying per-token rate (rolling throttles: `20% / 5h`, `50% / week`; `2x` burn during peak UTC hours `01:00–04:00` and `06:00–10:00` Mon–Fri).

| Model | Provider | Input Cost / 1M Tokens | Cached Input / 1M | Output Cost / 1M Tokens | Go ($10/mo) Allowance | Go Plus ($40/mo) Allowance |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **`gpt-6-luna`** *(when OpenCode is selected)* | OpenCode Go | ~$0.10 | ~$0.01 | ~$0.50 | **$15 / mo** | **$60 / mo** |

Gemini usage is billed and quota-limited according to the selected Google AI account and is not included in this OpenCode-only estimate.

---

## 3. Token Consumption & Cost Per 30-Slide Lecture

Estimates below assume a typical **30-slide university lecture PDF** (with mixed text, equations, and diagrams) running end-to-end on **`gpt-6-luna`** with `AI_PROVIDER=opencode`, where **every non-blank slide** is visually parsed in 4-slide batches (`ocr_slide_v4`).

| Feature / Task | Calls per Lecture | Est. Input Tokens | Est. Output Tokens | Total Tokens | Est. Cost (`gpt-6-luna`) | Repeat Open Cost |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Full-Deck Vision OCR (`ocr_slide_v4`)**<br>*(30 slides in 8 × 4-slide PNG batches)* | 8 | ~38,000 | ~10,500 | ~48,500 | **~$0.0091** | **$0** (DB + R2) |
| **2. Isometric 2.5D Visual Lesson (`visual_lesson_v3`)**<br>*(1–2 chapter chunks + real-world 2.5D shapes)* | 1–2 | ~14,000 | ~6,500 | ~20,500 | **~$0.0047** | **$0** (DB cache) |
| **3. Excalidraw Whiteboard Plan (`excalidraw_plan_v3`)**<br>*(1–2 chunks + doodles, pencil marks, handwritten notes)* | 1–2 | ~14,000 | ~5,500 | ~19,500 | **~$0.0042** | **$0** (DB cache) |
| **4. Detailed Summary (`summary_detailed_v3`)**<br>*(Slide-by-slide Private-TA notes + diagram walkthroughs)* | 1–2 | ~13,000 | ~5,000 | ~18,000 | **~$0.0038** | **$0** (DB cache) |
| **5. Fast Summary (`summary_fast_v3`)**<br>*(3-minute pre-exam scan)* | 1 | ~11,000 | ~1,500 | ~12,500 | **~$0.0019** | **$0** (DB cache) |
| **6. Colorful Cheat Sheet (`cheat_sheet_v3`)**<br>*(1–2 page print-ready revision cards)* | 1 | ~11,000 | ~2,200 | ~13,200 | **~$0.0022** | **$0** (DB cache) |
| **Subtotal — All 6 Core Generations (Once per PDF)** | **13–16** | **~101,000** | **~31,200** | **~132,200** | **~$0.0259** *(~2.6¢)* | **$0.00** |
| **7. Interactive Study Session (Typical)**<br>*(5 Slide Chat Qs w/ slide image + 2 Whiteboard Q&As + 1 Sketch Grade + 3 Checkpoints)* | 11 | ~28,000 *(prefix-cached)* | ~3,500 | ~31,500 | **~$0.0035** *(~0.35¢)* | — |
| **Grand Total — Complete Lecture Experience** | **24–27** | **~129,000** | **~34,700** | **~163,700** | **~$0.0294** *(~3¢)* | **$0.00** |

### Per-Call Reference for Interactive Features (`gpt-6-luna`)

| Interactive Action | Est. Input Tokens | Est. Output Tokens | Cost per Call |
| :--- | :---: | :---: | :---: |
| **Slide Chatbot Turn** *(with active slide PNG)* | ~3,200 | ~400 | **~$0.0005** (0.05¢) |
| **Excalidraw Pause & Ask Q&A** | ~2,500 | ~350 | **~$0.0004** (0.04¢) |
| **Excalidraw Vision Sketch Grade** *(with board PNG)* | ~3,800 | ~350 | **~$0.0006** (0.06¢) |
| **Visual Lesson Checkpoint Grade** | ~900 | ~150 | **~$0.0002** (0.02¢) |

---

## 4. Real-World Monthly Capacity & Budget Summary

| Scale | Full 30-Slide Lectures / Month | Total Token Volume | Equivalent `gpt-6-luna` Allowance Burn | What You Actually Pay |
| :--- | :---: | :---: | :---: | :--- |
| **Hackathon / Personal Study** | 25 lectures | ~4.1M tokens | ~$0.74 | **$10 / mo** (OpenCode Go — <5% of Luna quota) |
| **Small Campus Pilot** | 200 lectures | ~32.7M tokens | ~$5.88 | **$10 / mo** (OpenCode Go — ~39% of Luna quota) |
| **Heavy Production Class** | 500 lectures | ~81.8M tokens | ~$14.70 | **$10 / mo** (fits inside `$15` Luna quota; overflow waits for the rolling window or upgrades to Go Plus — no model failover) |
| **Peak-Hours Worst Case (2x Burn)** | 250 lectures | ~40.9M tokens | ~$14.70 (2x) | **$10 / mo** (or **$40 / mo** Go Plus for 1,000+ peak lectures) |

### Why Our Cost Stays ~3¢ per Full Lecture
1. **4-Slide Batched Vision OCR:** Sending 4 slides per call cuts system-prompt overhead by **4×** and catches 100% of vector diagrams & scattered labels.
2. **PostgreSQL + R2 Permanent Caching:** Slides, Visual Lessons, Excalidraw Plans, Summaries, and Cheat Sheets are generated **once per `pdfId`** and served at **`$0` and `<50ms`** on every repeat visit.
3. **Sticky Session Prefix Caching:** Sending `x-opencode-session: pdf_<lectureId>` reuses cached lecture prompt prefixes (`~$0.01 / 1M` instead of `$0.10 / 1M`) across multi-chunk generations and follow-up Q&A turns.
4. **Zero-Cost Voice & Storage Baseline:** TTS/STT run at `$0`, and Cloudflare R2 free tier covers 10 GB of slide PNGs & PDFs with `$0` egress.
