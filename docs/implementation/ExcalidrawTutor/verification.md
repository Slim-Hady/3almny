# FR-4 (`04-excalidraw-tutor`) — Verification & QA Report

All four verification gates (Offline Gate 0, Free-Gemini Multimodal Gate 1, Real Lecture 4 End-to-End Gate 2, and Desktop + Mobile Playwright Browser QA) were executed sequentially and passed **100%**.

---

## 1. Static Checks & Hygiene

| Check | Command / Scope | Result |
| :--- | :--- | :--- |
| TypeScript typecheck | `npm run typecheck` (`tsc --noEmit`) | **PASS** (`0` errors) |
| Deprecated model audit | `grep -rn "gemini-2.5" src/` | **PASS** (`0` matches — 100% `gemini-3.5-flash-lite` / `gemma-4-*` / `gemini-3.5-flash`) |
| Spinner ban audit | `Loader2` / `.animate-spin` in `src/components/excalidraw/` & live DOM | **PASS** (`0` matches — 3almny Pixel Loader used exclusively) |
| Jargon ban audit | Raw AI/model/provider/JSON terms in live UI | **PASS** (`0` leaks across Desktop & Mobile) |

---

## 2. Backend Gate 0 — Offline Organization, Quality & Performance (`$0`)

**Script:** [`scripts/tests/excalidraw/test-1-layout-and-guards.ts`](../../../scripts/tests/excalidraw/test-1-layout-and-guards.ts)  
**Result:** **10 / 10 PASSED**

- Zod schemas (`ExcalidrawTeachingPlanSchema`, `ExcalidrawQaAiOutputSchema`, `ExcalidrawGradeAiOutputSchema`, and all 4 HTTP request schemas) validated valid payloads and rejected malformed bounds.
- `sanitizeHandwrittenMath` converted LaTeX (`S_{t+1}`, `\gamma`, `->`) to crisp handwritten Unicode (`Sₜ₊₁`, `γ`, `→`) without mangling `snake_case`.
- `prepareExcalidrawStudySlides` & `sanitizeExcalidrawPlan` filtered logistics/blank slides, merged incremental reveals, enforced `<= 6` nodes/topic, stripped dangling edges, and isolated chunked >22-slide decks.
- **All 8 visual patterns** (`flow`, `fan_out`, `convergence`, `compare`, `timeline`, `tree`, `cycle`, `formula_breakdown`) compiled in a single 8-topic stress test:
  - **269 Excalidraw elements**, **0 node overlaps**, **100% valid arrow `startBinding`/`endBinding`**, strict 3-column bounds (`Col 1: 0..140`, `Col 2: 180..1360`, `Col 3: >= 1480`), and bottom `★ Key Takeaway` strips on every topic.
  - **Compile performance:** cold **`1.13ms`**, warm average **`0.93ms`** (budget: `< 50ms`).
- `allocateQaMarginSlot` spawned 5 sequential Q&As for the same topic with **0 Col 2 overlaps** and **0 Q&A-to-Q&A overlaps**.

---

## 3. Backend Gate 1 — Live `$0` Gemini 3.5 Prompt, Multimodal Vision & Harness Probe

**Script:** [`scripts/tests/excalidraw/test-2-prompt-and-harness-probe.ts`](../../../scripts/tests/excalidraw/test-2-prompt-and-harness-probe.ts)  
**Result:** **4 / 4 PASSED** (`DEV_FREE_MODELS=true`, provider `gemini`, model `gemini-3.5-flash-lite`)

| Test Case | Model | Latency (`flash-lite`) | Verified Outcome |
| :--- | :--- | :--- | :--- |
| `excalidraw_plan` (MDP study slides) | `gemini-3.5-flash-lite` | `6.38s` (`retries=0`, `rawViolations=0`) | 3 topics, 3 distinct patterns (`[cycle, formula_breakdown, tree]`), 3 popChecks, max 17 words/spokenLine, 0 overlaps, strict 3-col bounds. |
| `excalidraw_qa` (Pause & Ask) | `gemini-3.5-flash-lite` | `4.64s` | Crisp `ccLine` (`"γ < 1 guarantees infinite sums converge to a finite return Gₜ"`), 2 mini-nodes compiled strictly in Col 3 (`x >= 1480`). |
| `excalidraw_grade` Vision Case A (blank PNG + vague transcript) | `gemini-3.5-flash-lite` | `4.87s` | `score=40`, `passed=false`, `missingLinks=3` (correctly rejected blank sketch). |
| `excalidraw_grade` Vision Case B (valid MDP PNG + clear transcript) | `gemini-3.5-flash-lite` | `3.35s` | `score=95`, `passed=true`, `strengths=3` (correctly read canvas diagram). |

*Optimization unlocked by Gate 1:* `gemini-3.5-flash` hit 30s idle timeouts on free tier, while `gemini-3.5-flash-lite` succeeded 4/4 in `3.3–6.4s`. Reordering `routes.ts` to put `gemini-3.5-flash-lite` ahead of `gemma-4-*` and `gemini-3.5-flash` cut real-world dev-free latency by **6×**.

