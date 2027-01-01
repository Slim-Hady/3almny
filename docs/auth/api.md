# 3almny — Authentication API Contract (`FR-1`)

Authoritative REST API, session, DTO, Demo Mode, and route-guard contract for **FR-1 (Authentication & Access)**. Backend and Frontend implement directly against this file.

- **Scope:** Authentication only (`FR-1`). PDF, lesson, whiteboard, summary, and chat endpoints are out of scope.
- **Base URL:** `/api/v1/auth/*` (same-origin Next.js App Router Route Handlers)
- **Content-Type:** `application/json` (UTF-8) for all JSON requests and responses.
- **Caching:** Set `Cache-Control: no-store` on all `/api/v1/auth/*` responses.

---

## 1. Session Cookie, JWT & Environment Spec

### Cookies

| Cookie | Value | `HttpOnly` | `SameSite` | `Path` | `Max-Age` | `Secure` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `almny_session` | Signed `HS256` JWT | `true` | `Lax` | `/` | `604800` (7d) | `NODE_ENV === "production"` |
| `almny_oauth_state` | 32-byte random hex string | `true` | `Lax` | `/` | `600` (10m) | `NODE_ENV === "production"` |

- **Clearing a cookie:** Set empty value `""` with `Max-Age=0` and identical `Path=/`, `HttpOnly`, `SameSite=Lax`, and `Secure` (production) flags.

### JWT (`jose`)

- **Algorithm:** `HS256` (`SignJWT` / `jwtVerify` from `jose`)
- **Signing Key:** `new TextEncoder().encode(process.env.JWT_SECRET)`
- **Claims:** `{ sub: userId, email, username }` plus registered `iat` and `exp` (`"7d"` / `604800s`).
- **Password Hashing:** `bcryptjs` with cost factor `12`. Never store or return plaintext passwords or `passwordHash`.

### Server Auth Helper (`requireAuth`)

Protected server routes call `requireAuth()` to verify `almny_session` via `jose`, bind `{ userId: payload.sub, email: payload.email, username: payload.username }`, and return `401 UNAUTHORIZED` on missing/invalid tokens.

### Environment Variables

| Variable | Required | Rule |
| :--- | :--- | :--- |
| `JWT_SECRET` | Yes | String, ≥ 32 chars (Zod-validated at startup) |
| `APP_URL` | Optional | Public origin for OAuth `redirect_uri` (e.g. `http://localhost:3005`); falls back to request origin |
| `GOOGLE_CLIENT_ID` | Optional | Enables Google OAuth when paired with `GOOGLE_CLIENT_SECRET` |
| `GOOGLE_CLIENT_SECRET` | Optional | Enables Google OAuth when paired with `GOOGLE_CLIENT_ID` |

---

## 2. Standard Error Envelope

Every non-2xx JSON response uses this exact shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please fix the highlighted fields.",
    "fieldErrors": {
      "email": ["Enter a valid email address."]
    }
  }
}
```

- `message`: Simple, user-facing English string safe to display directly in UI alerts.
- `fieldErrors`: Present on `400 VALIDATION_ERROR` when field-level Zod issues exist; omitted otherwise.

| `code` | HTTP Status | Meaning |
| :--- | :--- | :--- |
| `VALIDATION_ERROR` | `400` | Malformed JSON body or Zod schema validation failure |
| `INVALID_CREDENTIALS` | `401` | Wrong email or password (never reveals whether email exists) |
| `UNAUTHORIZED` | `401` | Missing, invalid, expired `almny_session`, or deleted user |
| `EMAIL_EXISTS` | `409` | Email is already registered |
| `OAUTH_NOT_CONFIGURED` | `503` | `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` missing (JSON callers) |
| `OAUTH_FAILED` | `502` | Google OAuth exchange/verification failure (browser flows redirect instead) |
| `INTERNAL_ERROR` | `500` | Unexpected server or database error |

---

## 3. Shared TypeScript DTOs & Zod Rules

Backend and Frontend share these exact field names and types:

```ts
export type AuthProvider = "email" | "google";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  provider: AuthProvider;
  createdAt: string; // ISO-8601 UTC string
  isDemo?: false;
}

