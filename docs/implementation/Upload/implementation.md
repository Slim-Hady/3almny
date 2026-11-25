# FR-2 Implementation Summary — Cloudflare R2 PDF Upload & Lecture Library

This document records the implemented FR-2 stack for **3almny** under `/api/v1/lectures/*`, backed by Cloudflare R2 (`3almny-lectures`), PostgreSQL (Prisma 7), local slide extraction (`pdfjs-dist` + `pdftoppm`), and selective Vision OCR (`ocr_slide_v2`).

---

## 1. Database Schema (`prisma/schema.prisma`)

- Added `UploadStatus` (`uploading`, `uploaded`, `failed`), `ProcessingStatus` (`pending`, `extracting`, `ready`, `failed`), and `SlideCategory` (`study_content`, `logistics`).
- Added `Lecture` (linked to `User` with `onDelete: Cascade`), `Slide` (unique `[lectureId, slideNumber]`, cascade delete), and `AiTelemetry` (records OCR model, provider, retries, latency, and error codes).

---

## 2. Cloudflare R2 Storage (`src/lib/storage/r2.ts`)

- Uses `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` + `@smithy/node-http-handler` with an **IPv4-first `https.Agent({ family: 4, keepAlive: true })`** to avoid IPv6 Happy-Eyeballs timeouts.
- Resolves endpoint from `S3_API` (or `https://${CLOUD_FLARE_R2_ID}.r2.cloudflarestorage.com`) and bucket from `R2_BUCKET_NAME` (defaults to `3almny-lectures`).
- Enforces per-user, per-lecture object isolation:
  - Source PDF: `users/{userId}/lectures/{lectureId}/source.pdf`
  - Slide PNGs: `users/{userId}/lectures/{lectureId}/slides/slide-{NNN}.png`
- When `R2_ACCESS_KEY_ID` or `R2_SECRET_ACCESS_KEY` is missing in `.env`, throws `ServiceUnavailableError` (`503 R2_NOT_CONFIGURED`) via `withErrorHandler`.

---

## 3. Versioned API Routes (`/api/v1/lectures/*`)

All routes use `withErrorHandler` (zero manual `try/catch` boilerplate) and `requireAuthenticatedUser()` with strict `userId` ownership isolation:

| Endpoint | Method | Behavior |
| :--- | :--- | :--- |
| `/api/v1/lectures` | `GET` | Lists current user's lectures newest-first + safe R2 configuration status. |
| `/api/v1/lectures/upload` | `POST` | Multipart `.pdf` upload with strict `.pdf` MIME, `<= 20 MB`, and `%PDF-` magic-bytes guards. Uploads to R2, persists `Lecture`, and runs background slide extraction via Next.js `after()`. |
| `/api/v1/lectures/upload-url` | `POST` | Generates a 5-minute presigned R2 `PUT` URL for direct browser uploads. |
| `/api/v1/lectures/[id]/complete` | `POST` | Verifies presigned R2 object size + `%PDF-` magic bytes and triggers background extraction. |
| `/api/v1/lectures/[id]` | `GET` | Returns lecture details, ordered slides, and short-lived signed R2 URLs for the PDF and slide PNGs. |
| `/api/v1/lectures/[id]/retry` | `POST` | Resets error state and re-runs slide extraction from the stored R2 PDF. |
| `/api/v1/lectures/[id]` | `DELETE` | Deletes all R2 objects under `users/{userId}/lectures/{lectureId}/` and cascades DB deletion. |

---

## 4. Slide Extraction & Vision OCR Pipeline

- **Local Extraction (`src/lib/lectures/pdf-extractor.ts`):**
  - Parses text & image operators with `pdfjs-dist/legacy/build/pdf.mjs`.
  - Detects password-protected PDFs, corrupted files, and 0-page decks with clear user-facing errors.
  - Deduplicates repeated university logos appearing on `> 50%` of pages so logos do not trigger Vision OCR.
  - Flags incremental reveal slides (`> 85%` token overlap with previous slide).
  - Classifies pure-text cover, syllabus, office-hours, outline, references, and Q&A slides as `logistics` locally at `$0`.
  - Renders slide PNGs in safe 20-page batches via `pdftoppm` (`execFile`, no shell).
- **Selective Vision OCR (`src/lib/ai/ocr-slide.ts`):**
  - Runs `ocr_slide_v2` ONLY when `rawText.length < 30 || hasEmbeddedVisual`, capped at 3 concurrent calls.
  - Uses IPv4-first HTTPS (`src/lib/http/ipv4-https.ts`), Gemini Vision primary with OpenCode failover, Zod boundary validation, 1x self-healing retry, telemetry logging, and single-page fault isolation.

---

## 5. Frontend UI (`/library` & `/lectures/[id]`)

- [`LectureUploadZone.tsx`](/home/mohamedhady/coding/AI_eduaction/src/components/lectures/LectureUploadZone.tsx): Multi-file drag-and-drop drop-zone with client-side `.pdf` + `20 MB` + `%PDF-` magic-byte validation, live XHR `%` progress bars, retry/dismiss controls, and R2 credential guidance banner.
- [`LectureLibraryWorkspace.tsx`](/home/mohamedhady/coding/AI_eduaction/src/components/lectures/LectureLibraryWorkspace.tsx): 2-second auto-polling during extraction, two-stage status badges, multi-select sequential study queue (`PDF 1 -> PDF 2`), and inline delete confirmation.
- [`src/app/lectures/[id]/page.tsx`](/home/mohamedhady/coding/AI_eduaction/src/app/lectures/%5Bid%5D/page.tsx): Lecture workspace displaying extracted slide PNGs, `Study Content` vs `Logistics` filters, Vision OCR diagram/equation output, and the 5 studio tabs ready for FR-3 through FR-7.
