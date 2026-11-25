# FR-2: PDF Upload, Storage & Library — How It Works

## Flow Diagram

```mermaid
flowchart LR
    U["Student Picks PDF (<=20MB)"] --> V["Validate Type & Size"]
    V --> S1["Status: Uploading"]
    S1 --> R2["Upload to Cloudflare R2\n(Presigned URL)"]
    R2 --> S2["Status: Uploaded -> Extracting Slides"]
    S2 --> P["Parse Each Page (pdf.js / mupdf)\nExtract Text + Render Slide PNG"]
    P --> C{"Digital text < 30 chars?\n(Scanned / Image-Only Slide)"}
    C -->|Yes| OCR["Run Free Vision OCR\n(gemini-3.5-flash-lite)"]
    C -->|No| DB["Save Slides in DB\n+ PNGs in R2"]
    OCR --> DB
    DB --> Ready["Status: Ready\n(Opens Isolated Lecture Workspace)"]
```

## Why It Works Like This
- **Split statuses (`Uploading` vs `Extracting Slides`):** Students immediately see whether a failure happened on their internet upload or during slide parsing, and can click **Retry**.
- **Why `< 30 characters` triggers OCR:** Normal PowerPoint/LaTeX PDFs contain digital text that `pdf.js` reads locally for `$0`. Scanned or photo-only slides have either `0` characters or just a tiny footer/page number (e.g., `"Slide 14"` = 8 chars). Checking `< 30 chars` catches scanned slides automatically without wasting AI calls on normal slides.
- **Parse once, reuse across all 5 features:** Every slide's text and PNG image (`slideImageUrl` in R2) is saved once—so Visual Lesson, Excalidraw, Detailed Summary, Cheat Sheet, and Slide Chatbot all read the exact same clean data for `$0` re-parsing.
- **Per-PDF isolation:** Each PDF gets its own `pdfId`. Multi-PDF actions queue strictly `PDF 1 → PDF 2 → PDF 3` (never merged).
- **Delete PDF:** Removes the PDF, its slide PNGs from R2, and all linked DB sessions cleanly.