---

## 4. Backend Gate 2 — Real Lecture 4 End-to-End API, Caching & Mode Isolation

**Script:** [`scripts/tests/excalidraw/test-3-api-and-real-pdf.ts`](../../../scripts/tests/excalidraw/test-3-api-and-real-pdf.ts)  
**Target Lecture:** Real uploaded **Lecture 4 (Adv. ML)** (`lec_c8c7a1063f5c536f067497a4`, 29 slides, 1 skipped logistics slide)  
**Result:** **9 / 9 PASSED**

| Check | Measured Result |
| :--- | :--- |
| Auth & ownership guards | `401 UNAUTHORIZED` without cookie; `404 NOT_FOUND` on nonexistent `lectureId`. |
| Real 29-slide Lecture 4 plan quality | **6 topics, 138 elements, 0 collisions, 0 logistics topics**, 5 distinct visual patterns (`[cycle, fan_out, compare, formula_breakdown, tree]`):<br>• `[01]` Markov Decision Process & Dynamics (`cycle`, slides 2–6, 5 nodes, popCheck)<br>• `[02]` Cleaning Robot MDP Example (`fan_out`, slides 7–9, 5 nodes, popCheck)<br>• `[03]` Episodic vs. Continuing Tasks (`compare`, slides 10–12, 17, 4 nodes)<br>• `[04]` Discounted Return & Recursive Form (`formula_breakdown`, slides 13–16, 4 nodes, popCheck)<br>• `[05]` Policies: Deterministic vs Stochastic (`compare`, slides 19–21, 2 nodes, popCheck)<br>• `[06]` State-Value and Action-Value Functions (`tree`, slides 24–26, 3 nodes, popCheck) |
| Repeat `GET /excalidraw` DB cache hit | **`21ms`** (`cached=true`, `$0`) |
| Repeat `POST /plan` DB cache hit | **`17ms`** (`cached=true`, `$0`, after skipping `slides` query on cache hit) |
| Empty submission `$0` guard | `400 EMPTY_SUBMISSION` (0 AI calls) |
| 3-mode session isolation (`PUT /session` → `GET`) | `LIVE_TUTOR`, `GUIDED_CHECK`, and `TEACH_BACK` persisted and isolated cleanly |
| Live `POST /qa` (`Pause & Ask`) | **`1222ms`** (`gemini-3.5-flash-lite`), pinned at `x=1480, y=60` in Col 3 & persisted |
| Live `POST /grade` (Multimodal Vision PNG + transcript) | **`2445ms`** (`gemini-3.5-flash-lite`), `score=65`, `passed=false`, `mood=hint`, persisted cleanly |

---

## 5. Frontend Browser QA — Desktop (`1440×900`) & Mobile (`390×844`)

**Tested Routes:** `/lectures/demo-cs201-pointers` (Desktop + Mobile) & `/lectures/demo-math210-gradient` (Desktop)  
**Result:** **ALL CHECKS & 7/7 SCREENSHOTS PASSED**

| Metric / Interaction | Measured Result |
| :--- | :--- |
| Demo page load / Excalidraw canvas mount | `271ms` / `1185ms` (2 non-empty `<canvas>` layers, `1388×660`) |
| Live Tutor step reveal + `EXAM GOLD ★` badge + CC bar | **PASS** — clean 3-column Warm Paper stage, dark chalkboard formula card, bottom Key Takeaway strip, unobstructed `Pause & Ask` |
| Mid-Lesson Brain Check Pop-Up (`[A]`/`[B]` + confetti) | **PASS** — answered `[A] The address 102`, showed celebration reaction |
| Pause & Ask → Column 3 Lavender Margin Card + dashed arrow | **PASS** (`962ms`) — pinned strictly in Col 3 without touching Col 2 |
| Bird's-Eye Map multi-topic overview | **PASS** (`1010ms`) — Col 1 vertical rail + Topics 01 & 02 + Col 3 Q&A cleanly framed |
| Mode `2.2 Guided Check` sketch + explanation grade | **PASS** (`930ms`) — `EXAM READY! 92/100 GUIDED CHECK` comic cut-in with Strengths + Hint |
| Mode `2.3 Teach It Back` blank canvas + score | **PASS** (`847ms`) — strictly isolated blank Warm Paper board + `92/100 TEACH IT BACK` |
| Return to `2.1 Live Tutor` after mode switches | **PASS** — Live Tutor canvas & Q&A preserved intact |
| Reset Board confirmation modal & Expand Stage toggle | **PASS** — `AlmyConfirmModal` opens & cancels cleanly; fullscreen expands & collapses |
| Math 210 Unicode formula smoke test (`∇L`, `θ`, `η`) | **PASS** — `foundExamGold: true`, `foundMathUnicode: true` |
| Mobile `390×844` layout overflow | **PASS** — `scrollWidth: 390 / innerWidth: 390` (`zeroOverflow: true`) |
| Console / Page errors in Excalidraw Studio | **0** Excalidraw console errors, **0** uncaught page errors across all 3 runs |
