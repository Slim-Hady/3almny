# FR-2 Implementation Plan — PDF Upload, Cloudflare R2 Storage & Lecture Library

This plan implements **FR-2 (`PDF Upload, Storage & Lecture Library`)** under `/api/v1/lectures/*` using Cloudflare R2, PostgreSQL (Prisma 7), our global error handler (`withErrorHandler`), and the Tactile Study Studio UI.

---

## 1. Environment & Cloudflare R2 Prerequisites

### Currently present in `.env`
- `CLOUD_FLARE_R2_ID` (Cloudflare Account ID)
- `S3_API` (R2 S3-compatible endpoint, e.g. `https://<account-id>.r2.cloudflarestorage.com`)

### Still needed before live R2 uploads
To sign presigned `PUT` / `GET` / `DELETE` requests via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, add these to `.env`:

| Variable | Purpose | Where to get it |
| :--- | :--- | :--- |
| `R2_ACCESS_KEY_ID` | S3 API Access Key ID | Cloudflare Dashboard → R2 → **Manage R2 API Tokens** → Create API Token (Object Read & Write) |
| `R2_SECRET_ACCESS_KEY` | S3 API Secret Access Key | Shown once when creating the R2 API Token |
| `R2_BUCKET_NAME` | Target R2 bucket name (e.g. `3almny-lectures`) | Cloudflare Dashboard → R2 → Buckets |
| `GEMINI_API_KEY` *(optional for Phase 2B OCR)* | Free Vision OCR (`gemini-3.5-flash-lite`) for scanned/diagram slides | Google AI Studio |

### Cloudflare R2 Bucket CORS Policy (Required for direct browser `PUT` uploads)
In Cloudflare Dashboard → R2 → `<your-bucket>` → **Settings → CORS Policy**:
```json
[
  {
    "AllowedOrigins": ["http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Content-Length"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```
*(Alternatively, if you prefer zero CORS setup during local dev, we can proxy small ≤20 MB uploads through `POST /api/v1/lectures/upload` — presigned direct-to-R2 is cleaner and faster, and we can support both or pick one.)*

---

## 2. Database Schema (`prisma/schema.prisma`)

Add two core models linked to `User` with strict cascade delete (`onDelete: Cascade`):

```prisma
enum UploadStatus {
  uploading
  uploaded
  failed
}

enum ProcessingStatus {
  pending
  extracting
  ready
  failed
}

enum SlideCategory {
  study_content
  logistics
}

model Lecture {
  id                     String           @id @default(cuid())
  userId                 String
  user                   User             @relation(fields: [userId], references: [id], onDelete: Cascade)
  title                  String
  originalFileName       String
  fileSizeBytes          Int
  r2PdfKey               String           @unique
  uploadStatus           UploadStatus     @default(uploading)
  processingStatus       ProcessingStatus @default(pending)
  totalSlides            Int              @default(0)
  processedSlides        Int              @default(0)
  skippedLogisticsSlides Int              @default(0)
  errorMessage           String?
  createdAt              DateTime         @default(now())
  updatedAt              DateTime         @updatedAt
  slides                 Slide[]

  @@index([userId, createdAt(sort: Desc)])
}

model Slide {
  id                  String        @id @default(cuid())
  lectureId           String
  lecture             Lecture       @relation(fields: [lectureId], references: [id], onDelete: Cascade)
  slideNumber         Int
  rawText             String        @default("")
  slideCategory       SlideCategory @default(study_content)
  isBlank             Boolean       @default(false)
  hasEmbeddedVisual   Boolean       @default(false)
  isIncrementalReveal Boolean       @default(false)
  ocrUsed             Boolean       @default(false)
  equationsLatex      Json          @default("[]")
  tablesMarkdown      Json          @default("[]")
  diagramDescription  String        @default("")
  r2ImageKey          String?
  createdAt           DateTime      @default(now())

  @@unique([lectureId, slideNumber])
  @@index([lectureId])
}
```

### R2 Key Layout (Per-User & Per-PDF Isolation)
- Original PDF: `users/{userId}/lectures/{lectureId}/source.pdf`
- Rendered Slide PNGs: `users/{userId}/lectures/{lectureId}/slides/slide-{NNN}.png`

Deleting a lecture deletes the `users/{userId}/lectures/{lectureId}/` prefix in R2 and removes the `Lecture` row (cascading all `Slide` rows).

---

## 3. Versioned API Contract (`/api/v1/lectures/*`)

All routes use [`withErrorHandler`](/home/mohamedhady/coding/AI_eduaction/src/lib/errors/with-error-handler.ts) + `requireAuth()` (strict `userId` ownership check on every lecture ID).

