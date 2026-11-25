# PDF Upload & Lecture Library (`FR-2`) — How It Works & Implementation Overview

Entry point for the shipped **FR-2 PDF Upload, Cloudflare R2 Storage, Slide Extraction & Lecture Library** slice of **3almny**. All endpoints live under `/api/v1/lectures/*` and use the global `withErrorHandler` middleware.

---

## How File Uploading Works (Step-by-Step)

```mermaid
sequenceDiagram
    actor Student
    participant UI as Browser UI (/library)
    participant API as POST /api/v1/lectures/upload
    participant R2 as Cloudflare R2 (3almny-lectures)
    participant DB as PostgreSQL (Prisma 7)
    participant BG as Background Pipeline (Next.js after)
    participant AI as Vision OCR (Gemini / OpenCode)

    Student->>UI: Drag-drop or pick PDF(s) (max 20 MB)
    UI->>UI: Pre-flight check (.pdf, size <= 20 MB, %PDF- header)
    UI->>API: XHR multipart POST (live 0% -> 100% progress bar)
    API->>API: Verify auth cookie, size <= 20 MB, and %PDF- magic bytes
    API->>R2: PutObject users/{userId}/lectures/{lectureId}/source.pdf
    API->>DB: Create Lecture (uploadStatus=uploaded, processingStatus=extracting)
    API-->>UI: 201 Created { lecture }
    API--)BG: Schedule processLecturePipeline() via after()

    loop Every 2s while status is extracting
        UI->>DB: GET /api/v1/lectures (live Preparing X/Y progress)
    end

    BG->>BG: pdfjs-dist extracts text, images, logos (>50%), reveals (>85%)
    loop Batches of 20 pages
        BG->>BG: pdftoppm renders slide PNGs (130 DPI)
        BG->>R2: Upload slides/slide-{NNN}.png (max 5 concurrent)
        opt rawText < 30 chars OR hasEmbeddedVisual
            BG->>AI: ocr_slide_v2 (max 3 concurrent, Zod + 1x retry)
            BG->>DB: Log AiTelemetry
        end
        BG->>DB: Save Slide rows & increment processedSlides
    end
    BG->>DB: Mark Lecture processingStatus = ready
    UI-->>Student: Card turns Ready -> Open /lectures/{id}
```

### Why the Pipeline Is Split Into Two Stages
1. **Stage 1 — Fast Upload (`Uploading → Uploaded`):**
   - Browser validates `.pdf`, `<= 20 MB`, and `%PDF-` header bytes *before* uploading a single byte.
   - Uploads via `XMLHttpRequest` (`multipart/form-data`) to `POST /api/v1/lectures/upload` for real-time `%` progress without requiring Cloudflare R2 CORS rules.
   - Server re-validates every guard, stores the PDF in Cloudflare R2 (`users/{userId}/lectures/{lectureId}/source.pdf`), creates the `Lecture` record, and immediately returns `201 Created`.
2. **Stage 2 — Background Slide Preparation (`Preparing X/Y → Ready`):**
   - Runs asynchronously after the HTTP response via Next.js 15 `after()`.
   - Parses every page locally with `pdfjs-dist` (`$0`), renders crisp PNGs in 20-page batches via `pdftoppm`, uploads slide PNGs to R2, and runs Vision OCR (`ocr_slide_v2`) **only** on sparse/scanned slides or slides with real embedded diagrams (ignoring repeated university logos).
   - Updates `processedSlides` in PostgreSQL after each batch while `/library` polls every 2 seconds.
   - If extraction fails (e.g., password-protected or corrupted PDF), the original PDF remains in R2 and the student can click **Retry** (`POST /api/v1/lectures/[id]/retry`) without re-uploading.

---

## Detail Docs (Read Only What Your Task Needs)

- **Backend, R2 Storage & Extraction Pipeline:** [`backend.md`](./backend.md) — Prisma schema (`Lecture`, `Slide`, `AiTelemetry`), IPv4-first R2 client, `/api/v1/lectures/*` endpoints, `pdfjs-dist` + `pdftoppm`, and `ocr_slide_v2` Vision OCR harness.
- **Frontend UI & Student UX:** [`frontend.md`](./frontend.md) — `LectureUploadZone`, `LectureLibraryWorkspace`, `/lectures/[id]`, XHR upload queue, 2-second polling, sequential multi-select study queue, and non-technical copy guidelines.
- **Verification & QA:** [`verification.md`](./verification.md) — Automated guard/extraction tests (`scripts/verify-lectures.ts`), live Cloudflare R2 smoke test (`3almny-lectures`), Playwright UI check, and re-run commands.
- **Original Plan:** [`plan.md`](./plan.md) — Initial FR-2 architecture & rollout plan.

---

## Quick File Map

| Layer | File | Purpose |
| :--- | :--- | :--- |
| **Database** | [`prisma/schema.prisma`](../../../prisma/schema.prisma) | `Lecture`, `Slide`, `AiTelemetry`, and upload/processing enums |
| **Storage** | [`src/lib/storage/r2.ts`](../../../src/lib/storage/r2.ts) | IPv4-first Cloudflare R2 S3 client, key builders, signed URLs, prefix delete |
| **Validation** | [`src/lib/lectures/validation.ts`](../../../src/lib/lectures/validation.ts) | 20 MB cap, `.pdf` MIME, `%PDF-` magic-bytes check, Zod schemas |
| **Extractor** | [`src/lib/lectures/pdf-extractor.ts`](../../../src/lib/lectures/pdf-extractor.ts) | `pdfjs-dist` parser, logo dedup, incremental reveals, logistics filter, `pdftoppm` |
| **Vision OCR** | [`src/lib/ai/ocr-slide.ts`](../../../src/lib/ai/ocr-slide.ts) | `ocr_slide_v2` Gemini primary + OpenCode fallback, Zod + 1x self-heal, telemetry |
| **Orchestrator** | [`src/lib/lectures/process-lecture.ts`](../../../src/lib/lectures/process-lecture.ts) | 20-page batched extraction, R2 PNG upload, selective OCR, DB progress |
| **API Routes** | [`src/app/api/v1/lectures/`](../../../src/app/api/v1/lectures/route.ts) | List, upload, presigned upload-url, complete, detail, retry, delete |
| **Frontend** | [`src/components/lectures/`](../../../src/components/lectures/LectureUploadZone.tsx) | Drag-and-drop upload zone, library grid, polling, sequential queue |
| **Workspace** | [`src/app/lectures/[id]/page.tsx`](../../../src/app/lectures/%5Bid%5D/page.tsx) | Per-lecture slide inspector & 5-tab study studio shell |
