# 3almny — Agent Map (`AGENTS.md`)

**3almny** turns university lecture PDFs into animated Isometric 2.5D lessons, a live Excalidraw whiteboard tutor, slide-linked PDF summaries, colorful cheat sheets, and a split-screen Slide Chatbot.

## Context Pointers (Load Only the Branch You Touch)

- **Product scope & Done Criteria:** [docs/requirements/req.md](file:///home/mohamedhady/coding/AI_eduaction/docs/requirements/req.md) — check before adding, changing, or verifying any feature (`FR-1`–`FR-7`).
- **Visual design, colors, fonts, mascot, unified pixel loader & 2.5D motion:** [docs/theme/theme.md](file:///home/mohamedhady/coding/AI_eduaction/docs/theme/theme.md) — read before writing any UI component, loading state, SVG animation, PDF template, or pitch asset.
- **Tech stack & Docker layout:** [docs/decision/tech-stack.md](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/tech-stack.md) — read before configuring Next.js, Docker Compose, PostgreSQL, Prisma, JWT, or Cloudflare R2.
- **Feature specs (flow, prompts, guards, model, harness):** [docs/decision/README.md](file:///home/mohamedhady/coding/AI_eduaction/docs/decision/README.md) — open the matching `01-auth` through `07-slide-chatbot` folder before implementing or editing that feature.
- **AI Harness, providers, guards, quotas & telemetry:** [docs/ai/README.md](file:///home/mohamedhady/coding/AI_eduaction/docs/ai/README.md) — read before touching `lib/ai/`, prompts, schemas, or model routing.

## Hard Architectural Invariants (Enforced Everywhere)

1. **Single AI Boundary:** Route 100% of LLM calls through `lib/ai/harness.ts`. UI components and API routes call `harness.run()` / `harness.stream()`, keeping provider SDKs and API keys isolated inside `lib/ai/providers/`.
2. **Per-PDF Isolation:** Scope every workspace, cache key, Excalidraw board, chat history, and AI payload strictly to a single `pdfId`. Queue multi-PDF actions sequentially (`1 → 2 → 3`).
3. **Parse at Every Boundary:** Validate all HTTP inputs, AI JSON outputs, and environment variables with **Zod**. Emit actionable **remediation messages** on invariant failure so retries self-heal.
4. **Real Production Engines:** Use real `@excalidraw/excalidraw`, real `pdf.js` slide rendering to Cloudflare R2, and real morphing Framer Motion SVG scenes driven by cached JSON blueprints.
5. **Docker-First Local Stack:** Keep PostgreSQL + Next.js runnable locally via `docker compose up` with custom JWT (`HttpOnly` cookie) auth and zero pausing cloud DB dependencies.
6. **Feedback-to-Guardrail Loop:** Whenever testing uncovers a bad AI output or edge-case bug, encode it as a permanent Zod/domain invariant + remediation message in the harness so that bug class stays eliminated.
7. **Unified 3almny Pixel Loading:** Use the shared components in [AlmyPixelLoader.tsx](file:///home/mohamedhady/coding/AI_eduaction/src/components/mascot/AlmyPixelLoader.tsx) (`AlmyPixelDeskLoader`, `AlmyLoadingModal`, `AlmySlideImage`, `AlmyInlineLoader`) for every loading state across pages, pop-ups, media, status pills, and buttons—keeping the exact same 3almny pixel icon and animations while changing only the student-friendly sentence (spec in [docs/theme/theme.md](file:///home/mohamedhady/coding/AI_eduaction/docs/theme/theme.md)).
