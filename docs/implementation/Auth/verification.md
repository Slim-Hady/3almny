# Auth Verification Report (`FR-1`)

End-to-end QA verifying **FR-1** by running the Backend API Contract Suite and the Live Website Playwright E2E Suite **concurrently** against a live Next.js server (`http://localhost:3000`) and healthy PostgreSQL 16 (`almny-db`).

## Parallel Suite Summary

| Suite | Script | Checks | Exit Code | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Backend API Contract** | `scripts/test-auth-backend.ts` | **14 / 14 passed** | `0` | Verified against live HTTP routes + Postgres cleanup |
| **Live Website Playwright E2E** | `scripts/test-auth-e2e.ts` | **10 / 10 passed** | `0` | Headless Chromium, **0 page errors, 0 console errors** |
| **Static Type & Build Gate** | `npm run typecheck && npm run build` | **Passed** | `0` | Clean TypeScript + Next.js 15 production build |

## Verified Coverage

### Backend API (`scripts/test-auth-backend.ts`)

1. `GET /api/v1/auth/me` unauthenticated -> `401 UNAUTHORIZED` + `Cache-Control: no-store`.
2. `POST /api/v1/auth/register` invalid fields -> `400 VALIDATION_ERROR` with exact `fieldErrors` keys (`username`, `email`, `password`).
3. `POST /api/v1/auth/register` malformed JSON -> `400 VALIDATION_ERROR`.
4. `POST /api/v1/auth/register` valid user -> `201 Created`, `almny_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=604800`), lowercase email, no `passwordHash`.
5. `POST /api/v1/auth/register` duplicate uppercase email -> `409 EMAIL_EXISTS`.
6. `GET /api/v1/auth/me` valid cookie -> `200 OK` returning fresh DB user.
7. `GET /api/v1/auth/me` tampered cookie -> `401 UNAUTHORIZED` + cookie cleared (`Max-Age=0`).
8. `POST /api/v1/auth/logout` -> `200 { ok: true }` + cookie cleared (`Max-Age=0`), idempotent without cookie.
9. `POST /api/v1/auth/login` wrong password vs missing email -> identical `401 INVALID_CREDENTIALS` code & message (zero enumeration).
10. `POST /api/v1/auth/login` valid credentials -> `200 OK` + fresh `almny_session`.
11. Middleware & pass-through: `GET /login` & `GET /signup` with cookie -> `307 /library`; `GET /library` without cookie -> `200`.
12. `GET /api/v1/auth/google` unconfigured -> `503 OAUTH_NOT_CONFIGURED` (JSON) and `302 /login?error=oauth_not_configured` (HTML).
13. `GET /api/v1/auth/google/callback` invalid state -> `302` redirect + `almny_oauth_state` cleared (`Max-Age=0`).
14. PostgreSQL cleanup via `src/lib/db.ts` confirms zero leftover test rows.

### Live Website E2E (`scripts/test-auth-e2e.ts`)

1. Landing page (`/`) Warm Paper (`#FAF6EE`) UI, unauthenticated CTAs, and **3almny** boop speech bubble + 1-click hide/show.
2. Direct unauthenticated visit to `/library` redirects to `/login`.
3. Demo Mode (`FR-1.5`) sets `localStorage.almny_demo_mode = "true"`, renders Demo Mode banner + `CS201`/`CS304`/`MATH210`, with zero `almny_session` cookie.
4. Clicking **Exit Demo** clears `almny_demo_mode` and lands cleanly on `/` (no redirect hijack to `/login`).
5. Clicking **Continue with Google** (unconfigured) lands on `/login?error=oauth_not_configured` with the friendly banner.
6. Sign Up (`FR-1.1`) enforces client validation, creates account, lands on `/library`, and persists across full `page.reload()`.
7. Authenticated visits to `/login` and `/signup` redirect immediately to `/library`; `/` displays **Open Library**.
8. Logout guards `/library`, wrong password displays `"Invalid email or password."`, valid login restores `/library`.
9. Demo-to-Real upgrade clears `almny_demo_mode` and activates the real account.
10. Zero uncaught `pageerror` / unexpected `console.error` events and full PostgreSQL test-user cleanup.

## Issues Caught & Fixed During QA

- **Missing Favicon 404 (`console.error`):** Added `src/app/icon.svg` (8-bit 3almny portrait on `#F4D37B` Butter Yellow Neo-Brutalist square), eliminating `/favicon.ico` 404 console errors across all routes.
- **Isometric Cube SVG Transform Override (`src/app/page.tsx`):** CSS `animation: cube-drop ... forwards` (`transform: translateY(0)`) overrode the SVG `transform="translate(x, y)"` attribute on both memory cubes (`42` and `102`), stacking them at `(0, 0)`. Wrapped `.animate-cube-drop` in a nested `<g>` inside the positioned parent `<g>` so both cubes sit cleanly on `addr 102` and `addr 105`.

## How to Re-Run Both Suites in Parallel

```bash
# Terminal 1: Ensure Postgres is healthy & start live Next.js server
docker compose up -d && npm run dev

# Terminal 2: Run Backend API + Live Playwright E2E concurrently
npx tsx scripts/test-auth-backend.ts &
npx tsx scripts/test-auth-e2e.ts &
wait
```
