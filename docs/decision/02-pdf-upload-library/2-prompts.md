# FR-2: PDF Upload & Library — Prompts

Most PDFs have digital text and need **zero AI prompts** (fast local text extraction).

AI is called **only on scanned/image-only slides** (where local digital text is `< 30 characters`, e.g., empty or just a page number/footer).

## Scanned Slide OCR Prompt (`ocr_slide_v1`)
```text
System:
You transcribe university lecture slides with complete accuracy.
Return strict JSON only:
{ "slideText": "string", "equationsLatex": ["string"], "diagramDescription": "string" }

User:
[Attached: slide_image.png]
1. Extract ALL readable text, headings, bullet points, and tables word-for-word.
2. Convert every math formula or symbol into clean LaTeX.
3. FULLY describe every chart, diagram, graph, or drawing shown on this slide in complete detail
   (include all node labels, arrows/directions, axes, numbers, colors, and how each part connects).
```

## Why This Prompt
- Asking to **fully describe** every diagram, arrow, label, and axis (not briefly!) ensures downstream features (Visual Lesson, Excalidraw Tutor, Detailed Summary, and Slide Chatbot) never miss critical exam details hidden inside scanned figures.
