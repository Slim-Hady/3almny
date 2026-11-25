# FR-1: Authentication & Access — Guards

Software security & validation guards (no AI guards needed):

- **Input Validation (Zod):** Valid email format, non-empty `username` (2–30 chars), password length ≥ 8 chars.
- **Password Security:** Passwords hashed with `bcryptjs` before saving to PostgreSQL — never stored in plain text.
- **JWT Cookie Security:** Tokens signed with `HS256` (`JWT_SECRET` from `.env`) via `jose`, set as `HttpOnly`, `SameSite=Lax`, with 7-day expiry (cleared on Logout).
- **Session Isolation:** Auth middleware verifies the JWT on every protected API route and extracts `userId` so User A can never access User B's PDFs or boards.
- **Demo Mode Guard:** Demo/Guest sessions run on read-only pre-loaded demo lectures (or local browser state) so unauthenticated visitors cannot abuse R2 storage or AI quotas.
