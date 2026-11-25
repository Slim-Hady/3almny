# Authentication (`FR-1`) — Implementation Overview

Entry point for the shipped **FR-1 Authentication & Access** slice of **3almny**. All endpoint schemas, status codes, and DTOs conform to the authoritative contract in [`docs/auth/api.md`](../../auth/api.md).

## What FR-1 Delivers

- **Email & Password Accounts (`FR-1.1`, `FR-1.2`, `FR-1.4`):** Registration, login, logout, and session hydration backed by PostgreSQL 16 + Prisma 7 (`bcryptjs` cost 12, `HS256` JWT in `HttpOnly` `almny_session` cookie).
- **Google OAuth 2.0 (`FR-1.3`):** CSRF-protected `/api/v1/auth/google` and `/api/v1/auth/google/callback` flow with graceful unconfigured fallback (`503` JSON / `302` banner redirect).
- **Browser-Only Demo Mode (`FR-1.5`):** Zero-friction Guest access via `localStorage.almny_demo_mode` showing 3 read-only sample lectures (`CS201`, `CS304`, `MATH210`) with zero database writes or session cookies.
- **Tactile Study Studio UI:** Warm Paper (`#FAF6EE`) isometric grid, Soft Neo-Brutalist controls, and the interactive 8-bit **3almny** study buddy across `/`, `/login`, `/signup`, and `/library`.

## End-to-End Architecture

```mermaid
flowchart LR
  Browser["Browser UI<br/>Next.js App Router"]
  Demo["Browser localStorage<br/>almny_demo_mode"]
  Middleware["Edge Middleware<br/>src/middleware.ts"]
  Api["Auth Route Handlers<br/>/api/v1/auth/*"]
  Google["Google OAuth 2.0<br/>Accounts + Userinfo"]
  Db[("PostgreSQL 16<br/>almny-db / User table")]

  Browser -->|"GET /login, /signup"| Middleware
  Middleware -->|"Valid almny_session -> 307 /library"| Browser
  Browser -->|"POST register, login, logout / GET me"| Api
  Api -->|"Prisma 7 + PrismaPg"| Db
  Api -->|"Set-Cookie almny_session (HttpOnly HS256)"| Browser
  Browser -->|"GET /api/v1/auth/google"| Api
  Api -->|"OAuth code + state exchange"| Google
  Browser -->|"Try Demo Mode (no cookie, no DB)"| Demo
```

## Detail Docs (Read Only What Your Task Needs)

- **Backend & Persistence:** [`backend.md`](./backend.md) — Docker Postgres, Prisma 7 adapter, `User` model, JWT/bcrypt/Zod helpers, 6 route handlers, and Edge middleware.
- **Frontend & Theme:** [`frontend.md`](./frontend.md) — Tactile Study Studio CSS tokens, `AuthProvider` precedence, Demo Mode isolation, `AlmyMascot`, and App Router pages.
- **QA & Verification:** [`verification.md`](./verification.md) — Parallel Backend API (14/14) + Live Playwright E2E (10/10) results, fixes applied, and re-run commands.
- **API Contract (Source of Truth):** [`docs/auth/api.md`](../../auth/api.md) — Exact request/response shapes, error codes, cookies, and route-protection matrix.

## Quick Local Run

```bash
# 1. Start PostgreSQL 16 container (almny-db)
docker compose up -d

# 2. Push schema & generate Prisma 7 client
npx prisma db push && npx prisma generate

# 3. Start Next.js dev server on http://localhost:3000
npm run dev

# 4. Typecheck & production build
npm run typecheck && npm run build
```
