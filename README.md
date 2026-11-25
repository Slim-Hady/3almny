# 3almny

**3almny** is an AI visual tutor that turns any university lecture PDF into animated **Isometric 2.5D visual lessons**, a live **Excalidraw whiteboard teacher**, **slide-linked summaries**, **colorful exam cheat sheets**, and a **Slide Chatbot**—all in simple English.

Built for **AI Educathon 2026**.

---

## The Idea

University students don't lack AI tools—they suffer from the **Illusion of Competence**.

- Reading long AI text replies or watching generated videos feels productive, yet students blank out in exams when asked to explain or draw a concept.
- Visual learning sites like **System Design** and **Algo Lab** are amazing, but they only cover fixed topics—they don't work on *your professor's 80-slide lecture* due next week.

**3almny solves both:** Upload any lecture PDF (up to 20 MB) and learn it step by step through animated 2.5D visuals, pen-and-paper Excalidraw tutoring, and active teach-back checks—with each PDF kept in its own clean workspace, accompanied everywhere by **3almny**, your 8-bit study buddy.

```mermaid
flowchart LR
    A["Upload Lecture PDF (Each PDF Alone)"] --> B["1. Isometric 2.5D Visual Lesson"]
    A --> C["2. Excalidraw Whiteboard Tutor"]
    C --> C1["2.1 Live Tutor"]
    C --> C2["2.2 Guided Check"]
    C --> C3["2.3 Teach It Back"]
    A --> D["3. Summary (Detailed / Fast PDF)"]
    A --> E["4. Colorful Cheat Sheet (PDF)"]
    A --> F["5. Slide Chatbot (Split-Screen)"]
```

---

## Core Features

### 1. Isometric 2.5D Visual Lesson
- Turns your lecture into **animated, step-by-step** 2.5D lessons (`STEP 1 / N`, `PROBLEM`, `KEY IDEA`, `COST`) with `Play`, `Pause`, `Replay`, a bottom timeline, and a **collapsible left Topic Folder sidebar** (splitting multi-topic lectures cleanly into folders & sub-topics, or keeping 1-slide decks simple)—inspired by **System Design** and **Algo Lab**.
- **Visualize First, Flashcards Second, Zero Fluff:** Automatically skips course overview & grading slides, visualizes every diagrammable concept in 2.5D, and turns plain text-only concepts into **interactive Flip Flashcards** instead of boring text.
- **Draw-to-Unlock:** Every 1–2 steps, the student completes a quick visual check before unlocking the next step.

### 2. Excalidraw Whiteboard Tutor
Feels like a private teacher explaining with pen and paper in **simple English** on a real embedded **Excalidraw** board—organized into **numbered topic sections (`01`, `02`, `03`...)** with YouTube-style live captions (`CC`), auto-save, quiet-library controls (mute voice / type instead of mic), and one-click `.excalidraw` download:

- **2.1 Live Tutor:** The AI speaks and writes slide by slide with handwritten-style notes and diagrams. Pause anytime to ask a question—the AI moves to an open spot on the **same board**, writes your question and simple answer inside a labeled box, then continues.
- **2.2 Guided Check:** Everything in Live Tutor, plus after each small part the AI pauses and asks you to solve or explain what you understood. Open your mic (voice turns into a note on the board) or write/draw—the AI validates both and fixes mistakes before continuing.
- **2.3 Teach It Back:** Open a clean Excalidraw board and explain the **whole lecture** yourself by speaking, writing notes, and drawing diagrams. The AI checks your explanation against the professor's slides, corrects mistakes, highlights missed slides, and updates your **Exam Readiness Score**.

### 3. Summary
- Generates a professional lecture summary in **2 modes**, downloadable as a **PDF**:
  - **Detailed Mode:** Slide-by-slide explanation in simple English with the **professor's real lecture slides injected inline** (and course logistics condensed into just 2–3 quick lines).
  - **Fast Mode:** Headlines, core takeaways, and key equations only for rapid review.

### 4. Cheat Sheet
- Generates a **colorful, organized, print-ready PDF cheat sheet** per lecture—packing key definitions, equations, and exam traps onto clean revision pages.