| Endpoint | Method | Purpose | Guards & Responses |
| :--- | :--- | :--- | :--- |
| `/api/v1/lectures/upload-url` | `POST` | Request a 5-min presigned R2 `PUT` URL & create `Lecture` (`uploadStatus: "uploading"`) | Validates `.pdf` extension, `application/pdf` MIME, `1 <= fileSizeBytes <= 20_971_520` (20 MB). Returns `201 { lecture, uploadUrl, expiresInSeconds }`. |
| `/api/v1/lectures/:id/complete` | `POST` | Confirm R2 upload finished, verify PDF integrity, kick off slide extraction | Calls R2 `HeadObject` (verifies object exists & `<= 20 MB`) + reads first 5 bytes (`%PDF-` magic bytes!). Rejects corrupt/fake PDFs (deletes R2 object + sets `failed`). Transitions `uploadStatus: "uploaded"`, `processingStatus: "extracting"`. |
| `/api/v1/lectures` | `GET` | List current user's lectures ordered newest-first | Returns `{ lectures: LectureSummary[] }` including both `uploadStatus`, `processingStatus`, `processedSlides / totalSlides`, and `errorMessage`. |
| `/api/v1/lectures/:id` | `GET` | Get single lecture + extracted slides (with short-lived signed R2 URLs for slide PNGs) | Ownership check (`404` if not found or another user's). |
| `/api/v1/lectures/:id/retry` | `POST` | Retry failed processing (or issue a fresh presigned URL if `uploadStatus === "failed"`) | Resets `errorMessage`, restarts stage cleanly. |
| `/api/v1/lectures/:id` | `DELETE` | Permanently delete lecture, all R2 objects under its prefix, and DB records | Ownership check → batch delete R2 objects → delete `Lecture` row → returns `200 { ok: true }`. |

---

## 4. Two-Stage Upload & Slide Extraction Pipeline

```mermaid
flowchart LR
    A["Pick / Drop PDF (<= 20 MB)"] --> B["Client Check: .pdf + Size + %PDF- Header"]
    B --> C["POST /api/v1/lectures/upload-url"]
    C --> D["Direct PUT to R2 (Live % Progress)"]
    D --> E["POST /api/v1/lectures/:id/complete"]
    E --> F["Server Verify: R2 Size + %PDF- Magic Bytes"]
    F --> G["Extract Pages Locally (pdfjs-dist)"]
    G --> H{"< 30 chars OR Embedded Visual?"}
    H -->|"No (Digital Text)"| I["Classify Logistics Locally + Save Slide"]
    H -->|"Yes (Scan / Diagram)"| J["Render Slide PNG -> R2 + Vision OCR (Max 3 Concurrent)"]
    J --> I
    I --> K["Status: Ready (Open Lecture Workspace)"]
```

### Edge-Case Guards (from `docs/decision/02-pdf-upload-library/3-guards.md`)
1. **Strict PDF Magic Bytes (`%PDF-`):** Checked client-side (instant UX feedback) AND server-side on R2 bytes (prevents renamed `.exe`/`.docx`).
2. **Hard 20 MB Cap:** Enforced on frontend input, presigned URL `ContentLength`, and R2 `HeadObject` verification.
3. **Password-Protected / Corrupted / 0-Page PDF:** Caught cleanly during extraction → `processingStatus: "failed"` with user-friendly message (*"This PDF is password-protected. Unlock and re-upload."*).
4. **Repeated University Logo Deduplication:** Track image dimensions/hashes across pages; ignore any small graphic repeating on `> 50%` of slides so logos don't trigger unnecessary Vision OCR.
5. **Incremental Reveal Slides (`> 85%` text overlap):** Store PNG + flag `isIncrementalReveal: true` for downstream FR-3/FR-5 merging.
6. **Large Decks (`> 100` slides):** Process in batches of 20 pages, cap Vision OCR concurrency to 3 in-flight, and update `processedSlides` progressively so UI shows real progress.
7. **Single-Page OCR Fault Isolation:** If Vision OCR fails on 1 page (or `GEMINI_API_KEY` isn't configured yet), store local `rawText` + `r2ImageKey` and continue — never block the rest of the deck from reaching `Ready`.

---

## 5. Frontend UX (`/library` — Tactile Study Studio)

1. **Interactive Upload Drop-Zone (Top of `/library`):**
   - Drag-and-drop or click to pick one or multiple `.pdf` files (`≤ 20 MB` each).
   - Instant client validation errors in Soft Coral alert banners (never silent).
   - Multi-file upload queue showing **two-stage status pills** per file:
     - Stage 1: `Uploading · 64%` (real XHR progress bar) → `Uploaded` / `Upload Failed` (`Retry`)
     - Stage 2: `Extracting Slides · 12/40` (polled every 2s while `extracting`) → `Ready` / `Failed` (`Retry`)
2. **Lecture Library Grid:**
   - Warm Paper Neo-Brutalist cards showing title, file size, slide count, skipped logistics count, status badge, **Open Workspace** CTA (`/lectures/[id]`), **Delete** button (with tactile confirmation), and **Multi-Select Checkboxes** for sequential per-PDF actions (`PDF 1 → PDF 2 → PDF 3`).
3. **Demo Mode Isolation:**
   - Demo Guests continue seeing the 3 read-only sample lectures cleanly; authenticated users get the full R2-backed upload & library experience.

---

## 6. Phased Rollout Order

- **Phase 2A (Storage + Upload Core):** Add Prisma models & migration, build `src/lib/storage/r2.ts` (IPv4-safe S3 client using `@aws-sdk/client-s3`), implement `/api/v1/lectures/*` endpoints, and wire real drag-and-drop upload + progress + delete on `/library`.
- **Phase 2B (Slide Extraction + Vision OCR):** Add local `pdfjs-dist` text/visual/logo extraction + PNG rendering to R2 + optional `gemini-3.5-flash-lite` Vision OCR harness (`ocr_slide_v2`) with concurrency=3 and single-page fault isolation.
- **Phase 2C (Verification):** Run automated backend API contract tests + Playwright live upload/delete E2E test with a real sample PDF and verify R2 cleanup.
