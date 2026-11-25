# PDF Upload Backend, R2 Storage & Extraction Pipeline (`FR-2`)

Backend implementation details for `/api/v1/lectures/*`, Cloudflare R2 object storage, PostgreSQL persistence, local PDF extraction, and selective Vision OCR.

---

## 1. Environment Variables (`.env`)

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `CLOUD_FLARE_R2_ID` | Yes | Cloudflare Account ID (used to derive endpoint if `S3_API` is omitted) |
| `S3_API` | Yes | R2 S3-compatible endpoint (`https://<account-id>.r2.cloudflarestorage.com`) |
| `R2_BUCKET_NAME` | Yes | Target R2 bucket name (`3almny-lectures`) |
| `R2_ACCESS_KEY_ID` | Yes | Cloudflare R2 S3 API Access Key ID (Object Read & Write) |
| `R2_SECRET_ACCESS_KEY` | Yes | Cloudflare R2 S3 API Secret Access Key |
| `GEMINI_API_KEY` | Optional | Primary Vision OCR provider (Gemini Vision) |
| `OPENCODE_API_KEY` | Optional | Fallback Vision OCR provider if Gemini is unavailable or rate-limited |
| `DEV_FREE_MODELS` | Optional | `true` for free-tier dev models |

---

## 2. Database Schema (`prisma/schema.prisma`)

- **`Lecture`**: Stores `userId` (`onDelete: Cascade`), `title`, `originalFileName`, `fileSizeBytes`, `r2PdfKey` (unique), `uploadStatus` (`uploading | uploaded | failed`), `processingStatus` (`pending | extracting | ready | failed`), `totalSlides`, `processedSlides`, `skippedLogisticsSlides`, and `errorMessage`. Indexed on `(userId, createdAt DESC)`.
- **`Slide`**: Linked to `Lecture` (`onDelete: Cascade`) with unique `(lectureId, slideNumber)`. Stores `rawText`, `slideCategory` (`study_content | logistics`), `isBlank`, `hasEmbeddedVisual`, `isIncrementalReveal`, `ocrUsed`, `equationsLatex` (JSON), `tablesMarkdown` (JSON), `diagramDescription`, and `r2ImageKey`.
- **`AiTelemetry`**: Records `lectureId`, `task`, `promptVersion`, `model`, `provider`, `slideNumber`, `cacheHit`, `retries`, `latencyMs`, `success`, and `errorCode`.

---

## 3. Cloudflare R2 Storage Service (`src/lib/storage/r2.ts`)

