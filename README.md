<div align="center">

![3almny — Tactile Study Studio](./public/images/3almny-cover.gif)

# 3almny — Tactile Study Studio

**Turn any dense university lecture PDF into animated Isometric 2.5D lessons, a 3-mode Excalidraw whiteboard teacher, slide-linked summaries, colorful 1-page exam cheat sheets, and a split-screen Slide Chatbot — all in simple English.**

[![Next.js 15](https://img.shields.io/badge/Next.js-15-18181B?style=flat-square&logo=nextdotjs&logoColor=FAF6EE)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-18181B?style=flat-square&logo=react&logoColor=F4D37B)](https://react.dev/)
[![Prisma 7](https://img.shields.io/badge/Prisma-7-18181B?style=flat-square&logo=prisma&logoColor=B8E0A8)](https://www.prisma.io/)
[![Excalidraw](https://img.shields.io/badge/Excalidraw-Whiteboard-18181B?style=flat-square&color=DDD6FE)](https://excalidraw.com/)
[![AI Educathon 2026](https://img.shields.io/badge/Built_for-AI_Educathon_2026-E86F51?style=flat-square)](https://github.com/Slim-Hady/3almny)

</div>

---

## What is 3almny?

University students don't lack AI chatbots — they suffer from the **Illusion of Competence**:

- Reading long AI walls of text or passively watching videos *feels* productive, yet students blank out in exams when asked to explain or sketch a concept from scratch.
- Visual learning sites like **System Design** and **Algo Lab** are incredible, but they only cover fixed topics — they don't work on *your professor's 80-slide lecture PDF* due next week.

**3almny solves both.** Drop in any lecture PDF (up to 20 MB) once: 3almny strips out syllabus/office-hours filler, isolates each lecture in its own calm workspace, and unlocks **five active study tools** — guided everywhere by **3almny Pixel**, your interactive 8-bit study buddy.

```mermaid
flowchart LR
    A["Upload 1 Lecture PDF (Isolated Workspace)"] --> B["1. Isometric 2.5D Visual Lesson"]
    A --> C["2. Excalidraw Whiteboard Tutor"]
    C --> C1["2.1 Live Tutor"]
    C --> C2["2.2 Guided Check"]
    C --> C3["2.3 Teach It Back"]
    A --> D["3. Smart Summaries (Detailed / Fast PDF)"]
    A --> E["4. Colorful Cheat Sheet (Web + 1-Page PDF)"]
    A --> F["5. Slide Chatbot (Split-Screen)"]
```

---

## Core Features

### 1. Isometric 2.5D Visual Lesson
- Turns complex algorithms, protocols, and memory models into **animated step-by-step 2.5D lessons** (`STEP 1 / N`, `PROBLEM`, `KEY IDEA`, `COST`) with `Play`, `Pause`, `Replay`, timeline scrubbing, synced code/notes, and a **collapsible left Topic Folder sidebar**.
- **Visualize First, Flashcards Second, Zero Fluff:** Automatically skips syllabus & grading slides, animates every visual concept in 2.5D, and turns text-only concepts into **interactive Flip Flashcards**.
- **Draw-to-Unlock:** Quick active visual checks keep you engaged instead of passively clicking next.

### 2. Excalidraw Whiteboard Tutor (3 Distinct Modes)
Feels like sitting next to a real private tutor on an embedded **Excalidraw** whiteboard — organized into **clean numbered topic sections (`01`, `02`, `03`…)** with smooth camera tracking, **3almny Pixel** live companion overlays, YouTube-style live captions (`CC`), natural voice narration (with quiet-library mute & type-instead-of-mic fallbacks), auto-save, and one-click `.excalidraw` download:

- **2.1 Live Tutor:** 3almny sketches and speaks through your lecture step by step. Hit **Pause & Ask** anytime — 3almny steps aside on the same board, draws a labeled Q&A note answering your question, then resumes.
- **2.2 Guided Check:** Everything in Live Tutor, plus 3almny pauses mid-lesson with creative **pop-up Brain Checks** (answer by voice, text, or sketching on the board) to verify you actually got it before moving on.
- **2.3 Teach It Back:** Roles flip! Open a clean board and explain the lecture yourself by speaking, typing, or drawing. 3almny grades your explanation against your professor's slides, flags missed points, and updates your **Exam Readiness Score**.

### 3. Smart Summaries (+ PDF Export)
- **Detailed Mode:** Slide-by-slide explanations in plain English with your **professor's real lecture slides injected inline** (and logistics condensed to 2–3 lines).
- **Fast Mode (3-Min Scan):** Numbered headlines, core takeaways, and key equations for night-before review.
- Both modes export as crisp, formatted **A4 PDFs** in one click.

### 4. Colorful Cheat Sheet (Web Board + 1-Page PDF)
- Extracts every high-yield **Formula, Definition, Step-by-Step Rule, Comparison, and Exam Trap** into a filterable color-coded study board + **Night-Before Checklist** — ready to print as a single colorful **A4 PDF**.

### 5. Slide Chatbot (Split-Screen)
- Keeps your **original lecture PDF open on the left** right beside **3almny on the right**.
- Automatically tracks whichever slide you are viewing — highlight any confusing line to ask about it directly, and tap clickable **`[Slide X]` citation pills** in replies to jump straight to proof.

---

## How to Run Locally

### 1. Prerequisites
- **Node.js 22+** and **npm**
- **Docker** (for local PostgreSQL 16 via [`docker-compose.yml`](./docker-compose.yml))
- **`poppler-utils`** (`pdftoppm`, used to render PDF slides to PNGs):
  ```bash
  # Ubuntu / Debian
  sudo apt-get update && sudo apt-get install -y poppler-utils

  # macOS (Homebrew)
  brew install poppler
  ```
- **Chromium** (used by `playwright-core` for Summary & Cheat Sheet PDF export):
  ```bash
  npx playwright-core install chromium
  ```

### 2. Clone & Install Dependencies
```bash
git clone https://github.com/Slim-Hady/3almny.git
cd 3almny
npm install
```

### 3. Configure Environment Variables
Copy [`.env.example`](./.env.example) to `.env` and fill in your keys:

```bash
cp .env.example .env
```

| Variable | Required? | Purpose |
|---|---|---|
| `DATABASE_URL` | **Yes** | PostgreSQL connection string (matches `docker-compose.yml` locally) |
| `JWT_SECRET` | **Yes** | Random 32+ char secret (`node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`) |
| `CLOUD_FLARE_R2_ID`, `S3_API`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | **Yes** | Cloudflare R2 bucket for storing uploaded PDFs & slide PNGs |
| `AI_PROVIDER` | Optional | Select `opencode` (default) or `gemini` for all text and Vision AI calls |
| `OPENCODE_API_KEY` | Required when selected | OpenCode Go access using `gpt-6-luna` |
| `GEMINI_API_KEY` | Required when selected | Google Gemini API access |
| `GEMINI_MODEL` | Optional | Gemini model ID (default `gemini-3.5-flash`) |
| `APP_URL` | Optional | Public origin (default `http://localhost:3005`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Leave empty to use Email/Password sign-in only |
| `ADMIN_EMAILS` | Optional | Comma-separated account emails allowed into the `/admin` AI Control Room (leave empty to disable) |

### 4. Start PostgreSQL & Push the Database Schema
```bash
docker compose up -d
npx prisma generate
npx prisma db push
```

### 5. Run the Development Server
```bash
npm run dev
```

Open **[http://localhost:3005](http://localhost:3005)** — sign up, upload a lecture PDF, and study with **3almny Pixel**!

> **Admin AI Control Room:** add your account email to `ADMIN_EMAILS` (comma-separated), sign in, and open **[/admin](http://localhost:3005/admin)** to see per-feature generations, token consumption, model spend, cache savings, and all-time library outputs in the same 3almny visual style.

> **Production / Free Deployment:** Ready-to-use [`Dockerfile`](./Dockerfile), [`compose.prod.yaml`](./compose.prod.yaml), and [`Caddyfile`](./Caddyfile) are included. See [`docs/implementation/deploy-student-pack.md`](./docs/implementation/deploy-student-pack.md) for the step-by-step free deployment walkthrough.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework & UI** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Motion (`framer-motion`), KaTeX |
| **Whiteboard** | `@excalidraw/excalidraw`, Web Speech API (`STT`) + Microsoft Edge Neural TTS (`msedge-tts`) |
| **Database** | PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`) |
| **Storage & PDF Engine** | Cloudflare R2 (S3 presigned URLs), `pdfjs-dist`, `poppler-utils` (`pdftoppm`), `playwright-core` (A4 PDF export) |
| **Auth** | HS256 JWT HttpOnly cookies (`jose`), `bcryptjs`, optional Google OAuth 2.0 |

---

## Implementation & Design Docs

- **Requirements Specification:** [`docs/requirements/req.md`](./docs/requirements/req.md)
- **Visual Theme & 3almny Pixel Rules:** [`docs/theme/theme.md`](./docs/theme/theme.md)
- **FR-1 Authentication & Access:** [`docs/implementation/Auth/implementation.md`](./docs/implementation/Auth/implementation.md)
- **FR-2 PDF Upload, Cloudflare R2 & Library:** [`docs/implementation/Upload/implementation.md`](./docs/implementation/Upload/implementation.md)
- **FR-3 Isometric 2.5D Visual Lesson:** [`docs/implementation/VisualLesson/implementation.md`](./docs/implementation/VisualLesson/implementation.md)
- **FR-4 Excalidraw Whiteboard Tutor (3 Modes):** [`docs/implementation/ExcalidrawTutor/implementation.md`](./docs/implementation/ExcalidrawTutor/implementation.md)
- **FR-5 Summaries, Cheat Sheet & Slide Chatbot:** [`docs/implementation/LearnTools/implementation.md`](./docs/implementation/LearnTools/implementation.md)
- **Free Production Deployment Guide:** [`docs/implementation/deploy-student-pack.md`](./docs/implementation/deploy-student-pack.md)

---

## Resources & Learning Science

### Visual Inspiration & Tools
- **System Design** by `@DilumSanjaya` — [designed-to-scale.vercel.app](https://designed-to-scale.vercel.app/)
- **Algo Lab** by `@DilumSanjaya` — [byte-sized-algorithms.vercel.app](https://byte-sized-algorithms.vercel.app/#/memory/2)
- **Excalidraw** — [excalidraw.com](https://excalidraw.com/)
- **Cloudflare R2** — [developers.cloudflare.com/r2](https://developers.cloudflare.com/r2/)

### Verified Learning Science Research
- **Concept Map Construction** — Schroeder et al. (2018), *Educational Psychology Review*, 30, 431–455. [DOI](https://doi.org/10.1007/s10648-017-9403-9)
  - Building diagrams ($g = 0.72$) strongly outperforms passively studying pre-made diagrams ($g = 0.43$).
- **The Drawing Effect** — Wammes, Meade & Fernandes (2016), *Quarterly Journal of Experimental Psychology*, 69(9), 1752–1776. [DOI](https://doi.org/10.1080/17470218.2015.1094494)
  - Drawing concepts boosts memory recall far more than reading or writing — even with quick, simple sketches.
- **ICAP Framework** — Chi & Wylie (2014), *Educational Psychologist*, 49(4), 219–243. [DOI](https://doi.org/10.1080/00461520.2014.965823)
  - Moving learners from Passive to Constructive & Interactive engagement drives deeper understanding.
