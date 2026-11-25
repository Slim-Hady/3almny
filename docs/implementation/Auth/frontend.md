# Auth Frontend & Design System (`FR-1`)

Client-side auth flows, Demo Mode isolation, and "Tactile Study Studio" styling implementing [`docs/theme/theme.md`](../../theme/theme.md) and [`docs/auth/api.md`](../../auth/api.md) Sections 5–6.

## Theme Tokens & Assets (`src/app/globals.css`, `src/app/layout.tsx`, `src/app/icon.svg`)

- **Fonts (`next/font/google`):** `Space Grotesk` (headings), `Plus Jakarta Sans` (body), `JetBrains Mono` (badges, code, mascot bubbles).
- **Palette:** Warm Paper `#FAF6EE` + faint 30° isometric diamond grid (`.bg-iso-grid`), Cream White `#FFFDF8`, Deep Charcoal `#18181B`, Terracotta Coral `#E86F51`, Sage Mint `#B8E0A8`, Butter Yellow `#F4D37B`, Dusty Rose `#F09AA0`, Soft Lavender `#DDD6FE`, Warm Ochre `#E09A52`, Chalkboard Slate `#232326`.
- **Tactile Utilities:** `.btn-tactile` (2px ink border, `3px 3px 0px #18181B` shadow, physical `2px` press shift), `.card-brutal`, `.panel-calm`, `.input-tactile`.
- **App Icon (`src/app/icon.svg`):** 8-bit 3almny portrait inside a Butter Yellow Neo-Brutalist square.

## Session State & Precedence (`src/components/auth/AuthProvider.tsx`, `src/lib/auth/client.ts`)

`AuthProvider` hydrates once on mount using a monotonic `authVersionRef` sequence guard (so slow in-flight `/api/v1/auth/me` calls cannot clobber newer login/logout/demo transitions):

1. Call `GET /api/v1/auth/me`.
2. **`200 OK`:** Set `status = "authenticated"`, bind DB `AuthUser`, and clear any stale `almny_demo_mode` flag.
3. **`401` + `localStorage.almny_demo_mode === "true"`:** Set `status = "demo"` and bind `DEMO_USER`.
4. **Otherwise:** Set `status = "unauthenticated"` and `user = null`.

### Demo Mode Hard Isolation (`FR-1.5`)

- Lives strictly in `localStorage` (`almny_demo_mode = "true"`); never creates a DB user, never receives `almny_session`, and never calls protected mutation APIs.
- Static read-only fixtures in `src/lib/demo/sample-lectures.ts` render 3 lectures: `CS201` (Memory & Pointers), `CS304` (TCP Handshake & Load Balancers), and `MATH210` (Gradient Descent & Loss Landscapes).
- Logging in, signing up, or clicking **Exit Demo** clears `almny_demo_mode`. `LibraryPage` tracks `intentionalExitRef` so clicking **Exit Demo** routes cleanly to `/` without the auth-guard effect hijacking navigation to `/login`.

## Shared Components & Pages

| File | Role |
| :--- | :--- |
| `src/components/auth/BrandHeader.tsx` | Top bar with 8-bit 3almny wordmark, auth-state-aware nav controls, and a top-right read-only user profile popover (username, email, sign-in method, and **Log Out**). |
| `src/components/auth/AuthShell.tsx` | Split layout pairing an interactive 8-bit **3almny** pure-CSS pixel-art study desk diorama (`Study` / `Coffee` / `Cheer` moods + comic note) with the auth form card. |
| `src/components/auth/GoogleOAuthButton.tsx` | Full-navigation link to `/api/v1/auth/google` (disabled button state during submission). |
| `src/components/mascot/AlmyMascot.tsx` | Fixed bottom-right 8-bit **3almny** buddy: click to boop (cycles Neo-Brutalist speech bubbles with `YES` / `NO` replies) + 1-click hide/show toggle. |
| `src/app/page.tsx` | Landing page with interactive 4-step isometric `CS201` pointer diagram and auth-aware hero CTAs (`Get Started Free` / `Log In` / `Try Demo Mode`, or `Open Library` / `Continue Demo`). |
| `src/app/(auth)/login/page.tsx` | Client-Zod validated login form, `?error=oauth_not_configured` / `oauth_failed` banner, Google OAuth button, and Try Demo button. |
| `src/app/(auth)/signup/page.tsx` | Client-Zod validated registration form (`username`, `email`, `password`) with field-level errors and instant `/library` transition. |
| `src/app/library/page.tsx` | Client Auth Guard (`unauthenticated -> /login`), Authenticated FR-2 `LectureLibraryWorkspace` (PDF upload & library grid), or Demo Mode Banner + 3 interactive sample lecture cards + **Exit Demo**. |