- Built with `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, and `@smithy/node-http-handler`.
- Uses an **IPv4-first HTTPS agent** (`new https.Agent({ family: 4, keepAlive: true, maxSockets: 25 })`) with `region: "auto"` and `forcePathStyle: true` so networks without IPv6 routing never hit Node Happy-Eyeballs timeouts.
- **Object Key Isolation:**
  - Original PDF: `users/{userId}/lectures/{lectureId}/source.pdf`
  - Slide PNGs: `users/{userId}/lectures/{lectureId}/slides/slide-{NNN}.png`
  - Deletion removes the entire `users/{userId}/lectures/{lectureId}/` prefix via paginated `ListObjectsV2Command` + `DeleteObjectsCommand`.
- **Missing Credential Guard:** Throws `ServiceUnavailableError` (`503 R2_NOT_CONFIGURED`) with a clean non-technical user message while logging the exact missing env vars on the server.

---

## 4. Versioned API Routes (`/api/v1/lectures/*`)

Every route runs in `nodejs` runtime, wraps its handler in [`withErrorHandler`](../../../src/lib/errors/with-error-handler.ts) (zero manual `try/catch` boilerplate), and enforces ownership with [`requireAuthenticatedUser()`](../../../src/lib/auth/require-auth.ts).

| Route | Method | Auth | Request / Behavior | Response |
| :--- | :--- | :--- | :--- | :--- |
| `/api/v1/lectures` | `GET` | Session | Lists the current user's lectures newest-first + safe `storage` status | `200 { lectures, storage }` |
| `/api/v1/lectures/upload` | `POST` | Session | `multipart/form-data` with `file`. Validates `.pdf`, MIME, `<= 20 MB`, and `%PDF-` magic bytes → uploads to R2 → inserts `Lecture` → schedules `processLecturePipeline()` via Next.js `after()` | `201 { lecture }` |
| `/api/v1/lectures/upload-url` | `POST` | Session | JSON `{ fileName, mimeType, fileSizeBytes }`. Issues 5-min presigned R2 `PUT` URL and creates `uploading` row | `201 { lecture, uploadUrl, expiresInSeconds }` |
| `/api/v1/lectures/[id]/complete` | `POST` | Owner | Runs R2 `HeadObject` (size `<= 20 MB`) + `Range: bytes=0-31` (`%PDF-` check). Deletes fake objects from R2; starts `after()` extraction on valid PDFs | `200 { lecture }` |
| `/api/v1/lectures/[id]` | `GET` | Owner | Fetches lecture + ordered slides + 1-hour signed R2 URLs for the PDF and each slide PNG | `200 { lecture, pdfUrl, slides }` |
| `/api/v1/lectures/[id]/retry` | `POST` | Owner | Resets `processingStatus` to `extracting` + `errorMessage: null`, re-downloads PDF from R2 in `after()` | `202 { lecture }` |
| `/api/v1/lectures/[id]` | `DELETE` | Owner | Deletes all R2 objects under `users/{userId}/lectures/{lectureId}/` and deletes `Lecture` row (cascades `Slide` & `AiTelemetry`) | `200 { ok: true, id }` |

Cross-user access to any `[id]` route returns `404 NOT_FOUND` so lecture IDs cannot be enumerated.

---

## 5. Local PDF Extraction & PNG Rendering (`src/lib/lectures/pdf-extractor.ts`)

- Configured via `serverExternalPackages: ["pdfjs-dist"]` in [`next.config.ts`](../../../next.config.ts) and loaded from `pdfjs-dist/legacy/build/pdf.mjs`.
- **Guards:**
  - Encrypted / password-protected PDFs throw `PdfExtractionError("PASSWORD_PROTECTED")` → user sees *"This PDF is password-protected. Unlock and re-upload."*
  - Corrupt or 0-page PDFs throw `PdfExtractionError("CORRUPTED_PDF" | "EMPTY_PDF")`.
- **Per-Slide Local Analysis (`$0`):**
  - Reconstructs clean line-broken text from `page.getTextContent()`.
  - Inspects `page.getOperatorList()` for `paintImageXObject` / `paintInlineImageXObject` / `paintImageMaskXObject`.
  - **Repeated Logo Deduplication:** Any image fingerprint appearing on `> 50%` of pages (for decks with `>= 3` pages) is ignored as a template/university logo so it does not trigger Vision OCR.
  - **Incremental Reveal Detection:** Flags slides sharing `> 85%` of the preceding slide's tokens (`isIncrementalReveal: true`).
  - **Local Logistics Classifier:** Pure-text cover pages, instructor contact/office hours, syllabus/grading, outlines, references, and Q&A/Thank-You slides are classified as `logistics` locally.
- **Slide PNG Rendering:** Runs `pdftoppm -png -r 130 -f <start> -l <end>` via `child_process.execFile` (no shell) in 20-page batches inside a temporary directory that is always removed in `finally`.

---

## 6. Selective Vision OCR Harness (`src/lib/ai/ocr-slide.ts`)

- **Trigger Rule:** Invoked only when `!isBlank && (rawText.length < 30 || hasEmbeddedVisual)` with max concurrency = **3**.
- **Transport:** Uses shared IPv4-first [`ipv4HttpsRequest`](../../../src/lib/http/ipv4-https.ts).
- **Routing:** Gemini Vision primary (`gemini-2.5-flash-lite` / `gemini-2.0-flash`, overridable via `GEMINI_OCR_MODEL`) → OpenCode vision fallback (`OPENCODE_API_KEY`).
- **Self-Healing & Fault Isolation:** Parses model JSON against `ocrSlideOutputSchema` (Zod), performs 1x remediation retry on schema error, logs `AiTelemetry`, and falls back safely to local `rawText` + `r2ImageKey` if a single slide fails so the rest of the lecture still reaches `ready`.
