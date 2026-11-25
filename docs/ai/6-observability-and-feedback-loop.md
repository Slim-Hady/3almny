# 6. Observability, Remediation & Feedback Loop

Inspired by OpenAI's *Harness Engineering* (2026), our harness does not just block bad outputs—it **teaches the model how to fix them**, **measures every call**, and **turns bugs into permanent invariants**.

---

## 1. Remediation-Injected Retry Messages

When a Zod or domain invariant fails, the harness never sends a vague `"Invalid JSON"` error. It injects a **specific remediation instruction** into the retry turn:

| Failure Type | Bad Error | Remediation-Injected Message (What 3almny Sends) |
| :--- | :--- | :--- |
| **Broken SVG Arrow (`FR-3`)** | `Invalid arrow` | `Arrow #2 references node "cache_2" which is not in nodes[]. Valid IDs: ["client","server","db"]. Change arrow.to to an existing ID or add "cache_2" (max 6 nodes). Return corrected JSON only.` |
| **Rubric Math Drift (`FR-4`)** | `Score mismatch` | `readinessScore is 82, but rubricScores sum to 74 (30+20+16+8). Recompute readinessScore to equal exact sum or adjust rubric sub-scores.` |
| **Slide Out of Bounds (`FR-5`)** | `Invalid slide` | `primaryImageSlide=45 exceeds totalSlides=32. Replace with a valid slide number between 1 and 32 from <lecture_slides>.` |
| **Card Overflow (`FR-6`)** | `Array too long` | `Card #4 has 7 bullets (max 4). Merge into <= 4 crisp bullets, each <= 15 words.` |

---

## 2. Built-In Telemetry (`ai_telemetry`)

Every `AIHarness.run()` and `AIHarness.stream()` call writes one lightweight JSON log / Postgres row:

```json
{
  "task": "visual_lesson",
  "pdfId": "lec_01",
  "provider": "opencode-go",
  "model": "gemini-4-argon",
  "promptVersion": "v2",
  "cacheHit": false,
  "latencyMs": 3420,
  "inputTokens": 6840,
  "outputTokens": 2150,
  "retryCount": 1,
  "invariantFailures": ["orphan_arrow_target"],
  "fallbackUsed": false,
  "status": "ok"
}
```

**Why this matters:**
- Tracks real OpenCode Go & Gemini Free usage so we never surprise-hit a cap on demo day.
- Shows immediately which prompt or edge case causes retries (`retryCount > 0`).

---

## 3. Mechanical Architectural Rule (Codebase Guard)

A lightweight lint/CI rule (`no-restricted-imports` + grep check) enforces:
- **Allowed:** Only `lib/ai/providers/*` may import AI SDKs or call `opencode.ai` / `generativelanguage.googleapis.com`.
- **Blocked:** Any direct AI fetch inside `app/` or `components/` fails lint with a remediation message: *"Do not call AI APIs directly. Route through `harness.run(task, payload)` in `lib/ai/harness.ts`."*

---

## 4. Feedback-to-Guardrail Loop ("Garbage Collection")

Every time a test PDF breaks a diagram, leaks a grading slide, or produces a sloppy grade:
1. Save the minimal failing slide JSON as a test fixture in `tests/fixtures/`.
2. Add or sharpen a **domain invariant + remediation message** in `lib/ai/invariants/`.
3. Re-run the fixture test until green—so that entire class of failure can **never return**.
