# Finalized Tech Stack — 3almny

Simple, modern, TypeScript end-to-end stack—**fully Dockerized** so anyone can clone the repo and run the whole app + database locally with one command (`docker compose up`), with **zero cloud database pausing**.

```mermaid
flowchart TB
    subgraph Docker["Docker Compose (One-Command Local & Production Run)"]
        UI["Next.js 15 (App Router + TypeScript + Tailwind)\nFramer Motion (2.5D SVG) + @excalidraw/excalidraw + pdf.js"]
        API["Next.js Route Handlers (Backend API)\nCustom JWT Auth + Zod Validation + AI Harness"]
        DB["Standard PostgreSQL 16 Container (Persistent Volume)\nUsers, PDFs, Cached JSON, Boards, Chats"]
    end
    R2["Cloudflare R2\nOriginal PDFs (<=20MB) + Slide PNG Images"]
    AI["AI Harness\nOpenCode Go + Gemini Free API + Browser Web Speech"]

    UI <--> API
    API <--> DB
    API <--> R2
    API <--> AI
```

---

## Core Choices & Why

| Layer | Technology | Why This Choice |
| :--- | :--- | :--- |
| **Containerization** | **Docker + Docker Compose** | Clone repo → add `.env` → `docker compose up`. Runs Next.js + PostgreSQL together cleanly on any laptop or server. |
| **Frontend + Backend** | **Next.js (App Router) + TypeScript** | One codebase, shared Zod schemas between backend & UI, fast dev and clean Docker image. |
| **Styling & Motion** | **Tailwind CSS + Framer Motion** | Cleanly implements `docs/theme/theme.md` (Warm Paper + Soft Neo-Brutalism) and smooth 2.5D SVG spring animations. |
| **Whiteboard** | **`@excalidraw/excalidraw`** | Real embedded Excalidraw component with full programmatic JSON element API + `.excalidraw` export. |
| **PDF Viewer & Parsing** | **`pdfjs-dist` (`pdf.js`) + `pdf-parse` / `mupdf`** | Renders real professor slides in split-screen, extracts text per page, and exports slide PNGs for R2 & Detailed Summary. |
| **PDF Export (Summary & Cheat Sheet)** | **HTML Print Template + Playwright/Chromium (or `@react-pdf/renderer`)** | Renders exact 3almny Warm Paper colors, embedded slide images, and KaTeX math into clean, print-ready PDFs. |
| **Math Rendering** | **KaTeX** | Fast, crisp rendering for equations in Visual Lesson, Summary, Cheat Sheet, and Slide Chatbot. |
| **File Storage** | **Cloudflare R2** | Generous free tier, zero egress fees for serving slide PNGs and PDFs back to students. |
| **Database** | **Standard PostgreSQL 16 (Docker) + Prisma ORM** | Never pauses from inactivity (unlike free Supabase), zero vendor lock-in, works 100% locally via Docker volume. |
| **Authentication** | **Custom JWT (`jose` + `bcryptjs` + HTTP-only Cookie) + Google OAuth** | Lightweight, self-contained, zero third-party auth lock-in, works identically inside Docker + frontend Demo Mode. |
| **AI Providers** | **OpenCode Go + Gemini Free API** | Uses your OpenCode Go subscription (`deepseek-v4.1-flash`, `gemini-4-argon`) + free Google AI Studio (`gemini-3.5-flash-lite`). |
| **Voice (TTS / STT)** | **Browser Web Speech API** | 100% free, instant, unlimited—with Mute + YouTube `CC` captions + Type fallback. |
