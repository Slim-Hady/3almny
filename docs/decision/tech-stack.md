# Finalized Tech Stack — 3almny

Simple, modern, TypeScript end-to-end stack chosen for **fast hackathon shipping**, **zero extra monthly cost**, and **clean production scaling**.

```mermaid
flowchart TB
    UI["Next.js 15 (App Router + TypeScript + Tailwind)\nFramer Motion (2.5D SVG) + @excalidraw/excalidraw + pdf.js"]
    API["Next.js Route Handlers (Backend API)\n+ Zod Validation + AI Harness"]
    DB["PostgreSQL (Supabase / Neon Free Tier)\nUsers, PDFs, Cached JSON, Boards, Chats"]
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
| **Frontend + Backend** | **Next.js (App Router) + TypeScript** | One codebase, shared Zod schemas between backend & UI, instant deploy on Vercel. |
| **Styling & Motion** | **Tailwind CSS + Framer Motion** | Cleanly implements `docs/theme/theme.md` (Warm Paper + Soft Neo-Brutalism) and smooth 2.5D SVG spring animations. |
| **Whiteboard** | **`@excalidraw/excalidraw`** | Real embedded Excalidraw component with full programmatic JSON element API + `.excalidraw` export. |
| **PDF Viewer & Parsing** | **`pdfjs-dist` (`pdf.js`) + `pdf-parse` / `mupdf`** | Renders real professor slides in split-screen, extracts text per page, and exports slide PNGs for R2 & Detailed Summary. |
| **PDF Export (Summary & Cheat Sheet)** | **HTML Print Template + Playwright/Chromium (or `@react-pdf/renderer`)** | Renders exact 3almny Warm Paper colors, embedded slide images, and KaTeX math into clean, print-ready PDFs. |
| **Math Rendering** | **KaTeX** | Fast, crisp rendering for equations in Visual Lesson, Summary, Cheat Sheet, and Slide Chatbot. |
| **File Storage** | **Cloudflare R2** | Free generous tier, zero egress fees for serving slide PNGs and PDFs back to students. |
| **Database & Auth** | **PostgreSQL (Supabase Free) + Auth.js / Supabase Auth** | Email/Password + Google OAuth out of the box, plus lightweight frontend Demo Mode. |
| **AI Providers** | **OpenCode Go + Gemini Free API** | Uses your existing OpenCode Go subscription (`deepseek-v4.1-flash`, `gemini-4-argon`) + free Google AI Studio backup (`gemini-3.5-flash-lite`). |
| **Voice (TTS / STT)** | **Browser Web Speech API** | 100% free, instant, unlimited—with Mute + YouTube `CC` captions + Type fallback. |
