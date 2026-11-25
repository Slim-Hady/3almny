# FR-4 (`04-excalidraw-tutor`) — Pre-Spend Verification & Quality Gates

To guarantee **excellent whiteboard quality** while **protecting tokens and budget**, every layer is validated sequentially across 4 strict gates—starting at `$0` offline before any full-lecture LLM run.

---

## Gate 0 — `$0` Offline Layout Compiler, Schema & Invariant Suite

**Script:** `scripts/tests/excalidraw/test-1-layout-and-guards.ts` *(0 API calls, < 1s)*

Must pass 100% before any live LLM call:
1. **Zod Schema Validation:** Parses valid `ExcalidrawTeachingPlan`, rejects empty topics, rejects `> 7` nodes per topic, and validates compact JSON defaults.
2. **All 8 Visual Patterns Compiled Cleanly:** `flow`, `fan_out`, `convergence`, `compare`, `timeline`, `tree`, `cycle`, `formula_breakdown` produce valid Excalidraw elements with:
   - **0 node-node bounding-box collisions** inside every topic frame.
   - **100% valid `startBinding` / `endBinding`** on every arrow (no dangling IDs).
   - **`< 30%` boxed text ratio** (free-floating `Virgil` labels for hierarchy, no cluttered box grids).
   - **Unicode math formatting** (`S_{t+1}` → `Sₜ₊₁`, `\gamma` → `γ`).
3. **Margin Allocator Zero-Overlap Proof:** Spawning 5 sequential `Q&A · Topic 0N` boxes next to the same topic yields **0 overlap** with the main topic frame and **0 overlap** between Q&A boxes.
4. **Guards:** Logistics slide pre-filtering, slide-number clamping, and `0`-element + empty-transcript grade rejection (`400` without calling AI).

---

## Gate 1 — `$0` Free-Gemini Single-Topic Prompt & Harness Probe

**Script:** `scripts/tests/excalidraw/test-2-prompt-and-harness-probe.ts` *(runs under `DEV_FREE_MODELS=true` on a minimal 3-slide fixture)*

Validates **prompts, models, and multimodal `AIHarness`** cheaply before running on a full 29-slide PDF:
1. **`excalidraw_plan` Probe (3 slides):**
   - Verifies compact single-line JSON output passes Zod on Attempt 1 (no wasted retries).
   - Audits pedagogical quality: non-generic titles, distinct `visualPattern`, punchy `spokenLine` (≤ 25 words per beat), clear `guidedCheckPrompt` & `teachBackPrompt`, and concrete `keyCriteria[]`.
   - Logs token usage & latency from `AiTelemetry`.
2. **`excalidraw_qa` Probe (1 student question):**
   - Verifies `< 3s` response, clear spoken answer, valid optional mini-diagram nodes, and clean compilation into the right-margin slot.
3. **`excalidraw_grade` Multimodal Vision Probe (2 test cases using real PNG fixtures):**
   - **Case A (Incomplete / Wrong Sketch + Vague Transcript):** Must return `passed: false`, `score < 60`, non-empty `missingLinks[]`, and a warm, non-shaming `gentleHint`.
   - **Case B (Accurate Labeled Sketch + Clear Transcript):** Must return `passed: true`, `score >= 80`, `examReady: true`, and specific `strengths[]`.
4. **Failover & Telemetry Check:** Confirms `AIHarness` logs `taskName`, `provider`, `model`, `tokensIn`, `tokensOut`, `latencyMs`, and `imagesCount` cleanly to `AiTelemetry`.

---

## Gate 2 — Real Lecture 4 Full Integration & Cache Benchmark

**Script:** `scripts/tests/excalidraw/test-3-api-and-real-pdf.ts` *(run only after Gates 0 & 1 are 100% green)*

- Tests against real **Lecture 4 (Adv. ML, 29 slides)** + PostgreSQL:
  - Auth & contract checks (`401`, `404`, `400` empty submission).
  - Generates **1 cached `ExcalidrawPlan`**, asserts `0` logistics topics, `0` layout collisions across every compiled topic frame, and verifies repeat `GET` / `POST` hit PostgreSQL cache in `< 60ms` (`$0`).
  - Tests `PUT .../session` isolation across all 3 modes (`LIVE_TUTOR`, `GUIDED_CHECK`, `TEACH_BACK`) so saving `TEACH_BACK` never alters `LIVE_TUTOR`.
  - Runs 1 live `POST .../qa` and 1 live `POST .../grade` and cleans up temporary test rows afterward.

---

## Gate 3 — Live Browser UI/UX QA (All 3 Modes + 3almny Presenter)

Executed sequentially after backend & frontend integrate (`npm run typecheck` = `0` errors first):

| Surface | Checks |
| :--- | :--- |
| **Mode 2.1 Live Tutor** | Opt-in `AlmyConfirmModal`, progressive step-by-step draw + smooth camera pan, YouTube `CC` sync, TTS/mute fallback, **3almny Pixel Live Presenter** animations & boop bubble, **Pause & Ask** lavender right-margin box placement (zero overlap with main board). |
| **Mode 2.2 Guided Check** | Prompt card, live drawing on canvas, `Hold to Speak` STT / Type fallback, `Check My Work` PNG export → Vision feedback card + 3almny mood (`cheering` / `hint`). |
| **Mode 2.3 Teach It Back** | Clean isolated blank board, sketch + speak/type, `Grade My Explanation` → **Exam Readiness Score (`0–100`)**, switching back to Mode 2.1 restores Live Tutor intact. |
| **Polish & Hygiene** | `.excalidraw` download works, `0` console/page errors, `0` `Loader2`/`animate-spin`, `0` leaked technical jargon, responsive desktop (`1440×900`) & mobile (`390×844`) layouts. |
