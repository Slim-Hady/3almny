# PDF Upload Frontend & Lecture Workspace (`FR-2`)

Client-side upload flow, live progress polling, library management, and non-technical UX design for `/library` and `/lectures/[id]`.

---

## 1. Non-Technical Student Copy Principle

All user-facing upload and workspace screens intentionally avoid infrastructure or AI jargon (no mentions of Cloudflare R2, S3, `.env`, OCR, MIME types, `%PDF-`, or LaTeX in student-facing labels):

- Upload heading: **`Upload PDFs`** with **`MAX 20 MB`** badge and short prompt (*"Drag and drop your lecture slides here, or choose files from your device."*).
- Processing statuses: **`Uploading · X%`** → **`Preparing X/Y`** → **`Ready`** (or **`Failed`** with a 1-click **Retry** button).
- Slide inspector labels: **`Slides`**, **`Study Slides`**, **`Intro & Admin`**, **`Diagram Notes`**, **`Equations`**.

---

## 2. Browser Client (`src/lib/lectures/client.ts`)

- Uses `apiPath("/lectures...")` from [`src/lib/api/config.ts`](../../../src/lib/api/config.ts) so every request targets `/api/v1/lectures/*`.
- **`validateClientPdfFile(file)`:** Runs before sending bytes over the network:
  1. Checks `.pdf` extension and allowed MIME type.
  2. Checks `0 < file.size <= 20 MB`.
  3. Reads the first 32 bytes (`file.slice(0, 32).arrayBuffer()`) and verifies `%PDF-` magic bytes, returning a plain error message if invalid.
- **`uploadLecturePdf(file, onProgress)`:** Uses `XMLHttpRequest` (`withCredentials = true`) posting `FormData` to `POST /api/v1/lectures/upload` to stream real byte-level upload progress (`0% → 100%`) directly into the UI progress bar.
- Typed helpers: `fetchLectures()`, `fetchLectureDetail(id)`, `retryLectureProcessing(id)`, `deleteLecture(id)`.

---

## 3. Components & Pages

### [`LectureUploadZone.tsx`](../../../src/components/lectures/LectureUploadZone.tsx)
- Tactile Warm Paper drag-and-drop card + **Choose PDF(s)** multi-file picker (`accept=".pdf,application/pdf"`, `multiple`).
- Displays instant Soft Coral validation alerts for rejected files without making network calls.
- Renders a live per-file **Uploading** queue with progress bar (`Uploading · 64%` → `Uploaded · Preparing slides...`) and inline **Retry** / **Dismiss** controls on upload failure.
- Uploads multiple selected files sequentially so bandwidth and progress bars stay smooth.

### [`LectureLibraryWorkspace.tsx`](../../../src/components/lectures/LectureLibraryWorkspace.tsx)
- Mounted inside [`src/app/library/page.tsx`](../../../src/app/library/page.tsx) for authenticated users (Demo Guests remain strictly isolated in `DemoLibraryView`).
- **Auto-Polling:** Polls `GET /api/v1/lectures` every **2 seconds** whenever any lecture is in `pending` or `extracting` state, automatically stopping once all lectures are `ready` or `failed`.
- **Lecture Cards:** Show status pill (`Ready`, `Preparing X/Y`, or `Failed`), live progress bar while preparing, title, original filename, slide count, file size, relative upload date, **Open** link (`/lectures/[id]`), **Retry** button on failure, and two-step inline **Delete** confirmation (`Delete this lecture?` → `Cancel` / `Delete`).
- **Multi-Select Sequential Queue:** Checking 1 or more `Ready` cards displays a Soft Lavender selection bar showing the exact study order (`1. Lecture A → 2. Lecture B`) and opens `/lectures/{firstId}?queue={restIds}` so lectures stay isolated one at a time.

### [`src/app/lectures/[id]/page.tsx`](../../../src/app/lectures/%5Bid%5D/page.tsx)
- Route-protected per-lecture workspace (`unauthenticated → /login`, `demo → /library`).
- Supports `?queue=` navigation (**Next Lecture (N remaining)**) for sequential multi-PDF sessions.
- Displays lecture status, **Open PDF** link (signed R2 URL), **Try Again** button when failed, live 2-second polling if opened while still preparing, and the study tool tabs (`Slides` active now; tabs `1. Visual Lesson` through `5. Slide Chatbot` scaffolded for FR-3..FR-7).
- **Slides View:** Filter chips (`All`, `Study Slides`, `Intro & Admin`) rendering each slide's R2 PNG preview, extracted text, **Diagram Notes**, and **Equations**.
