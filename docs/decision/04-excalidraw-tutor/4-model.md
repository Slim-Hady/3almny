# FR-4: Excalidraw Whiteboard Tutor — Model

| Sub-Task | Model | Fallback | Why |
| :--- | :--- | :--- | :--- |
| **Topic Planner (`01, 02, 03`)** | **`gpt-6-luna`** (OpenCode Go) | None — same model retry | Strong structured planning over full 30–80 slide lectures (cached once per PDF). |
| **Live Pause & Ask Q&A** | **`gpt-6-luna`** (OpenCode Go) | None — same model retry | Fast streaming with strong lecture grounding. |
| **Guided Check & Teach-It-Back Grading (Vision)** | **`gpt-6-luna`** (OpenCode Go) | None — same model retry | Inspects handwritten Excalidraw sketches + arrows with native Vision. |
| **TTS & STT Voice** | **Browser Web Speech API** | Silent `CC` + Type Fallback | `$0` cost, zero latency, unlimited voice playback & mic dictation. |

## Policy
Every Excalidraw LLM call is pinned to **`gpt-6-luna`** in `TASK_ROUTES`. There is no `deepseek-v4.1-flash`, `gemini-4-argon`, or Gemini Free fallback.

## Teaching Contract (`excalidraw_plan_v11`)
- **Concept-first:** step 1 of every topic is a `concept_map` **Zero-Prior-Knowledge Primer** that begins with a spoken **Route Map** ("We'll read this in N stops"), then defines every hard term/acronym/named platform with a plain-English meaning, analogy, and **concrete example**.
- **Example-first:** every primer card needs an `e.g.` or real-value chip; every mechanism/comparison step needs an `EXAMPLE` callout or a real worked trace. Analog must show actual voltages and ADC counts.
- **Ordered traversal:** diagrams are walked in one declared path (signal flow, top→bottom, or whole→parts); the tutor never jumps between blocks.
- **Named lists:** slides like "Five IoT Platforms: Specifications and Fit" get one beat per platform (what it is, strengths, limits, best fit), then a `comparison_matrix` row-by-row.
- **Spoken depth vs. captions:** each beat has a 30–70 word `say` (real explanation) plus a 6–16 word `caption` (CC bar only).
- **Adaptive checks:** each topic gets 2–8 `guidedChecks`; the model chooses the MCQ/written mix per section instead of a fixed 1 MCQ + 1 written.
