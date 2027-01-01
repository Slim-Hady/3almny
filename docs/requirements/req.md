# 3almny — Requirements Specification (`req.md`)

This document defines the organized functional requirements, user stories, acceptance criteria, and key technical specifications for **3almny** (AI Educathon 2026).

---

## Global System Rules

1. **Per-PDF Isolation (Each PDF Alone):**
   - Every uploaded PDF creates its own independent **Lecture Workspace** with isolated sessions (`Visual Lesson`, `Excalidraw Tutor`, `Summary`, `Cheat Sheet`, and `Slide Chatbot`).
   - If a user selects multiple PDFs (e.g., PDF 1, PDF 2, PDF 3) for generation, the system processes them **one by one (`1 → 2 → 3`)** and produces separate outputs per PDF—never merging multiple PDFs into a single mixed summary or lesson.
2. **Global 8-Bit Mascot (`3almny`):**
   - The **3almny** pixel-art companion exists across all screens of the app, reacts to user progress (hints, cheers, playful study check-ins), and includes a 1-click hide/mute toggle.
3. **Simple-English Tutoring:**
   - Every AI explanation, Excalidraw note, summary, and chatbot answer uses clear, plain English suitable for undergraduates preparing for exams.
4. **Smart Logistics Slide Filtering (Study Material First):**
   - Course overview, grading policy, office hours, syllabus, attendance, and "Thank You" slides are automatically flagged as `logistics`.
   - **Visual Lesson (`FR-3`) & Cheat Sheet (`FR-6`):** Completely exclude `logistics` slides—only real learnable exam concepts appear.
   - **Excalidraw Tutor (`FR-4`) & Summary (`FR-5`):** Condense any logistics slides into at most **2–3 brief lines** at the top instead of wasting full slides or topic frames explaining them.

---

## Functional Requirements

### 1. Authentication & Access (`FR-1`)

- **User Story:** As a student, I want to create an account or sign in quickly so my uploaded lectures and saved study boards stay linked to me.
- **Requirements:**
  - `1.1` **Sign Up:** Users can register with `username`, `email`, and `password`.
  - `1.2` **Email Login:** Users can log in with `email` and `password`.
  - `1.3` **Google Login:** Users can sign in with one click using Google OAuth.
  - `1.4` **Logout:** Authenticated users can sign out cleanly.
  - `1.5` **Frontend Demo / Guest Mode:** A lightweight frontend-only entry option allows judges or first-time visitors to explore pre-loaded sample lectures immediately without registration friction.
- **Done When:** A user can register, log in via email or Google, log out, or enter Demo Mode and reach the Lecture Library.

---

### 2. PDF Upload, Storage & Lecture Library (`FR-2`)

- **User Story:** As a student, I want to upload my professor's lecture PDF, watch its progress clearly, and return to any previous lecture later.
- **Requirements:**
  - `2.1` **PDF Upload (Max 20 MB):** Users can upload `.pdf` files up to **20 MB** (files over 20 MB or non-PDF files show a clear validation error).
  - `2.2` **Cloudflare R2 Storage:** Uploaded PDFs and extracted slide images are stored securely in **Cloudflare R2**.
  - `2.3` **Two-Stage Status Tracking:**
    - **Upload Status:** `Uploading` → `Uploaded` / `Failed` (with retry option).
    - **Processing Status:** `Extracting Slides` → `Ready` / `Failed`.
  - `2.4` **Lecture Library & Management:** Users see a dashboard of all their uploaded PDFs, can open any PDF to resume its saved sessions, can **Delete** a PDF (removing its stored files and sessions), and can select multiple PDFs to run per-PDF generation sequentially (`PDF 1 → PDF 2 → PDF 3`).
- **Done When:** Uploading a valid ≤20 MB PDF saves to Cloudflare R2, displays both upload and slide-extraction statuses accurately, appears in the Lecture Library, and supports deletion.

---

### 3. Isometric 2.5D Visual Lesson (`FR-3`)

