# FR-2: PDF Upload, Storage & Library — How It Works

## Flow Diagram

```mermaid
flowchart LR
    U["Student Picks PDF (max 20 MB)"] --> V["Validate .pdf + Size + %PDF- Header"]
    V --> S1["Status: Uploading (Live % Progress)"]
    S1 --> R2["Upload to Cloudflare R2<br/>(POST /api/v1/lectures/upload)"]
    R2 --> S2["Status: Uploaded → Preparing Slides"]
    S2 --> P["Parse Pages (pdfjs-dist) + Render PNGs (pdftoppm)"]
    P --> C{"Under 30 chars<br/>OR Embedded Diagram?"}
    C -->|"Yes"| OCR["Run Free Vision OCR<br/>(Gemini / OpenCode Fallback)"]
    C -->|"No - Pure Digital Text"| DB["Save Slides in PostgreSQL<br/>+ PNGs in R2"]
    OCR --> DB
    DB --> Ready["Status: Ready<br/>(Opens Isolated Lecture Workspace)"]
```

## Why It Works Like This
- **Split statuses (`Uploading` vs `Preparing`):** Students immediately see whether a failure happened during upload or slide preparation, and can click **Retry**.
- **How we guarantee 100% of PDF content is captured:** Checking `< 30 chars` alone would miss a slide that has a digital title (60 chars) **plus a pasted diagram image**. So `pdfjs-dist` checks **two signals** locally for `$0`:
  1. `text.length < 30` (scanned/photo slide or empty slide with just a page footer), **OR**
  2. `hasEmbeddedVisual` (slide contains a real image/chart/figure larger than a small repeated university logo).
  - If **either** is true → send that slide's PNG to Free Vision OCR (`ocr_slide_v2`) to extract text + **fully describe** every diagram.
  - If **neither** is true → pure digital text slide; local parsing already captured 100% of its content for `$0`.
- **Parse once, reuse across all 5 features:** Every slide's text, full diagram description, and PNG image (`r2ImageKey` in R2) is saved once—so all 5 features reuse it for `$0` re-parsing.
- **Per-PDF isolation:** Each PDF gets its own `lectureId`. Multi-PDF actions queue strictly `PDF 1 → PDF 2 → PDF 3` (never merged).
- **Delete PDF:** Removes the PDF, its slide PNGs from R2, and all linked DB rows cleanly.

> **Shipped Implementation:** See [docs/implementation/Upload/implementation.md](../../implementation/Upload/implementation.md) for the exact backend routes, Cloudflare R2 setup, frontend components, and verification results.
