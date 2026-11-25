# FR-3 (`03-visual-lesson`) — Frontend 2.5D Isometric Engine & Studio

This document details the 2.5D isometric rendering architecture, Motion morphing primitives, all 6 lesson engines, Draw-to-Unlock UI, Demo Mode, and visual design invariants.

---

## 1. Isometric Geometry & Collision-Free Layout (`src/lib/visual-lesson/iso-math.ts`)

Every 2.5D engine shares a pure, deterministic projection and layout library:

- **2:1 Dimetric Isometric Projection (`projectIso`):**
  - `sx = originX + (gridX - gridY) * tileHalfW`
  - `sy = originY + (gridX + gridY) * tileHalfH - gridZ * zStep`
  - Spacious default tile ratios (`tileHalfW = 90`, `tileHalfH = 45`, `zStep = 36`) on a **`960×600`** SVG stage keep 3D blocks large, legible, and generously spaced.
- **Painter's Algorithm Sorting (`getNodeDepthKey`, `sortNodesBackToFront`):**
  - Depth key: `(gridX + gridY) * 10 + gridZ`.
  - Nodes are sorted back-to-front without mutating input arrays so lower/further blocks never overlap front/higher slabs incorrectly.
- **Adaptive Auto-Centering & Node Repulsion (`computeIsoOrigin`, `relaxIsoPositions`):**
  - Centers projected footprints inside the `960×600` stage while `relaxIsoPositions()` applies deterministic repulsion so nodes, top badges, and bottom sublabels maintain clear breathing room.
- **Collision-Free Callouts & Unicode Math (`resolveCalloutPlacements`, `formatIsoMathText`):**
  - A 12-position bounding-box solver places floating callout bubbles where they have **zero overlap** with cubes, badges, sublabels, or other callouts.
  - `formatIsoMathText()` formats raw LaTeX/ASCII tokens cleanly on SVG surfaces (`S_{t+1}` → `Sₜ₊₁`, `\gamma` → `γ`, `->` → `→`).
- **Diamond-Perimeter Arrow Routing (`buildIsoArrowPath`):**
  - Trims arrow endpoints to each block's top diamond perimeter (never cutting across top-face text), separates bidirectional pairs into opposite quadratic arcs, and supports clean self-loops.
- **3-Face Palette System (`ISO_NODE_PALETTE`):**
  - Warm Cream & Ink theme palettes (`coral_hatch`, `cream`, `mint`, `butter`, `lavender`, `ochre`, `rose`, `dark`) each defining distinct `top`, `left`, `right`, `stroke`, and `text` colors for realistic 2.5D depth.

---

## 2. Motion Morphing Primitives (`src/components/visual-lesson/IsoPrimitives.tsx`)

Powered by `motion` (`motion/react`), all 2.5D visual engines share reusable SVG primitives keyed by **stable `node.id`** and **`arrow.id`**:

- **`IsoBlock` (`IsoCube`, `IsoPlate`, `IsoPlatform`):** Larger, bolder 3D blocks (`cubeSize: 54–70px`, `15–16px` top-face labels, crisp pill badges & sublabels) that animate `x`, `y`, `opacity`, and vertical lift (`emphasis === "active"` lifts with coral glow; `"dimmed"` fades softly) when stepping forward/backward. Supports interactive `click_node` selection, hover lift, keyboard accessibility, and diagonal SVG coral hatch fills (`coral_hatch`).
- **`IsoArrow`:** Draws smooth `pathLength: 0 → 1` entrance animations when `animateDraw: true`, with crisp directional arrowheads and optional pill labels placed clear of node footprints.
- **`IsoPacket`:** Animates labeled circular/pill data packets gliding smoothly along any active `arrow.id` path.
- **`IsoCallout`:** Floating comic-style annotation pills (`dark`, `butter`, `coral`, `mint`) positioned by `resolveCalloutPlacements()` with dynamic pointer tails aimed at their target node.
- **`IsoStageDefs`:** Shared SVG `<defs>` (coral diagonal hatch pattern, subtle isometric grid background, arrow markers).

---

## 3. All 6 Visual Lesson Engines (`src/components/visual-lesson/engines/`)

