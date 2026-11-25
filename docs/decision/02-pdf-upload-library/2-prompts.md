# FR-2: PDF Upload & Library — Prompts

Pure digital-text slides need **zero AI prompts** (100% local `pdf.js` extraction).

AI Vision OCR is called on any slide where **either**:
- Local digital text is **`< 30 characters`** (scanned/photo slide), **OR**
- An **embedded chart/diagram image** is detected on the slide (ignoring tiny repeated headers/logos).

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
