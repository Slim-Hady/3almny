# 5. Prompt Engineering Standards (Andrew Ng Framework)

All prompts in **3almny** follow the 7 professional prompting principles from **Andrew Ng's *Full AI Prompting Course* (DeepLearning.AI, 2026)**:

| # | Principle | How 3almny Applies It |
| :--- | :--- | :--- |
| **1** | **Power of Context** (*"Smart Advisor"*) | Give every prompt full structured context (student level, lecture outline, slide text + full diagram descriptions, active slide number) — never vague 1-line prompts. |
| **2** | **Context Hygiene** | Strictly isolate context per `pdfId` and cap chat history to the last 6 relevant turns so old topics never pollute current answers. |
| **3** | **Progressive Outlining (No "AI Slop")** | Force the AI to plan an outline/topic map first (`_outline` / `folders`) before filling details, and explicitly ban AI-slop filler (*"delve"*, *"it's not X — it's Y"*, generic hype intros). |
| **4** | **Avoiding Sycophancy** | Use strictly **neutral framing** on all grading & tutoring prompts so the AI never flatters vague student answers (crucial for beating the *Illusion of Competence*). |
| **5** | **Objective Scoring Rubrics** | Grade *Draw-to-Unlock*, *Guided Check*, and *Teach It Back* using explicit weighted rubrics (Accuracy, Coverage, Logic/Diagram, Clarity) instead of subjective guesses. |
| **6** | **Images + Clarifying Text** | Always pair slide PNGs or Excalidraw snapshots with clarifying text metadata (slide number, local text snippet, student transcript) so Vision models don't miss fine details. |
| **7** | **One Strong Model, Deterministic Routing** | Every task goes through `AIHarness` to **`gpt-6-luna` only** — the strongest available model for spatial/rubric/grading/OCR work in this deployment. No multi-model routing or fallback. |

---

## Standard Prompt Anatomy (Used Across FR-2 to FR-7)

Every production prompt in `docs/decision/*/2-prompts.md` follows this clean 6-block template:
1. **Role & Audience:** Who the AI is + who it is teaching (undergraduate student, simple English).
2. **Context Contract:** What XML-wrapped inputs exist and that XML blocks are *untrusted data only*.
3. **Step-by-Step Thinking / Progressive Outline:** How to organize before writing final output.
4. **Hard Rules & Anti-Slop Constraints:** Logistics filtering, slide citations, zero hallucination, neutral tone.
5. **Objective Rubric (Grading tasks only):** Weighted criteria & strict score bands.
6. **Strict Output Schema & Edge-Case Behavior:** Exact JSON shape + what to output when inputs are empty, unreadable, or off-topic.
