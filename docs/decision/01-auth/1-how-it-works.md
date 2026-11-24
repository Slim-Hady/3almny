# FR-1: Authentication & Access — How It Works

## Flow Diagram

```mermaid
flowchart LR
    U["Student / Judge"] --> C{"Choose Entry"}
    C -->|Sign Up / Login| E["Email + Password\n(Auth.js / Supabase)"]
    C -->|One Click| G["Google OAuth"]
    C -->|Instant Try| D["Frontend Demo Mode\n(Local Guest State)"]
    E --> L["Lecture Library\n(User's Saved PDFs)"]
    G --> L
    D --> DL["Lecture Library\n(Pre-loaded Demo PDFs)"]
```

## Why It Works Like This
- **Zero-friction hackathon demo:** Frontend Demo Mode lets judges test all 5 features in 1 click without creating an account.
- **Real user accounts:** Email/Password + Google OAuth keep each student's uploaded PDFs, saved Excalidraw boards, and chat histories private and linked to their `userId`.
- **Simple MVP scope:** Anyone can register and log in right away (no complex email approval queues).