export interface DemoUser {
  id: "demo-guest";
  username: "Demo Student";
  email: "demo@3almny.local";
  isDemo: true;
}

export type SessionUser = AuthUser | DemoUser;

export interface JwtSessionPayload {
  sub: string;      // AuthUser.id
  email: string;    // lowercased email
  username: string; // trimmed username
}

export interface RegisterInput {
  username: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthUserResponse {
  user: AuthUser;
}

export interface LogoutResponse {
  ok: true;
}

export type AuthErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "EMAIL_EXISTS"
  | "UNAUTHORIZED"
  | "OAUTH_NOT_CONFIGURED"
  | "OAUTH_FAILED"
  | "INTERNAL_ERROR";

export interface AuthErrorResponse {
  error: {
    code: AuthErrorCode;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}
```

### Shared Zod Validation Rules

- `username`: `z.string().trim().min(2, "Username must be at least 2 characters.").max(30, "Username must be at most 30 characters.")`
- `email`: `z.string().trim().toLowerCase().email("Enter a valid email address.").max(255)`
- `password` (register): `z.string().min(8, "Password must be at least 8 characters.").max(128, "Password must be at most 128 characters.")` (preserve exact characters; never trim passwords)
- `password` (login): `z.string().min(1, "Password is required.").max(128)` (short wrong passwords fall through to `401 INVALID_CREDENTIALS` rather than leaking policy)

### User Persistence Reference (Prisma)

`User` table fields mapped to `AuthUser`:
- `id` (`String`, PK), `username` (`String`), `email` (`String`, `@unique`, stored lowercase), `passwordHash` (`String?`, `null` for Google-only accounts, never serialized), `googleId` (`String?`, `@unique`), `avatarUrl` (`String?`), `provider` (`"email" | "google"`), `createdAt` (`DateTime`), `updatedAt` (`DateTime`).

---

## 4. Endpoints

### `POST /api/v1/auth/register`

Creates an email/password account and starts an authenticated session.

- **Request Body:** `RegisterInput` (`{ username, email, password }`)
- **Validation:** `username` (2–30 trimmed), `email` (valid, lowercased), `password` (8–128 chars).
- **Behavior:**
  1. Parse JSON body with Zod; reject malformed JSON or schema violations with `400 VALIDATION_ERROR`.
  2. Check lowercase `email` uniqueness (and handle DB unique-constraint race with `409 EMAIL_EXISTS`).
  3. Hash `password` with `bcryptjs` (12 rounds), create `User` (`provider: "email"`, `avatarUrl: null`).
  4. Sign `almny_session` JWT (`{ sub: user.id, email: user.email, username: user.username }`) and attach cookie.
- **Success:** `201 Created` + `Set-Cookie: almny_session=...`
  ```json
  {
    "user": {
      "id": "cm3x9a1b20000...",
      "username": "Sara Ahmed",
      "email": "sara@uni.edu",
      "avatarUrl": null,
      "provider": "email",
      "createdAt": "2026-11-25T10:00:00.000Z"
    }
  }
  ```
- **Errors:**
  - `400 VALIDATION_ERROR` (with `fieldErrors`)
  - `409 EMAIL_EXISTS` (`"An account with this email already exists."`)
  - `500 INTERNAL_ERROR`

---

### `POST /api/v1/auth/login`

Authenticates an existing email/password account and sets the session cookie.

- **Request Body:** `LoginInput` (`{ email, password }`)
- **Validation:** `email` (valid, lowercased), `password` (non-empty string, max 128).
- **Behavior:**
  1. Parse JSON body with Zod; reject invalid input with `400 VALIDATION_ERROR`.
  2. Look up `User` by lowercase `email`.
  3. If user is missing or `passwordHash` is `null` (Google-only account), run a dummy `bcryptjs.compare` and return `401 INVALID_CREDENTIALS`.
  4. Verify `password` against `passwordHash`; on mismatch return `401 INVALID_CREDENTIALS`.
  5. Never reveal whether the email exists or which provider it uses.
  6. Sign `almny_session` JWT and attach cookie.
- **Success:** `200 OK` + `Set-Cookie: almny_session=...` → `AuthUserResponse` (`{ user: AuthUser }`)
- **Errors:**
  - `400 VALIDATION_ERROR` (with `fieldErrors`)
  - `401 INVALID_CREDENTIALS` (`"Invalid email or password."`)
  - `500 INTERNAL_ERROR`

---

### `POST /api/v1/auth/logout`

Ends the current session by expiring `almny_session`. Idempotent even when already logged out.

- **Request Body:** None required.
- **Behavior:** Set `almny_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax` (`+ Secure` in production).
- **Success:** `200 OK`
  ```json
  { "ok": true }
  ```

---

### `GET /api/v1/auth/me`

Verifies `almny_session` and returns fresh user data from PostgreSQL.

- **Request:** Reads `almny_session` cookie.
- **Behavior:**
  1. Read and verify `almny_session` with `jose` (`HS256`, `JWT_SECRET`).
  2. Fetch fresh `User` by `id = payload.sub` from PostgreSQL (never return `passwordHash`).
  3. If cookie is missing, JWT verification fails, or `User` row does not exist: clear `almny_session` (`Max-Age=0`) when a cookie was sent and return `401 UNAUTHORIZED`.
- **Success:** `200 OK` → `AuthUserResponse` (`{ user: AuthUser }`)
- **Errors:**
  - `401 UNAUTHORIZED` (`"Please sign in to continue."`)
  - `500 INTERNAL_ERROR`

---

### `GET /api/v1/auth/google`

Starts the Google OAuth 2.0 Authorization Code flow with CSRF protection.

- **Config Missing Behavior:** If `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` is missing/empty:
  - When request `Accept` header includes `application/json` and does not include `text/html`: return `503 Service Unavailable` with `OAUTH_NOT_CONFIGURED` (`"Google sign-in is not configured on this server."`).
  - Otherwise (standard browser link/navigation): respond `302 Found` with `Location: /login?error=oauth_not_configured`.
- **Configured Behavior:**
  1. Generate cryptographically random 32-byte hex `state` token.
  2. Set `almny_oauth_state` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=600`, `Secure` in production).
  3. Build `redirect_uri = "${APP_URL || requestOrigin}/api/v1/auth/google/callback"`.
  4. Respond `302 Found` to `https://accounts.google.com/o/oauth2/v2/auth` with query params:
     - `client_id`: `GOOGLE_CLIENT_ID`
     - `redirect_uri`: callback URL above
     - `response_type`: `code`
     - `scope`: `openid email profile`
     - `state`: generated state token
     - `prompt`: `select_account`

---

### `GET /api/v1/auth/google/callback`

Completes Google OAuth, upserts the PostgreSQL `User`, sets `almny_session`, and redirects to `/library`.

- **Query Parameters:** `code?: string`, `state?: string`, `error?: string`
- **Behavior:**
  1. Always clear `almny_oauth_state` (`Max-Age=0`) on every exit path (success or failure).
  2. If `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` is missing → `302 Found` to `/login?error=oauth_not_configured`.
  3. If `error` param is present, `code` or `state` is missing, or `state` fails timing-safe comparison against `almny_oauth_state` cookie → `302 Found` to `/login?error=oauth_failed`.
  4. Exchange `code` via `POST https://oauth2.googleapis.com/token` (`application/x-www-form-urlencoded`: `code`, `client_id`, `client_secret`, `redirect_uri`, `grant_type=authorization_code`).
  5. Fetch Google profile via `GET https://www.googleapis.com/oauth2/v3/userinfo` (`Authorization: Bearer <access_token>`) and validate with Zod: `{ sub: string, email: string (lowercased), email_verified: true, name?: string, picture?: string }`. Reject if `email_verified !== true`.
  6. Upsert `User` in PostgreSQL:
     - Match by `googleId = sub`: update `avatarUrl` if provided.
     - Else match by lowercase `email`: attach `googleId = sub` and backfill `avatarUrl` if currently `null` (preserving existing `username` and `passwordHash`).
     - Else create new `User`: `email`, `googleId: sub`, `avatarUrl: picture ?? null`, `passwordHash: null`, `provider: "google"`, and `username` derived from `name` trimmed & clamped to 2–30 chars (fallback: email local-part clamped to 2–30 chars, or `"Student"`).
  7. Sign `almny_session` JWT (`{ sub: user.id, email: user.email, username: user.username }`) and set cookie.
  8. Respond `302 Found` with `Location: /library`.
- **On Any Failure:** Clear `almny_oauth_state` and respond `302 Found` with `Location: /login?error=oauth_failed`.

### Login Query Error Codes (`/login?error=...`)

Frontend `/login` reads `searchParams.error` and displays a simple-English banner:

| Query Value | Recommended UI Message |
| :--- | :--- |
| `oauth_not_configured` | `"Google sign-in is not configured right now. Use email login or Try Demo Mode."` |
| `oauth_failed` | `"Google sign-in could not be completed. Please try again."` |

---

## 5. Frontend Demo / Guest Mode Contract (`FR-1.5`)

Demo Mode lets judges and first-time visitors explore pre-loaded sample lectures immediately with zero registration friction.

- **`localStorage` Key:** `almny_demo_mode`
  - Active value: `"true"` (`localStorage.setItem("almny_demo_mode", "true")`)
  - Inactive: key removed (`localStorage.removeItem("almny_demo_mode")`)
- **Demo User Object (exact literal):**
  ```ts
  export const DEMO_USER: DemoUser = {
    id: "demo-guest",
    username: "Demo Student",
    email: "demo@3almny.local",
    isDemo: true,
  };
  ```
- **Pre-loaded Sample Lectures:** Static, read-only frontend fixture data rendered in `/library` when `isDemo === true`.
- **Hard Isolation Rules:**
  1. Demo Mode lives **strictly in the browser**. It NEVER writes to PostgreSQL, NEVER receives an `almny_session` cookie or server JWT, and NEVER calls protected backend mutation or AI-quota endpoints.
  2. **Session Precedence:** On app hydration, call `GET /api/v1/auth/me`.
     - `200 OK` → Authenticated (`user` from server). Clear any stale `almny_demo_mode` key.
     - `401 UNAUTHORIZED` + `localStorage.getItem("almny_demo_mode") === "true"` → Demo Guest (`DEMO_USER`).
     - Otherwise → Unauthenticated (`null`).
  3. **Upgrade / Exit:** Logging in, signing up, or completing Google OAuth clears `almny_demo_mode`. Clicking "Exit Demo" removes `almny_demo_mode` and navigates to `/`.

---

## 6. Route Protection Matrix

| Route | Authenticated (valid `almny_session`) | Demo Guest (`almny_demo_mode === "true"`, no JWT) | Unauthenticated (no JWT, no demo flag) |
| :--- | :--- | :--- | :--- |
| `/` | Allowed — renders landing page with **"Open Library"** CTA (and user badge) | Allowed — renders landing page with **"Continue Demo"** / **"Sign In"** CTAs | Allowed — renders landing page with **Sign Up**, **Log In**, and **Try Demo** CTAs |
| `/login` | Redirect → `/library` (server `middleware.ts` `307` + client fallback) | Allowed — lets Demo Guest sign into a real account (clears `almny_demo_mode` on success) | Allowed — renders email login, Google OAuth button, and Try Demo option |
| `/signup` | Redirect → `/library` (server `middleware.ts` `307` + client fallback) | Allowed — lets Demo Guest create a real account (clears `almny_demo_mode` on success) | Allowed — renders signup form, Google OAuth button, and Try Demo option |
| `/library` | Allowed — renders user's Lecture Library backed by PostgreSQL | Allowed — renders read-only sample lectures + Demo Mode banner (**"Create Account"** / **"Exit Demo"**) | Redirect → `/login` (client auth guard after `/api/v1/auth/me` returns `401` and `almny_demo_mode !== "true"`) |

### Next.js `middleware.ts` Boundary Note

- `middleware.ts` verifies `almny_session` via `jose` (Edge-compatible) to redirect **Authenticated** visitors away from `/login` and `/signup` to `/library`.
- Keep `/library` pass-through in `middleware.ts` when `almny_session` is absent: `almny_demo_mode` is `localStorage`-only, so blocking `/library` in Edge middleware would break Demo Guest access. `/library` enforces Unauthenticated → `/login` redirection via its client Auth Guard, while every protected `/api/v1/*` data route enforces authentication server-side via `requireAuth()`.
