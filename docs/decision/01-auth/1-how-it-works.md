# FR-1: Authentication & Access — How It Works

## Flow Diagram

```mermaid
flowchart LR
    U["Student or Judge"] --> C{"Choose Entry"}
    C -->|"Sign Up or Login"| E["Email + Password<br/>(bcrypt + Docker Postgres)"]
    C -->|"One Click"| G["Google OAuth Callback<br/>(Upsert User in Postgres)"]
    C -->|"Instant Try"| D["Frontend Demo Mode<br/>(Local Guest State)"]
    E --> JWT["Issue Signed JWT<br/>(HttpOnly Cookie via jose)"]
    G --> JWT
    JWT --> L["Lecture Library<br/>(User Saved PDFs)"]
    D --> DL["Lecture Library<br/>(Pre-loaded Demo PDFs)"]
```

## Why It Works Like This
- **Self-contained Docker + JWT (No Supabase):** Standard PostgreSQL in Docker never pauses when idle, and anyone can clone the repo and run `docker compose up` with zero external auth setup.
- **Stateless & fast JWT verification:** Signed JWTs stored in `HttpOnly` cookies keep every API call fast and secure against XSS.
- **Zero-friction hackathon demo:** Frontend Demo Mode lets judges test all 5 features in 1 click without creating an account.
- **Simple MVP scope:** Anyone can register and log in right away (no email approval queues).