- **User Story:** As a student, I want my lecture PDF turned into a living, animated step-by-step 2.5D visual lesson organized into topic folders like *System Design* and *Algo Lab*—skipping boring syllabus/grading slides and turning plain text-only concepts into interactive flashcards.
- **Requirements:**
  - `3.1` **Step-by-Step Animated Lessons:** Visualizable study concepts render as progressive, animated **Isometric 2.5D SVG** steps (`Step 1 of N`, `PROBLEM`, `READ`, `KEY IDEA`, `COST`)—never static flat images.
  - `3.2` **Left Collapsible Topic Folder Tree:** Multi-topic lectures automatically split into collapsible **Topic Folders → Sub-Topics** on the left sidebar (inspired by *Algo Lab* / *System Design*). Single-topic or 1-slide PDFs stay clean as a single flat lesson item without forced folders.
  - `3.3` **Playback & Navigation Controls:** Users can control lessons with **`Play` / `Pause`**, **`Replay` (`R`)**, a bottom horizontal step timeline, and keyboard shortcuts (`←`, `→`, `Space`, `R`).
  - `3.4` **Visualize First, Interactive Flashcards Second, Zero Logistics:**
    - **Skip Logistics Completely:** Course overview, grading rules, office hours, and "Thank You" slides are excluded entirely from the Visual Lesson.
    - **Flashcards for Plain Concepts:** The AI visualizes as much real study content as possible; for genuinely plain verbal definitions/rules that don't benefit from a 2.5D diagram, it renders an interactive **Flip Flashcard Deck** (`Front Question` ↔ `Back Simple Answer` + `Got It` / `Review Again`) instead of passive text.
  - `3.5` **Draw-to-Unlock Checkpoints:** Every 1–2 visual steps, `Next` can lock behind a quick interactive visual check (select/label/sketch the next step) validated by AI before unlocking.
  - `3.6` **3almny Mascot Integration:** Users see and interact with **3almny** pixel companion alongside the lesson.

#### Technical Specification — AI-to-JSON Animation Pipeline (`FR-3-TECH`)
The AI **never writes raw SVG markup** (which breaks layout and animations). Instead, the system runs a deterministic 4-stage pipeline:

1. **Complete Slide Extraction & Visual Detection:**
   - Parse each PDF page into `{ slideNumber, rawText, equationsLatex, hasEmbeddedVisual, slideImageUrl (stored in R2) }`.
   - Trigger Vision OCR through the provider selected by `AI_PROVIDER` (Gemini `GEMINI_MODEL` or OpenCode Go `gpt-6-luna`) whenever **either** `rawText.length < 30` (scanned/photo slide) **OR** `hasEmbeddedVisual === true` (slide contains a chart, figure, or diagram beside digital text, ignoring tiny repeated logos) so **100% of PDF content** is captured.
