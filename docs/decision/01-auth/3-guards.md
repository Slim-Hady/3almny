# FR-1: Authentication & Access — Guards

Software security & validation guards (no AI guards needed):

- **Input Validation (Zod):** Valid email format, non-empty `username` (2–30 chars), password length ≥ 8 chars.
- **Password Security:** Passwords hashed with `bcrypt` / `argon2` (or handled by Supabase Auth) — never stored in plain text.
- **Session Isolation:** Every protected API route checks the active `userId` session cookie so User A can never access User B's PDFs or boards.
- **Demo Mode Guard:** Demo/Guest sessions run on read-only pre-loaded demo lectures (or local browser state) so unauthenticated visitors cannot abuse paid R2 storage or AI quotas.
