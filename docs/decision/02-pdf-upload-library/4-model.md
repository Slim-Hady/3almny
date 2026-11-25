# FR-2: PDF Upload & Library — Model

- **Normal Digital PDFs:** **No AI model** (100% local `pdf.js` / `mupdf` parsing — free & instant).
- **Scanned / Image-Only Slides (`< 30 chars`):**
  - **Primary:** **`gemini-3.5-flash-lite`** via **Gemini Free API** (**500 RPD free**, native vision) — more than strong enough for accurate slide OCR + full diagram description while costing `$0` of your OpenCode Go cap.
  - **Fallback:** **`deepseek-v4.1-flash`** via **OpenCode Go** (`$100/mo` cap, native text + image vision) — kicks in automatically if Gemini Free hits its daily limit.

## Why
Using **Gemini Free (`gemini-3.5-flash-lite`)** for OCR keeps your **`gemini-4-argon`** (`$30/mo`) quota 100% reserved for the **hard spatial & grading tasks** (Isometric 2.5D Visual Lesson JSON + Excalidraw Topic Layout & Sketch Grading).