### 5. Slide Chatbot
- Splits the screen so your **original lecture PDF** stays open right beside the chatbot.
- **Tracks your exact slide number automatically** as you scroll—highlight any confusing line or ask a question to get an accurate, simple-English answer grounded in the slide you are standing on.

---

## Implementation Docs

- **FR-1 Authentication & Access:** [`docs/implementation/Auth/implementation.md`](./docs/implementation/Auth/implementation.md)
- **FR-2 PDF Upload, Cloudflare R2 & Lecture Library:** [`docs/implementation/Upload/implementation.md`](./docs/implementation/Upload/implementation.md)

---

## High-Level Requirements & Done Criteria

*(Full numbered specifications & technical details live in [docs/requirements/req.md](./docs/requirements/req.md) and visual design rules in [docs/theme/theme.md](./docs/theme/theme.md).)*

1. **Accounts, PDF Upload & Lecture Library**
   - Supports Email/Password + Google login (plus quick frontend Demo access), PDF upload up to 20 MB to Cloudflare R2 with split upload/extraction statuses, delete, and isolated per-PDF sessions (multi-PDF actions run `1 → 2 → 3` separately).
   - *Done when:* Users can sign in, upload a PDF with live status feedback, and resume or delete any lecture independently.
2. **Isometric 2.5D Visual Lesson**
   - Generates cached, animated step-by-step 2.5D lessons organized into collapsible Topic Folders on the left, skips syllabus/grading slides, turns plain verbal concepts into interactive Flip Flashcards, and includes playback controls, Draw-to-Unlock checks, and the **3almny** 8-bit mascot.
   - *Done when:* Students can navigate folders, flip flashcards, and play/replay smooth 2.5D animations from any uploaded PDF.
3. **Excalidraw Whiteboard Tutor (2.1 / 2.2 / 2.3)**
   - Runs **Live Tutor** (pause + labeled Q&A on same board), **Guided Check** (voice/text + sketch checks mid-lesson), and **Teach It Back** (full student explanation graded against slides) with auto-save, mute/type fallback, and `.excalidraw` download.
   - *Done when:* All 3 modes work smoothly on real Excalidraw, voice/drawings are validated accurately, and downloaded boards open intact.
4. **Summary & Cheat Sheet (PDF Exports)**
   - Builds **Detailed** (with injected slides) and **Fast** summaries plus a **colorful organized Cheat Sheet**, each generated per PDF and downloadable as **PDF**.
   - *Done when:* Summaries inject real slide images and both Summary and Cheat Sheet download cleanly as formatted PDFs.
5. **Slide Chatbot**
   - Displays the PDF in split screen, tracks the active slide number automatically, supports highlight-to-ask, and persists chat history per PDF.
   - *Done when:* Moving to any slide updates the chatbot's slide context automatically and produces accurate slide-grounded answers.

---

## Resources

### Visual Inspiration & Tools
- **System Design** by `@DilumSanjaya` — [https://designed-to-scale.vercel.app/](https://designed-to-scale.vercel.app/)
- **Algo Lab** by `@DilumSanjaya` — [https://byte-sized-algorithms.vercel.app/#/memory/2](https://byte-sized-algorithms.vercel.app/#/memory/2)
- **Excalidraw** — [https://excalidraw.com/](https://excalidraw.com/)
- **Cloudflare R2** — [https://developers.cloudflare.com/r2/](https://developers.cloudflare.com/r2/)

### Verified Learning Science Research
- **Concept Map Construction** — Schroeder et al. (2018), *Educational Psychology Review*, 30, 431–455. [DOI](https://doi.org/10.1007/s10648-017-9403-9)
  - Building diagrams ($g = 0.72$) strongly beats passively studying pre-made diagrams ($g = 0.43$).
- **The Drawing Effect** — Wammes, Meade & Fernandes (2016), *Quarterly Journal of Experimental Psychology*, 69(9), 1752–1776. [DOI](https://doi.org/10.1080/17470218.2015.1094494)
  - Drawing concepts boosts memory recall far more than reading or writing—even with quick, simple sketches.
- **ICAP Framework** — Chi & Wylie (2014), *Educational Psychologist*, 49(4), 219–243. [DOI](https://doi.org/10.1080/00461520.2014.965823)
  - Moving learners from Passive to Constructive & Interactive engagement drives deeper understanding.
