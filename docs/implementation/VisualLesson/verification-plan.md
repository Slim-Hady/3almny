# FR-3 Verification & Quality Gate Plan (`03-visual-lesson`)

Every phase of **03-visual-lesson** is verified before moving to the next, combining automated type/unit checks, real-PDF database stress testing, and live browser visual QA.

---

## 1. Automated Code & Guard Verification

1. **Type Safety:** `npm run typecheck` (`tsc --noEmit`) passes with zero errors after every phase.
2. **Unit Tests (`tsx` verification script):**
   - `iso-math.ts`: Verify `projectIso(x, y, z)` symmetry, Painter's Algorithm back-to-front ordering, auto-fit bounding box centering, and spline path generation.
   - `guards.ts` Invariant Suite:
     - **Orphan Arrow/Packet Guard:** Feed a deliberately broken arrow (`to: "missing_node"`) and confirm remediation string lists valid node IDs, and fallback strips orphan arrows cleanly.
     - **Canvas Clutter Cap:** Feed 9 nodes and a 60-char label → confirm hard clamp to `<= 6` nodes and `<= 28` chars.
     - **Logistics Regex Backup:** Feed a leaked `"Course Overview"` or `"Grading Policy"` module → confirm automatic removal.
     - **Slide Bound Clamping:** Feed `slideNumber: 999` on a 29-slide deck → confirm clamped to `29`.
     - **Single-Module Fault Isolation:** Break 1 module inside a 4-module blueprint → confirm only that 1 module degrades to `flashcard_deck` while the other 3 stay animated 2.5D.
     - **Auto-Flatten:** 1 folder with 1 module → confirm `isFlatSingleModule === true`.
     - **All-Logistics PDF:** 0 study slides → confirm `hasStudyContent: false, folders: []` with `0` LLM calls.

---

## 2. Real-World Stress Test (Uploaded `Lecture 4 (Adv. ML)` PDF)

We already have your real 29-slide university PDF (`Lecture 4 (Adv. ML)`) extracted in PostgreSQL with rich Reinforcement Learning diagrams (Agent-Environment MDP loop, Episodic vs. Continuing tasks, Scheduler timeline, Discounted Return equations).

**Live End-to-End Verification Steps:**
1. Trigger `POST /api/v1/lectures/<adv-ml-id>/visual-lesson` (first with `DEV_FREE_MODELS=true` to confirm `$0` Gemini Free generation, and optionally verify OpenCode Go `gemini-4-argon` routing).
2. Inspect the saved `VisualLesson` row in PostgreSQL and `AiTelemetry` row:
   - Confirm logistics slides (`Slide 1` cover, etc.) are **0%** present in the Visual Lesson.
   - Confirm multi-topic collapsible **Topic Folders** are created cleanly.
   - Confirm diverse engines are selected naturally (e.g., `isometric_flow` for Agent–Environment loop, `isometric_compare` for Episodic vs. Continuing tasks, `math_intuition` for Return $G_t$ / Bellman formulas, `flashcard_deck` for verbal definitions).
   - Confirm repeat `GET /api/v1/lectures/<adv-ml-id>/visual-lesson` returns `cached: true` in `< 50ms` and logs `cacheHit: true`.
3. Test Draw-to-Unlock checkpoint endpoint (`POST .../checkpoint`):
   - Submit wrong answer → verify neutral feedback + hint (no sycophantic praise, no full answer leak).
   - Submit 3 wrong answers → verify `canRevealSolution: true` unlocks `"Show Solution & Continue"`.
   - Submit correct answer → verify `passed: true`, step unlocked, persisted in `VisualLessonProgress`.

---

## 3. Live Browser UI/UX QA Checklist (Desktop `1440×900` + Mobile `390×844`)

- [ ] **Unified Pixel Loader:** Clicking "Generate Visual Lesson" displays `AlmyPixelDeskLoader` with friendly non-technical copy (zero generic spinners, zero jargon like "Zod", "OpenCode", "JSON", or "R2").
- [ ] **Morphing Animations:** Clicking `Play`, `Next`, `Prev`, and `Replay (R)` smoothly morphs nodes/plates/arrows/packets inside the same persistent SVG without flashing or clipping.
- [ ] **Equation & Math Rendering:** All formulas in `math_intuition`, step explanations, and flashcards render with crisp KaTeX (no raw `\\gamma` or `S_{t+1}` strings).
- [ ] **Clickable Equation Anatomy:** Clicking symbol chips in `math_intuition` highlights the linked 2.5D plot node and shows its plain-English meaning.
- [ ] **Flashcard Flip & Mastery:** Clicking or pressing `Space` flips flashcards cleanly; `Got It` / `Review Again` persists across page reloads.
- [ ] **Peek Original Slide:** Clicking the slide badge opens the original professor slide PNG using `AlmySlideImage`.
- [ ] **Demo Mode:** All 3 Demo Mode lectures launch Tab 1 (`1. Visual Lesson`) with instant interactive playback across all 6 engines.
- [ ] **Console & Network Cleanliness:** Zero React hydration warnings, zero uncaught console errors, zero failed API requests.