2. **AI Logistics Filter, Topic Folder Splitter & Timeline JSON Generation:**
   - Backend filters out `logistics` slides, groups remaining study slides into **Topic Folders → Sub-Topics** (or a single flat module if short), and produces a strict `VisualLessonBlueprint`:
     ```json
     {
       "pdfId": "lec_01",
       "schemaVersion": "1.1",
       "title": "Memory & Pointers",
       "folders": [
         {
           "folderId": "topic_01",
           "folderTitle": "01 · Memory & Pointers",
           "modules": [
             {
               "moduleId": "mod_1_1",
               "title": "Follow the Pointer",
               "slideNumbers": [4],
               "visualType": "isometric_memory",
               "steps": [
                 {
                   "stepIndex": 1,
                   "badge": "READ",
                   "heading": "Follow the pointer",
                   "explanation": "Read address 102 inside p, jump to cell 102, and grab 42.",
                   "callout": { "type": "COST", "text": "One extra memory hop per node." },
                   "codeLines": ["x <- 42", "p <- address of x", "read value at p // 42"],
                   "activeCodeLine": 2,
                   "sceneState": {
                     "nodes": [{ "id": "x", "slot": 102, "value": "42", "style": "coral_hatch" }],
                     "arrows": [{ "from": "p", "to": "x", "animateDraw": true }],
                     "packets": [{ "pathId": "p_to_x", "label": "hop", "color": "coral" }],
                     "callouts": [{ "target": "x", "text": "value at p -> 42" }]
                   },
                   "checkpoint": null
                 }
               ]
             }
           ]
         }
       ]
     }
     ```
   - **Supported `visualType` Engines (5 Animated 2.5D Templates + 1 Interactive Flashcard Deck):**
     1. `isometric_flow` — Client/server/database/cache nodes with animated request/response/handshake packets and live latency counters.
     2. `isometric_memory` — 3D memory strips, address slots, hatched value cubes, and self-drawing pointer arrows.
     3. `isometric_stack` — Vertically stacked 3D plates where the active theory layer slides out and highlights.
     4. `isometric_compare` — Dual side-by-side isometric platforms for trade-offs (e.g., Stack vs. Heap, TCP vs. UDP).
     5. `math_intuition` — Interactive color-coded **Equation Anatomy** (clickable symbols) paired with a geometric 2.5D intuition plot (e.g., gradient valley, matrix grid, probability tree).
     6. `flashcard_deck` — Tactile flip-card active recall (`Front Question` ↔ `Back Answer + Slide Ref`) for plain non-visual study concepts (used only when visualization doesn't fit; logistics slides are excluded entirely).
3. **Frontend Morphing Animation Engine:**
   - Renders one persistent SVG scene per module and **morphs state smoothly between steps** (Framer Motion / SVG transitions): cubes drop in with spring physics, arrows draw via `stroke-dashoffset`, packets travel along SVG paths, and active pseudocode/state rows highlight in sync.
4. **Database Caching & Validation:**
   - Validate every LLM response against the JSON schema (auto-retry once on schema mismatch, fallback cleanly to `flashcard_deck` if a module is malformed).
   - Cache the validated JSON per `pdfId` in PostgreSQL so re-opening the lesson is **instant and costs $0 in re-generation**.

- **Done When:** Any uploaded PDF generates a cached, schema-valid animated 2.5D lesson with collapsible Topic Folders on the left (flat if 1 topic/slide), zero logistics/grading slides, smooth `Play`/`Pause`/`Replay` animations, interactive Flip Flashcards for plain verbal concepts, and working checkpoints.

---

### 4. Excalidraw Whiteboard Tutor (`FR-4`)

- **User Story:** As a student, I want a real embedded Excalidraw board that acts like a private pen-and-paper teacher—explaining slides, answering my interruptions, quizzing me mid-lesson, and grading me when I teach the lecture back.
- **Requirements:**
  - `4.1` **Real Excalidraw Integration:** Uses the real embedded **Excalidraw** engine (`@excalidraw/excalidraw` + programmatic Excalidraw JSON API / MCP helper) rather than a rough custom canvas.
  - `4.2` **Numbered Topic Sections & Ordered Board Layout:**
    - Before drawing on the board, the AI groups the lecture's slides into clear, ordered **Topics** (for example, a 30-slide lecture grouped into **`01 · Topic Name (Slides 1–10)`**, **`02 · Topic Name (Slides 11–20)`**, **`03 · Topic Name (Slides 21–30)`**).
    - Every topic is placed inside its own **clearly labeled, numbered section frame** on Excalidraw with ordered sub-notes (`1.1`, `1.2`, `1.3`...) arranged cleanly in sequence (never scattered randomly).
    - **Related vs. Unrelated Topics:** If two topics build on each other, the AI links their frames with a labeled flow arrow; if they are independent topics, they sit in separate, neatly spaced numbered frames so zooming out shows a clean, structured map of the entire lecture.
    - **Contextual Q&A Placement:** Any student Q&A box is placed in an open margin next to the active topic frame (labeled e.g. `Q&A · Topic 02`) so it never overlaps notes or gets lost.
  - `4.3` **Mode 1 — Live Tutor:**
    - AI explains the lecture slide by slide in simple English—speaking via **TTS** (Text-to-Speech) while progressively writing handwritten-style notes and drawing diagrams inside the active numbered topic section on Excalidraw.
    - **Pause & Ask Anytime:** User pauses playback and asks a question. The AI locates an open, non-overlapping coordinate zone beside the active topic on the **same Excalidraw board**, draws a labeled **Q&A Box** containing the user's question and simple-English answer, and then resumes the explanation from the paused point.
  - `4.4` **Mode 2 — Guided Check:**
    - Includes everything in **Live Tutor**, plus after each small chunk of the lecture, the AI pauses and gives a mini challenge (*"explain this part"*, *"solve this"*, *"draw the next step"*).
    - User opens the **mic** (live **STT** — Speech-to-Text — transcribes speech into a note on Excalidraw) and/or **writes & draws** directly on the board.
    - AI inspects both the user's spoken/written explanation and a snapshot of their Excalidraw diagram, validates accuracy, gives simple-English corrections if needed, and continues the lesson.
  - `4.5` **Mode 3 — Teach It Back:**
    - User selects a lecture, opens a fresh Excalidraw board, and explains the lecture themselves by **recording voice (STT → board notes), writing notes, and drawing diagrams**.
    - When finished, AI compares the full explanation and board snapshot against the professor's slides, highlights what is right, corrects mistakes, lists missed slides, and updates the **Exam Readiness Score**.
  - `4.6` **YouTube-Style Live Captions (`CC`), Mute & Type Fallback:**
    - **Script-First Zero-Typo Sync:** The AI generates its spoken explanation script first and streams that exact text to both TTS audio and the caption bar—so captions have zero transcription typos and stay synced with every drawing step.
    - **YouTube-Style `CC` Bar:** A toggleable subtitle pill sits cleanly at the bottom of the Excalidraw canvas showing the current 1–2 sentences in real time.
    - **Smart Sound & Mute Behavior:**
      - *Sound ON + `CC` ON:* Works like a YouTube lecture with subtitles (helpful for non-native English students and technical terms).
      - *Sound MUTED:* Silences TTS and **automatically keeps `CC` ON** so students in quiet libraries or late-night dorms can read silently while watching the board draw.
    - **Scrollable Transcript Drawer:** Optional toggle button lets students scroll back and re-read anything the AI said earlier in the session.
    - **Type Instead of Mic:** In Guided Check and Teach It Back, students can type their answer instead of using the microphone—still placing it onto the board and receiving identical AI validation.
  - `4.7` **Auto-Save & `.excalidraw` Export:**
    - Board state auto-saves per PDF session so work is preserved across refreshes.
    - Users can download the complete `.excalidraw` file at any time (preserving numbered topic frames, AI notes, Q&A labels, and user drawings).
- **Done When:** All 3 modes run on real Excalidraw with clean numbered topic frames (`01`, `02`, `03`...), Pause-and-Ask places non-overlapping Q&A labels beside the active topic, voice/text + sketch validation returns slide-grounded corrections, YouTube-style `CC` captions sync with playback, sessions auto-save, and downloaded `.excalidraw` files open cleanly in Excalidraw.

---

### 5. Summary (`FR-5`)

- **User Story:** As a student, I want a clean, professional summary of my lecture with the professor's real slides embedded right inside so I can revise fast or deeply and download it as a PDF.
- **Requirements:**
  - `5.1` **Two Summary Modes:**
    - **Detailed Mode:** Professional slide-by-slide explanation in simple English with **actual professor slide images injected inline** beside the explanation so the student sees both the original slide and the tutor explanation together.
    - **Fast Mode:** Compact pre-exam scan showing only headlines, core takeaways, and key equations.
  - `5.2` **Per-PDF Generation:** Generated strictly per selected PDF (queued sequentially if multiple PDFs are chosen).
  - `5.3` **PDF Download:** Users can download the generated summary as a clean, formatted **PDF**.
- **Done When:** Both Detailed (with real injected slide images) and Fast summaries generate per PDF and download cleanly as readable PDFs.

---

### 6. Cheat Sheet (`FR-6`)

- **User Story:** As a student revising the night before an exam, I want a colorful, tightly organized PDF cheat sheet of my lecture so I can review every formula, rule, and diagram on 1–2 pages.
- **Requirements:**
  - `6.1` **Colorful Organized Layout:** Generates a structured, color-coded visual cheat sheet per uploaded lecture PDF (matching 3almny's warm editorial palette—key definitions, formulas, exam traps, and compact takeaways).
  - `6.2` **Per-PDF Isolation:** Generated individually per lecture PDF.
  - `6.3` **PDF Download:** One-click download as a print-ready **PDF**.
- **Done When:** Clicking Generate produces a colorful, well-formatted, print-ready cheat sheet PDF for the selected lecture.

---

### 7. Slide Chatbot (`FR-7`)

- **User Story:** As a student reading a confusing slide, I want the original PDF open side by side with an AI chatbot that automatically knows which slide I'm looking at.
- **Requirements:**
  - `7.1` **Split-Screen Window:** Opens the user's chosen lecture PDF on one side and the **Slide Chatbot** on the other side.
  - `7.2` **Automatic Slide Tracking:** Automatically tracks the exact `slideNumber` currently in view as the student scrolls or navigates pages, passing that active slide's text + image context to the AI so answers stay accurate and grounded.
  - `7.3` **Highlight-to-Ask & Open Questions:** Students can highlight/select confusing text on the slide or type any question about the current slide (or the lecture) and receive simple-English answers referencing exact slide numbers.
  - `7.4` **Per-PDF Chat History:** Conversations are saved per PDF session so students can revisit earlier questions anytime.
- **Done When:** Scrolling/switching slides updates the tracked `slideNumber` in real time, AI answers accurately reference the active slide, and chat history persists per PDF.

---

### 8. Admin AI Usage Dashboard (`FR-8`)

- **User Story:** As the workspace owner, I want one admin-only control room that shows how much content every feature generated, how many tokens the models consumed, and how much money it cost, so I can keep the AI budget predictable.
- **Requirements:**
  - `8.1` **Admin-Only Access:** `/admin` is restricted to accounts listed in the comma-separated `ADMIN_EMAILS` environment variable; unauthenticated visitors go to sign in and everyone else sees a clear access-denied state. The admin API re-verifies the session against the database.
  - `8.2` **Per-Feature Generation Ledger:** One row per AI task (Slide Vision OCR, Visual Lesson, checkpoints, Excalidraw plan/Q&A/grading, Detailed & Fast Summary, Cheat Sheet, Slide Chatbot) showing completed generations, cache hits, failures, input/output tokens, average latency, and cost.
  - `8.3` **Real Token Telemetry:** Every harness and Vision OCR call persists provider-reported input, output, and cached-input tokens; a locally estimated fallback is marked as estimated.
  - `8.4` **Money:** Spend uses provider-reported cost when available and otherwise falls back to the documented rate card for the recorded model.
  - `8.5` **Range & Trends:** Switch between last 7 / 30 / 90 days or all time, with daily spend and token bars, a model wallet breakdown, and all-time stored library artifact counts.
  - `8.6` **3almny Style:** The dashboard follows the Warm Paper / Soft Neo-Brutalism theme, uses Space Grotesk / Plus Jakarta Sans / JetBrains Mono, and reuses the unified 3almny pixel loading states.
- **Done When:** An admin sees accurate per-feature generations, token consumption, and dollar spend for any selected range, and non-admin users cannot read the data or open the dashboard.

---

## Non-Functional Requirements (`NFR`)

- **Performance & Caching:** Cache parsed slide images in Cloudflare R2 and generated AI blueprints (Visual Lesson JSON, Summaries, Cheat Sheets) in the database so repeat views load instantly without re-calling LLMs.
- **Visual & Theme Consistency:** Follow all color tokens, fonts (`Space Grotesk`, `Plus Jakarta Sans`, `JetBrains Mono`, `Virgil`), Soft Neo-Brutalist controls, and animation rules defined in [theme.md](/home/mohamedhady/coding/AI_eduaction/docs/theme/theme.md).
- **Resilient Demo UX:** Stream AI outputs where possible and show clear loading/error states (never silent freezes) so live hackathon demos stay smooth.