| Engine | File | Visual Choreography |
| :--- | :--- | :--- |
| **`isometric_flow`** | [`IsometricFlowEngine.tsx`](../../../src/components/visual-lesson/engines/IsometricFlowEngine.tsx) | Isometric pipelines, feedback loops, state machines, protocols, and architectures with adaptive block sizing, collision-free callouts, and step-synced packet animations. |
| **`isometric_memory`** | [`IsometricMemoryEngine.tsx`](../../../src/components/visual-lesson/engines/IsometricMemoryEngine.tsx) | Contiguous memory/array strips and dual synchronized arrays with top-face values, monospace address sublabels, and curved pointer arcs. |
| **`isometric_stack`** | [`IsometricStackEngine.tsx`](../../../src/components/visual-lesson/engines/IsometricStackEngine.tsx) | Vertical isometric slab towers (`gridZ = 0..4`) where the active layer slides outward horizontally and illuminates while inactive layers dim. |
| **`isometric_compare`** | [`IsometricCompareEngine.tsx`](../../../src/components/visual-lesson/engines/IsometricCompareEngine.tsx) | Split-stage Side A vs. Side B comparison with distinct ground mats, header badges (`compareLabels.left` / `right`), adaptive spacing, and a center `VS` divider. |
| **`math_intuition`** | [`MathIntuitionEngine.tsx`](../../../src/components/visual-lesson/engines/MathIntuitionEngine.tsx) | Interactive KaTeX equation display, color-coded clickable symbol chips (`aria-pressed`), plain-English intuition strip, and a synchronized 2.5D geometric plot (`curve_descent`, `bar_weights`, `state_grid`, `tree_branches`) that highlights linked nodes/milestones. |
| **`flashcard_deck`** | [`FlashcardDeckEngine.tsx`](../../../src/components/visual-lesson/engines/FlashcardDeckEngine.tsx) | 3D flip active-recall cards with slide citation, exam tip banner, `Got It` / `Review Again` mastery tracking, and a `Review Missed` filter mode. |

---

## 4. Four-Region Visual Lesson Studio (`src/components/visual-lesson/`)

[`VisualLessonStudio.tsx`](../../../src/components/visual-lesson/VisualLessonStudio.tsx) orchestrates the responsive `max-w-[1560px]` workspace (with a 1-click **`Expand Stage / Split View`** toggle so students can maximize the 2.5D canvas anytime):

1. **Left Collapsible Topic Sidebar** ([`TopicFolderSidebar.tsx`](../../../src/components/visual-lesson/TopicFolderSidebar.tsx)):
   - Displays numbered Topic Folders (`01 · Topic Name`), Sub-Topic Modules with engine badges, completion checkmarks, and slide numbers.
   - Collapses to a sleek `48px` rail on desktop and converts into an accessible slide-over drawer on mobile (`< 1024px`).
   - Automatically hides when `blueprint.isFlatSingleModule === true`.
2. **Center 2.5D Stage + Draw-to-Unlock Overlay** ([`CheckpointOverlay.tsx`](../../../src/components/visual-lesson/CheckpointOverlay.tsx)):
   - Renders the active engine with top live `metrics[]` pills, the `Expand Stage` toggle, and an inline `CheckpointOverlay` whenever the current step has a locked checkpoint.
   - Supports `click_node` (interactive stage clicks), `multiple_choice` (2-column tactile buttons), and `short_answer` (textarea + AI grading).
   - Tracks `Attempt X of 3`, reveals neutral hints on wrong tries, and surfaces `Show Solution & Continue` once `attempts >= 3`.
3. **Right Step Detail Panel** ([`StepDetailPanel.tsx`](../../../src/components/visual-lesson/StepDetailPanel.tsx)):
   - Shows step badge (`PROBLEM`, `STEP`, `KEY IDEA`, `FORMULA`, etc.), heading, plain-English explanation rendered via [`RichMathText`](../../../src/components/math/MathRenderer.tsx) (supporting KaTeX math, bold text, and inline monospace `` `code` `` pills), color-coded callout card, active-line pseudocode/trace box, and an interactive **3almny Pixel Coach** (`AlmyMascot`) reacting to progress, hints, and unlocks.
4. **Bottom Playback & Stepper Bar** ([`LessonPlaybackBar.tsx`](../../../src/components/visual-lesson/LessonPlaybackBar.tsx)):
   - `Back`, interactive step progress dots, `Auto-Play` (pauses cleanly at locked checkpoints), `Reset`, and `Next` (visibly locked with padlock icon while a checkpoint is pending, or `Next Topic` / `Lesson Complete` at module end).

---

## 5. Demo Mode, Client SDK & Unified 3almny Loading

- **Typed Client SDK** ([`src/lib/visual-lesson/client.ts`](../../../src/lib/visual-lesson/client.ts)): Wraps `GET`, `POST`, `POST /checkpoint`, and `PATCH /progress` with user-friendly error handling.
- **Zero-Wait Demo Mode** ([`src/lib/demo/demo-visual-lessons.ts`](../../../src/lib/demo/demo-visual-lessons.ts)): Complete pre-authored blueprints + local checkpoint evaluator for `/lectures/demo-cs201-pointers`, `/lectures/demo-cs304-tcp`, and `/lectures/demo-math210-gradient` (also linked directly from the Library page).
- **Unified 3almny Pixel Loading (Invariant #7):** Uses [`AlmyPixelDeskLoader`, `AlmyLoadingModal`, `AlmyConfirmModal`, and `AlmyInlineLoader`](../../../src/components/mascot/AlmyPixelLoader.tsx) for loading, confirmation, and generation states — **zero** generic `Loader2` or `animate-spin` spinners exist anywhere in FR-3.
- **Zero Technical Jargon:** All user-facing UI strings speak student-friendly language (no "Zod", "OpenCode", "R2", "LLM", or "JSON").
