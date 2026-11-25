# FR-3 Frontend 2.5D Morphing Engine, Flashcards & Studio UX Plan

This document details the exact visual math, Framer Motion (`motion`) architecture, all **6 interactive engines**, Draw-to-Unlock checkpoints, Workspace layout, 3almny companion reactions, and Demo Mode blueprints for **03-visual-lesson**.

---

## 1. Visual Craft & Brand Alignment (`docs/theme/theme.md`)

Everything inherits 3almny's **Tactile Study Studio** aesthetic:
- **Stage Canvas:** Warm Paper `#FAF6EE` with a crisp `30°` isometric diamond grid (`#E8E0D0`) and soft edge fade.
- **3D Elements:** Soft Neo-Brutalist `2px solid #18181B` ink outlines, zero-blur hard drop shadows (`3px 3px 0px #18181B`), authentic 3-face isometric shading (bright top face, medium left face, shaded right face), and signature diagonal **Terracotta Coral `#E86F51`** SVG hatching (`<pattern id="iso-coral-hatch">`) for highlighted/active blocks!
- **Typography:** `Space Grotesk` headings, `Plus Jakarta Sans` step explanations, `JetBrains Mono` pills/code/coordinates/badges, and `KaTeX` (`MathRenderer.tsx`) for every formula and inline math symbol.
- **Loading Rule (`AGENTS.md` Invariant #7):** Zero generic spinners. Every generation or checkpoint wait uses [`AlmyPixelDeskLoader`](/home/mohamedhady/coding/AI_eduaction/src/components/mascot/AlmyPixelLoader.tsx), [`AlmyLoadingModal`](/home/mohamedhady/coding/AI_eduaction/src/components/mascot/AlmyPixelLoader.tsx), [`AlmySlideImage`](/home/mohamedhady/coding/AI_eduaction/src/components/mascot/AlmyPixelLoader.tsx), or [`AlmyInlineLoader`](/home/mohamedhady/coding/AI_eduaction/src/components/mascot/AlmyPixelLoader.tsx) with warm, non-technical student copy.

---

## 2. Deterministic 2.5D Isometric Math (`src/lib/visual-lesson/iso-math.ts`)

### Why We Use Logical Coordinates + Projection Math
The LLM outputs clean integer slots (`gridX: 0..4, gridY: 0..3, gridZ: 0..4`). Our frontend computes exact 2D SVG geometry mathematically:

```ts
// Crisp 2:1 isometric projection (tileW = 112, tileH = 56, elevationStep = 34)
export function projectIso(
  x: number,
  y: number,
  z = 0,
  originX = 360,
  originY = 120,
  tileW = 112,
  tileH = 56,
  zStep = 34
): { sx: number; sy: number } {
  return {
    sx: originX + (x - y) * (tileW / 2),
    sy: originY + (x + y) * (tileH / 2) - z * zStep,
  };
}
```

### Core Guarantees in `iso-math.ts`
1. **Painter's Algorithm Depth Sorting:** Sort nodes back-to-front by `(node.gridX + node.gridY) * 10 + (node.gridZ ?? 0)` before rendering so nearer/higher 3D blocks always occlude back blocks cleanly without Z-fighting.
2. **Auto-Fit Bounding Box (`computeIsoOrigin`):** Compute the min/max projected `(sx, sy)` of all nodes across the entire module's steps once, centering the persistent scene inside a responsive `viewBox="0 0 760 440"` so 2-node diagrams and 6-node diagrams both look balanced with zero clipping.
3. **3-Face Shading Palette:** Each `style` token (`coral_hatch`, `cream`, `mint`, `butter`, `lavender`, `ochre`, `rose`, `dark`) maps to pre-tuned `{ top, left, right, text, badge }` colors derived directly from `docs/theme/theme.md`.
4. **Elevated Isometric Splines (`buildIsoArrowPath`):** Computes smooth quadratic/cubic Bezier SVG `<path d="...">` curves connecting the top-center of `fromNode` to the top-center of `toNode`, arching gently upward when `curved: true` (ideal for memory pointers and feedback loops like RL `Agent ↔ Environment`).

---

## 3. Framer Motion (`motion/react`) Morphing Primitives (`IsoPrimitives.tsx`)

Installed package: **`motion`** (React 19 compatible successor to `framer-motion`). Every component honors `useReducedMotion()`.

| Primitive | Motion Behavior Across Steps | Why It Feels Alive |
| :--- | :--- | :--- |
| **`IsoCube`** | Keyed by stable `node.id`. On enter: drops smoothly from `y: -48, opacity: 0` → `y: 0, opacity: 1` with spring physics (`stiffness: 320, damping: 24`). When `emphasis === "active"`: gently lifts (`y: -8`), applies coral diagonal hatch or golden ring, and highlights on hover. | Matches *Algo Lab*'s tactile falling memory blocks and makes state transitions physically readable. |
| **`IsoPlate`** | Wide flat 3D slab for `isometric_stack`. Active plate smoothly translates outward along the isometric axis (`dx: +24, dy: +12`) with spring physics while inactive plates soften to `opacity: 0.55`. | Lets students immediately see which architectural or mathematical layer is active without clutter. |
| **`IsoPlatform`** | Wide base stage (`left` vs `right`) for `isometric_compare` with tilted 3D header plaque and subtle drop shadow. | Visually separates two competing ideas (e.g., Episodic vs Continuing, Stack vs Heap). |
| **`IsoArrow` + `IsoPacket`** | Arrow draws via `<motion.path initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} />` (`duration: 0.65s`). If a `packet` rides that arrow, a `useMotionValue` + `requestAnimationFrame` driver samples `pathEl.getPointAtLength(progress * len)` to move a glowing dot + monospace label pill cleanly along the exact curve! | Works at any responsive viewport size AND cleanly pauses/resumes/replays/scales speed (`0.75x / 1x / 1.5x`) with the player bar! |
| **`IsoCalloutPill`** | Pops above `targetNodeId` with bouncy spring (`scale: 0.85 → 1`), Neo-Brutalist `2px solid #18181B` border and pointer tail. | Keeps labels crisp and readable (`value at p → 42`, `R_{t+1} = +1`). |

---

## 4. The 6 Interactive Visual Engines

All engines live under `src/components/visual-lesson/engines/` and share a clean unified props interface:
`{ module, step, stepIndex, isPlaying, playbackSpeed, replayNonce, activeCheckpoint, onNodeClick, highlightedNodeId }`.

### 1. `isometric_flow` (`IsometricFlowEngine.tsx`)
- **Best for:** Agent-Environment loops (RL/MDP), client-server-DB topologies, pipelines, state machines, TCP handshakes, compiler stages.
- **Visual:** 3D `IsoCube` nodes arranged across an isometric diamond stage, self-drawing curved/straight `IsoArrow` connectors, animated labeled packets hopping continuously along active edges, and live top-stage metric pills (`Hops`, `Latency`, `Reward`, `State`).

### 2. `isometric_memory` (`IsometricMemoryEngine.tsx`)
- **Best for:** Memory strips, arrays, pointers, linked lists, buffers, hash buckets, Q-tables, sequential step buffers.
- **Visual:** Contiguous row of extruded 3D memory cells with address labels underneath (`100`, `101`, `102`... or `t=0`, `t=1`, `t=2`), hatched value blocks dropping smoothly into target slots, dark variable pills (`x`, `p`, `head`) snapping above cells, and arched self-drawing pointer arrows jumping from address-holder to target cell.

### 3. `isometric_stack` (`IsometricStackEngine.tsx`)
- **Best for:** Layered theories, call stacks, neural network layers, OSI/TCP-IP stacks, Bellman recursion layers, OS privilege rings.
- **Visual:** Vertically stacked 3D isometric slabs (`gridZ: 0..4`). As steps advance, the active slab glides forward & lifts slightly while dim layers recede, accompanied by vertical data-flow arrows passing through the stack.

### 4. `isometric_compare` (`IsometricCompareEngine.tsx`)
- **Best for:** Side-by-side trade-offs & contrasts (e.g., *Episodic vs. Continuing Tasks*, *Model-Free vs. Model-Based*, *Stack vs. Heap*, *TCP vs. UDP*, *SQL vs. NoSQL*).
- **Visual:** Two raised isometric platforms (`group: "left"` and `group: "right"`) with a center `VS` badge. Nodes and flow arrows animate simultaneously on both platforms so students literally see *how* the two concepts differ in behavior (e.g., terminating terminal state on the left vs. continuous endless loop on the right!).

### 5. `math_intuition` (`MathIntuitionEngine.tsx`)
- **Best for:** Key equations & formulas (e.g., Bellman equation, Discounted Return $G_t = \sum \gamma^k R_{t+k+1}$, Gradient Descent $\theta \leftarrow \theta - \alpha \nabla J$, Bayes' Theorem, Loss functions).
- **Visual (Split Two-Part Interactive Canvas):**
  - **Top / Equation Anatomy Bar:** Renders the main formula via KaTeX (`MathBlock`) plus clickable color-coded **Symbol Chips** (e.g., `γ` Coral, `R_{t+1}` Mint, `G_t` Lavender). Clicking any symbol chip displays its plain-English intuition card AND highlights the linked 3D node/region on the plot below!
  - **Bottom / 2.5D Geometric Intuition Plot:** Deterministic animated SVG visualization driven by `mathSpec.plotType`:
    - `curve_descent` — Smooth isometric loss valley curve with an animated descending ball/marker stepping downhill.
    - `bar_weights` — 3D extruded isometric bars (e.g., exponentially decaying $\gamma^k$ discount weights or softmax probabilities) growing with spring physics.
    - `state_grid` — 2.5D isometric gridworld / matrix tiles lighting up with state values.
    - `tree_branches` — Backup diagram / probability tree with self-drawing branches and value pills.

### 6. `flashcard_deck` (`FlashcardDeckEngine.tsx`)
- **Best for:** Purely verbal definitions, axioms, exam rules, or theoretical distinctions that don't benefit from a 2.5D diagram.
- **Visual:** Tactile 3D-perspective flip card (`rotateY: 0 ↔ 180`, Warm Cream front + Butter Yellow back, `2px solid #18181B`, hard shadow), KaTeX math support, slide reference pill, click or `Space` to flip, plus **`Got It` (Sage Mint)** and **`Review Again` (Dusty Rose)** buttons with a live mastery progress bar and "Review Missed Cards Only" filter.

---

## 5. Lecture Workspace Layout (Tab 1: `1. Visual Lesson`)

Replaces the "Coming Soon" placeholder inside [src/app/lectures/[id]/page.tsx](/home/mohamedhady/coding/AI_eduaction/src/app/lectures/[id]/page.tsx) with a clean, responsive 3-zone *Algo Lab / System Design* layout:

```text
+---------------------------------------------------------------------------------+
| [Top Lecture Header & Studio Tabs: 1. Visual Lesson | ... | Extracted Slides]   |
+-------------------+---------------------------------+---------------------------+
| LEFT SIDEBAR      | CENTER 2.5D ISOMETRIC STAGE     | RIGHT STEP EXPLANATION    |
| (Collapsible)     |                                 |                           |
|                   |  [Live Metrics Pills]           | [BADGE: READ]  Step 2 / 4 |
| v 01 · Topic A    |                                 | Follow the pointer        |
|   ✓ 1.1 Module    |      (Persistent Animated       | Clear 1-2 sentence plain- |
|  >  1.2 Module    |       2.5D SVG Scene)           | English explanation...    |
|   □ 1.3 Cards     |                                 |                           |
|                   |  [Interactive Nodes / Packets]  | [COST / KEY IDEA Callout] |
| > 02 · Topic B    |                                 |                           |
|                   |  [Draw-to-Unlock Banner if any] | [Synced Dark Code/State]  |
| (Auto-hides to    |                                 |  > activeCodeLine glow    |
|  1 flat item if   |                                 |                           |
|  short PDF!)      |                                 | [Peek Original Slide PNG] |
+-------------------+---------------------------------+---------------------------+
| BOTTOM PLAYBACK BAR: [Play/Pause] [Replay R] [1x]  | [1] [2] [🔒3] [4] | [<][>] |
+---------------------------------------------------------------------------------+
```

### Keyboard Shortcuts & Mobile Ergonomics
- **Desktop Shortcuts** (ignored while typing inside an `<input>` / `<textarea>`):
  - `←` / `→` — Previous / Next step (respects locked checkpoints!)
  - `Space` — Toggle `Play` / `Pause` (or flip active card in `flashcard_deck`)
  - `R` — Replay current step animation from `0%`
- **Mobile (`< 1024px`):** Left Topic Folder Tree collapses into a tactile top drawer button (`Topics (1.2 · Module Name)`), the 2.5D stage stays full-width above the step card, and the playback bar remains thumb-friendly.
- **Peek Original Slide:** Clicking `Slide 14` on the right card opens a clean Neo-Brutalist slide preview popover showing the professor's actual R2 slide PNG rendered through `AlmySlideImage`, so students can always verify the visual intuition directly against their professor's real slide!

---

## 6. Draw-to-Unlock Checkpoints (`CheckpointOverlay.tsx`)

When a step has an unlocked `checkpoint`, the `Next` button displays a tactile padlock (`🔒 Check to Unlock`) and the checkpoint card appears smoothly beneath/beside the stage:
1. **`click_node` (Interactive Stage Pick):** Prompts e.g. *"Click the block that receives the next reward signal."* Clicking any 3D node on the SVG stage immediately submits that node ID — glowing Mint on pass or shaking gently in Dusty Rose with a concrete hint on miss!
2. **`multiple_choice`:** 3–4 crisp Neo-Brutalist choice cards (`A`, `B`, `C`, `D`) graded instantly.
3. **`short_answer`:** 1-line input box graded neutrally by our `checkpoint_grade_v2` AI grader (showing `AlmyInlineLoader` while checking).
4. **3-Attempt Safety Valve:** After 3 failed attempts, a Butter Yellow **`Show Solution & Continue`** button unlocks automatically so no student is ever stuck.
5. **3almny Reactions:** Passing triggers 3almny's **Cheering** pixel mood (`"Boom. You actually own this step now!"`); missing triggers **Gentle Hint** mood (never harsh red-X shaming).

---

## 7. Pre-Authored Demo Mode Blueprints (`src/lib/demo/demo-visual-lessons.ts`)

So hackathon judges and first-time visitors in Demo Mode can experience **all 6 engines + Draw-to-Unlock** with zero latency and zero sign-up:
- **`demo-cs201-pointers` (Memory & Pointers):** Uses `isometric_memory` + `isometric_compare` (Stack vs. Heap) + `flashcard_deck` + `click_node` checkpoint.
- **`demo-cs304-tcp` (TCP Handshake & Load Balancers):** Uses `isometric_flow` (animated SYN / SYN-ACK / ACK packets) + `isometric_stack` (TCP/IP layers) + `multiple_choice` checkpoint.
- **`demo-math210-gradient` (Gradient Descent & Loss Landscapes):** Uses `math_intuition` (clickable $\theta \leftarrow \theta - \alpha \nabla J(\theta)$ tokens + 2.5D valley descent curve) + `isometric_compare` (Small vs. Huge Learning Rate) + `flashcard_deck`.
