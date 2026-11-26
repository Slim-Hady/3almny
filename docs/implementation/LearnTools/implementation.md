# Learn Tools Implementation — Summary (FR-5), Cheat Sheet (FR-6) & Slide Chatbot (FR-7)

Concise engineering reference for the three remaining Learn workspace features in `3almny`, completing all 6 tabs of `/lectures/[id]`.

---

## 1. Database Schema (`prisma/schema.prisma`)

- `enum SummaryMode { DETAILED FAST }`
- `model LectureSummary` — cached per `@@unique([lectureId, mode])` with `schemaVersion`, `promptVersion`, `modelUsed`, `providerUsed`, `sectionCount`, `estimatedReadMinutes`, and `summaryJson`.
- `model LectureCheatSheet` — cached per `lectureId @unique` with `cardCount` and `cheatSheetJson`.
- `model SlideChatMessage` — persistent per `(lectureId, userId)` conversation log (`@@index([lectureId, userId, createdAt])`) storing `role`, `content`, `activeSlideNumber`, `highlightedText`, `scope`, and `citedSlides`.

---

## 2. AI Routing & Prompts (`src/lib/ai/routes.ts`)

| Task | Dev Route (`DEV_FREE_MODELS="true"`) | Prod Route | Notes |
| --- | --- | --- | --- |
| `summary_detailed` | `gemini-3.5-flash` -> `gemini-3.5-flash-lite` -> `gemma-4-31b-it` | `go:kimi-k2.5` -> `go:glm-5` -> `gemini-3.5-flash` | Structured slide-by-slide sections, diagram walkthroughs, equations, exam tips |
| `summary_fast` | `gemini-3.5-flash-lite` -> `gemini-3.5-flash` -> `gemma-4-31b-it` | `go:deepseek-v4.1-flash` -> `gemini-3.5-flash-lite` | 3-minute rapid scan, crisp takeaways & exam signals |
| `cheat_sheet` | `gemini-3.5-flash` -> `gemini-3.5-flash-lite` -> `gemma-4-31b-it` | `go:kimi-k2.5` -> `gemini-3.5-flash` | Color-coded cards (`formula`, `definition`, `exam_trap`, `step`, `comparison`) + Night-Before Checklist |
| `slide_chat` | `gemini-3.5-flash-lite` -> `gemini-3.5-flash` -> `gemma-4-31b-it` | `go:deepseek-v4.1-flash` -> `gemini-3.5-flash-lite` | Multimodal vision (`slide_N.png` from R2) + neighbors (`N-1, N+1` + mentioned `"slide K"`) + last 6 history turns |

All routes pre-strip blank & logistics slides (`slideCategory === "study_content"`) before prompt construction, validate output with Zod (`allowBestEffortAfterRetry`), and deduplicate concurrent builds via in-flight maps.

---

## 3. API Endpoints

### FR-5 — Summary (`3. Summary`)
- `GET /api/v1/lectures/[id]/summary` — `$0` DB cache check returning `{ detailed, fast, status }` (no AI call).
- `POST /api/v1/lectures/[id]/summary` — Body `{ mode: "DETAILED" | "FAST", forceRegenerate?: boolean }`. Generates/caches the chosen mode only.
- `GET /api/v1/lectures/[id]/summary/pdf?mode=DETAILED|FAST` — Streams a real A4 `application/pdf` (`Content-Disposition: attachment`).

### FR-6 — Cheat Sheet (`4. Cheat Sheet`)
- `GET /api/v1/lectures/[id]/cheatsheet` — `$0` DB cache check (`{ status: "not_generated" | "ready", cheatSheet?, meta? }`).
- `POST /api/v1/lectures/[id]/cheatsheet` — Body `{ forceRegenerate?: boolean }`. Generates & persists color-coded cheat sheet JSON.
- `GET /api/v1/lectures/[id]/cheatsheet/pdf` — Streams a colorful 2-column A4 Neo-Brutalist `application/pdf`.

### FR-7 — Slide Chatbot (`5. Slide Chatbot`)
- `GET /api/v1/lectures/[id]/chat` — Returns persisted chat history for `(lectureId, userId)`.
- `POST /api/v1/lectures/[id]/chat` — Body `{ message, activeSlideNumber, highlightedText?, scope: "slide_plus_context" | "whole_lecture" }`. Fetches active slide PNG from R2 for multimodal vision grounding, persists both user & assistant turns, and returns sanitized `citedSlides` + `suggestedFollowUps`.
- `DELETE /api/v1/lectures/[id]/chat` — Clears conversation history for the current user on that lecture.

All 3 features include full interactive Demo Mode support (`src/lib/demo/demo-learn-tools.ts`) without requiring login.

---

## 4. Pooled Server PDF Renderer (`src/lib/pdf/render-pdf.ts`)

- Uses a module-level pooled headless Chromium instance via `playwright-core` (configured in `next.config.ts` `serverExternalPackages`).
- Rewrites local `node_modules/katex/dist/katex.min.css` font URLs to `file://` URIs so every KaTeX formula renders crisp vector typography offline with zero network dependency.
- Detailed Summary PDFs embed the professor's real lecture slide PNGs fetched from Cloudflare R2 as inline base64 data URIs (`loadSlideImageDataUri`), with crisp SVG slide previews for demo decks (`buildDemoSlideSvgDataUri`).
- Warm Paper Neo-Brutalist print styling (`printBackground: true`, `break-inside: avoid`, `@page` running headers/footers with CSS-safe string escaping).

---

## 5. Frontend Studios & Workspace Integration

- [`SummaryStudio.tsx`](file:///home/mohamedhady/coding/AI_eduaction/src/components/summary/SummaryStudio.tsx): Mode-First Chooser + Confirm, large sharp professor slides beside plain-English explanations, multi-slide switcher + click-to-zoom high-res lightbox, 2-column Fast Summary grid, and 1-click PDF downloads.
- [`CheatSheetStudio.tsx`](file:///home/mohamedhady/coding/AI_eduaction/src/components/cheatsheet/CheatSheetStudio.tsx): Renders **on the website first** as a color-coded masonry board (`Formulas` Butter Yellow, `Definitions` Sage Mint, `Exam Traps` Terracotta Coral, `Steps` Soft Lavender, `Comparisons` Ink tables) with category filters, interactive Night-Before Rapid Checklist, and 1-click Colorful PDF download.
- [`SlideChatbotStudio.tsx`](file:///home/mohamedhady/coding/AI_eduaction/src/components/slide-chat/SlideChatbotStudio.tsx): Resizable split-screen study desk with Continuous Scroll (`IntersectionObserver` auto slide tracking) + Single Slide Focus (keyboard arrows), Zoom (`Fit`/`115%`/`135%`), Highlight-to-Ask floating pill, scope toggle (`Slide N + Context` / `Whole Lecture`), clickable `[Slide X]` citation pills that jump & spotlight the slide, Read Aloud TTS, optional voice dictation, Fullscreen Study Desk, and mobile tabbed layout.
- [`src/app/lectures/[id]/page.tsx`](file:///home/mohamedhady/coding/AI_eduaction/src/app/lectures/[id]/page.tsx): Enables all 6 studio tabs (`Slides`, `1. Visual Lesson`, `2. Excalidraw Tutor`, `3. Summary`, `4. Cheat Sheet`, `5. Slide Chatbot`), `$0` cache checks, non-blocking Ready banners, and `AlmyConfirmModal` guards for rebuilds.
