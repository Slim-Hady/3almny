# FR-2: PDF Upload & Library — Prompts

Most PDFs have digital text and need **zero AI prompts** (fast local text extraction).

AI is called **only on scanned/image-only slides** (where extracted text is `< 30 characters`).

## Scanned Slide OCR Prompt (`ocr_slide_v1`)
```text
System:
You transcribe university lecture slides accurately.
Return strict JSON only:
{ "slideText": "string", "equationsLatex": ["string"], "diagramDescription": "string" }

User:
[Attached: slide_image.png]
Extract all readable text, convert math formulas to clean LaTeX,
and briefly describe any chart or diagram shown on this slide.
```

## Why This Prompt
- Captures **equations as LaTeX** and **diagram descriptions** so downstream features (Visual Lesson & Slide Chatbot) understand scanned handwritten/image slides just as well as digital ones.
