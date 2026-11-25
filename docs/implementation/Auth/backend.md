# Auth Backend & Persistence (`FR-1`)

Server-side implementation of [`docs/auth/api.md`](../../auth/api.md). Reach for this file when modifying database persistence, cookies, JWT verification, route handlers, or Edge middleware.

## Infrastructure & Database

- **Docker PostgreSQL (`docker-compose.yml`):** `postgres:16-alpine` container `almny-db` bound to `127.0.0.1:5432` with persistent volume `almny_pgdata` and `pg_isready` health check.
- **Prisma 7 Setup (`prisma.config.ts`, `prisma/schema.prisma`, `src/lib/db.ts`):**
  - Uses Prisma 7 driver-adapter pattern (`@prisma/adapter-pg` + `pg` `Pool` wrapped in `PrismaPg`), cached on `globalThis` in development to prevent HMR connection leaks.
  - Client generated to `src/generated/prisma`.
- **`User` Model:** `id` (`cuid()`), `username`, `email` (`@unique`, stored lowercase), `passwordHash` (`String?`, `null` for Google-only accounts, never serialized), `googleId` (`String? @unique`), `avatarUrl`, `provider` (`email | google`), `createdAt`, `updatedAt`.

## Core Auth Modules (`src/lib/auth/`)

| Module | Responsibility |
| :--- | :--- |
| `env.ts` | Zod-validates `JWT_SECRET` (32+ chars), optional `APP_URL`, and optional `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` pair. |
| `jwt.ts` | Signs & verifies `HS256` JWTs via `jose` (`sub`, `email`, `username`, `7d` expiry) and sets/clears `almny_session` (`604800s`) and `almny_oauth_state` (`600s`) cookies (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production). |
| `password.ts` | `bcryptjs` hashing/verification at cost factor `12`, plus a precomputed cost-12 dummy hash so missing-user and Google-only logins avoid timing leaks. |
| `validation.ts` | Shared Zod schemas (`registerSchema`, `loginSchema`) matching `docs/auth/api.md` Section 3 (email trimmed & lowercased; passwords never trimmed). |
| `responses.ts` | Serializes `User` -> `AuthUser` (stripping `passwordHash`), builds uniform error envelopes, and attaches `Cache-Control: no-store` to every response. |
| `require-auth.ts` | Reusable `requireAuth(request?)` helper for future protected `/api/v1/*` routes; verifies `almny_session` and returns `{ user }` or a `401 UNAUTHORIZED` `NextResponse`. |

## Route Handlers (`src/app/api/v1/auth/`)

| Route | Behavior |
| :--- | :--- |
| `POST /api/v1/auth/register` | Validates input (`400`), checks lowercase email & catches Prisma `P2002` race (`409 EMAIL_EXISTS`), hashes password, creates `User`, sets `almny_session`, returns `201`. |
| `POST /api/v1/auth/login` | Validates input (`400`), checks user + password (dummy bcrypt compare on miss), returns uniform `401 INVALID_CREDENTIALS` on failure or `200` + `almny_session` on success. |
| `POST /api/v1/auth/logout` | Idempotently expires `almny_session` (`Max-Age=0`) and returns `200 { ok: true }`. |
| `GET /api/v1/auth/me` | Verifies `almny_session` and loads fresh DB row; clears invalid/stale cookie (`Max-Age=0`) and returns `401 UNAUTHORIZED` if missing, tampered, or deleted. |
| `GET /api/v1/auth/google` | If unconfigured: `503 OAUTH_NOT_CONFIGURED` for JSON `Accept`, or `302 /login?error=oauth_not_configured` for browsers. When configured: sets 32-byte hex `almny_oauth_state` and redirects to Google. |
| `GET /api/v1/auth/google/callback` | Always clears `almny_oauth_state` (`Max-Age=0`); performs timing-safe state check, exchanges auth code, validates `email_verified: true`, upserts `User` by `googleId` or `email`, sets `almny_session`, redirects `302 /library`. |

## Edge Middleware (`src/middleware.ts`)

- **Matcher:** `["/login", "/signup"]`.
- Verifies `almny_session` via Edge-safe `jose` and redirects already-authenticated users `307 -> /library`.
- **Intentional Pass-Through:** `/library` is not blocked in Edge middleware because `almny_demo_mode` lives strictly in browser `localStorage`. Unauthenticated `/library` visitors are redirected to `/login` by the client Auth Guard in `src/app/library/page.tsx`.
