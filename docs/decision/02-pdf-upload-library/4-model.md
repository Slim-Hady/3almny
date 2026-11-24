# FR-2: PDF Upload & Library — Model

- **Normal Digital PDFs:** **No AI model** (100% local `pdf.js` / `mupdf` parsing — free & instant).
- **Scanned / Image-Only Slides:**
  - **Primary:** **`gemini-4-argon`** via **OpenCode Go** — top-tier OCR & math/diagram vision accuracy.
  - **Fallback:** **`gemini-3.5-flash-lite`** via **Gemini Free API** (500 RPD) — fast free vision backup.

## Why
Using local extraction first means 90%+ of university PDFs cost **zero AI tokens** on upload, while Vision OCR guarantees scanned professor handouts still work seamlessly.
