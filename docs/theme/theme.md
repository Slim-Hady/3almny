# 3almny — Theme, Brand Identity & UI/UX Guide

This document is the single source of truth for **3almny's** look, feel, mascot, and presentation style. Use these exact colors, fonts, and rules across both the **web app** and the **AI Educathon 2026 pitch deck**.

---

## 1. Theme Direction: "Tactile Study Studio"

3almny blends two complementary visual worlds into one unmistakable personality:

1. **Warm Isometric Editorial** *(inspired by System Design & Algo Lab)*: Warm cream paper, faint isometric diamond grid, clean 2.5D illustrated SVG diagrams, and calm 3-column reading comfort.
2. **Soft Neo-Brutalism + 8-Bit Companion** *(inspired by retro comic dialogs & pixel desktop buddies)*: Crisp dark ink outlines, zero-blur hard drop shadows, playful monospace speech bubbles, and an interactive pixel-art study buddy that makes hard uni lectures feel fun instead of stressful.

**Brand Voice:** Like a smart, funny older-sibling tutor—**simple English**, encouraging, slightly witty, zero robotic textbook jargon.

---

## 2. Color Palette (Web App & Pitch Slides)

Use the exact same hex codes in CSS tokens and presentation slides.

| Role | Color Name | Hex | Where to Use |
| :--- | :--- | :--- | :--- |
| **Background** | Warm Paper | `#FAF6EE` | Main app background, pitch slide canvas |
| **Card Surface** | Cream White | `#FFFDF8` | Cards, speech bubbles, modals, metric boxes |
| **Grid Lines** | Soft Sand | `#E8E0D0` | Subtle isometric diamond grid & quiet dividers |
| **Primary Ink** | Deep Charcoal | `#18181B` | Primary text, 2px borders, hard offset shadows |
| **Muted Ink** | Warm Slate | `#57534E` | Secondary captions, timestamps, inactive labels |
| **Primary Brand** | Terracotta Coral | `#E86F51` | Active nav, highlights, isometric hatching, `READ` / `COST` |
| **Action / Success** | Sage Mint | `#B8E0A8` | `Next` buttons, unlocked steps, passed checks (text `#18181B`) |
| **Buddy Highlight** | Butter Yellow | `#F4D37B` | Speech-bubble `YES` button, active stars, callout badges |
| **Alert / Problem** | Dusty Rose | `#F09AA0` | Speech-bubble `NO` button, `PROBLEM` tag, broken-state visuals |
| **Key Idea / Q&A** | Soft Lavender | `#DDD6FE` | `KEY IDEA` cards, Excalidraw Q&A Side-Note labels |
| **Reward / Streak** | Warm Ochre | `#E09A52` | 8-bit signs, Exam Readiness badges, XP tags |
| **Code / Dark Pill** | Chalkboard Slate | `#232326` | Pseudocode panels, dark diagram pills (`x`, `p`, `you`) |

---

## 3. Typography (Free Google Fonts)

| Usage | Font Family | Weight | Why |
| :--- | :--- | :--- | :--- |
| **Titles & Headings** | `Space Grotesk` | `600`, `700` | Bold, modern, friendly geometric personality |
| **Body & Explanations** | `Plus Jakarta Sans` | `400`, `500`, `600` | Clean and comfortable for reading study notes |
| **Buddy Bubbles, Badges, Labels & Code** | `JetBrains Mono` *(fallback: `Space Mono`)* | `500`, `700` | Exact crisp developer/retro speech-bubble look |
| **Excalidraw Board Notes** | `Virgil` *(Excalidraw built-in)* | Regular | Natural handwritten pen-and-paper tutor feel |

---

## 4. Box & Component Style (Soft Neo-Brutalism)

Keep the workspace **calm where students read** and **punchy where students interact**:

- **Interactive Elements (Buttons, Speech Bubbles, Active Badges, Checkpoints):**
  - **Border:** `2px solid #18181B`
  - **Shadow:** Hard zero-blur offset — `3px 3px 0px #18181B` (`2px 2px 0px #18181B` for small pills)
  - **Press Effect:** On click, shift `translate(2px, 2px)` and drop shadow to `1px 1px 0px #18181B` so every click feels physical and fun.
- **Corner Radii:**
  - **8-Bit Speech Bubbles & Dialog Buttons:** Sharp `2px` corners + comic tail pointing down to the mascot.
  - **Workspace Panels & Isometric Canvas:** Soft `12px` corners with quieter `1.5px solid #D8CFC0` borders so long study sessions stay easy on the eyes.
  - **Tags & Diagram Labels:** Pill `999px` or crisp `6px`.
- **Isometric Stage Background:** `#FAF6EE` Warm Paper with a faint `#E8E0D0` isometric diamond grid (`30°` angles) and subtle radial fade near the edges.

---

## 5. Mascot & Brand Icon — Meet "3almny"

### Logo & App Icon
- **Favicon / App Icon:** A crisp **8-bit pixel-art portrait of 3almny** (or an isometric coral-and-cream 3D cube with dark ink outline) inside a `#F4D37B` Butter Yellow Neo-Brutalist square with a `2px` black border.
- **Wordmark:** `[Icon] 3almny` in bold `Space Grotesk`, with an optional tiny `JetBrains Mono` pill tag (`BETA` or `STUDY STUDIO`).

### The 8-Bit Study Buddy ("3almny")
A small pixel-art tutor character (round glasses, dark hoodie, tiny glowing stylus/chalk) living in the bottom corner of the screen. Students can click ("boop") him or hide/minimize him anytime with one click.

**7 Core Pixel States:**
1. **Idle / Walk:** Gently paces along the bottom edge while you read.
2. **Explaining:** Holds a tiny pointer during **Live Tutor** or **Visual Lesson** steps.
3. **Listening:** Tiny mic wave icon when recording voice notes in **Guided Check** / **Teach It Back**.
4. **Thinking:** Little animated dots while AI checks your sketch or builds your lesson.
5. **Cheering:** Arms raised with a tiny `#E09A52` sign (e.g., `NAILED IT!` / `EXAM READY`) when you pass a checkpoint.
6. **Gentle Hint:** Tilted head with a warm smile when correcting a mistake—never harsh or red-X shaming.
7. **Break / Coffee Check:** Playful wellness nudge during long cram sessions.

**Signature Neo-Brutalist Speech Bubbles (Fun Without Distracting):**
- **Booped by user:** `"Boop received. Back to Slide 6?"`
- **Idle on a dense slide (> 90s):** `"Slide 14 looking scary? Want a simple drawing?"` → `[YES]` (Butter Yellow) / `[I'M GOOD]` (Dusty Rose)
- **Passed a Guided Check / Draw-to-Unlock:** `"Boom. You actually own this concept now."`
- **30-min late-night study check:** `"Have you eaten something that isn't coffee?"` → `[YES]` / `[NO]` → *(if NO)* `"Coffee is a bean. Beans are food. Fine."`

### Unified 3almny Pixel Loading System (All Surfaces)
Every loading state across the app—full pages, panels, modal pop-ups, slide images, status badges, and buttons—shares the **exact same 3almny 8-bit pixel sprite (`AlmyPixelSprite`), bob/hop motion (`animate-almy-bob` / `animate-pixel-hop`), and cascading pixel block wave (`animate-pixel-wave`)**. **Only the friendly sentence (`title` / `sentence` / `messages`) changes** for each context.

Use the canonical components from `src/components/mascot/AlmyPixelLoader.tsx`:

| Surface | Component | Visual & Animation | What Changes |
| :--- | :--- | :--- | :--- |
| **Page / Section / Workspace** | `AlmyPixelDeskLoader` | Interactive pixel study desk diorama + bobbing 3almny (tap to hop) + 8 cascading color pixel blocks | `title` + `sentence` (or rotating `messages`) |
| **Pop-up / Modal Overlay** | `AlmyLoadingModal` | Translucent warm backdrop + centered `AlmyPixelDeskLoader` (`role="dialog" aria-modal="true"`) | `open`, `title`, `sentence` (or `messages`) |
| **Confirm Pop-up** | `AlmyConfirmModal` | Warm Neo-Brutalist confirmation modal with bobbing 3almny badge, friendly copy, and tactile confirm/cancel buttons | `title`, `description`, `confirmLabel` |
| **Slide / Media Image** | `AlmySlideImage` | Warm cream frame + scanning glow + bobbing 3almny tile + 4 cascading blocks until image loads | `loadingSentence` (default: `"Sketching Slide N..."`) |
| **Inline Button / Status Pill** | `AlmyInlineLoader` | Bobbing mini `AlmyPixelSprite` + 3 cascading pixel dots (`size`: `"xs" \| "sm" \| "md"`) | `sentence` (e.g., `"Signing you in..."`, `"Preparing 4/20"`) |

**Copy & Consistency Rules:**
1. **Same icon and animation everywhere:** Reuse `AlmyPixelLoader` variants for every loading indicator across pages, pop-ups, and buttons instead of generic spinners or blank skeleton boxes.
2. **Simple student-friendly sentences:** Keep loading copy warm and non-technical (e.g., `"Opening your lecture..."`, `"Preparing your slides..."`, `"Building your visual lesson..."` — keep infrastructure/AI internals out of UI text).
3. **Interactive even while waiting:** Clicking/tapping 3almny inside `AlmyPixelDeskLoader`, `AlmyLoadingModal`, or `AlmySlideImage` triggers a playful hop + quip so slow connections feel alive.

### 3almny Pixel Live Presenter & Creative Pop-Ups on Excalidraw ("Video Explain" Stage)
Because **Excalidraw Live Tutor** runs as a real-time interactive playback engine over the live `@excalidraw/excalidraw` canvas (not a static video), **3almny Pixel lives right on the whiteboard stage** (`$0` extra AI tokens) so students feel a lively, expressive tutor is drawing, talking, and reacting to them even while just watching:

- **Stage Presence (`AlmyLiveTutorOverlay`):** A compact, collapsible Neo-Brutalist presenter dock anchored on the stage (bottom-left above the YouTube `CC` bar) featuring the animated 8-bit **3almny** sprite on a mini chalk ledge holding a glowing coral stylus, with a live status pill (`EXPLAINING · 02`, `POP CHECK!`, `LISTENING`, `CHECKING SKETCH`, `EXAM READY!`).
- **Real-Time Speech, Chalk-Sparkle & Mood Sync (`$0` local animation):**
  - Syncs expressive talking/chalk-bob motion to Web Speech TTS `onboundary` word beats (or silent `CC` timer ticks when muted) and triggers a tiny pixel chalk-dust sparkle whenever a new diagram element lands on the board.
  - Holds up a mini `#F4D37B` **`EXAM GOLD ★`** pixel sign whenever a dark chalkboard formula/key theorem draws.
  - Shifts smoothly across moods: `explaining` → `pop_quiz` (`!` pixel alert) → `listening` (animated pixel mic equalizer) → `thinking` (cascading pixel dots) → `cheering` (pixel confetti burst + `#E09A52` `EXAM READY!` sign on score ≥ 70) → `hint` (gentle head-tilt smile on score < 70).
- **Creative 8-Bit RPG/Comic Pop-Up Windows (`AlmyTutorPopup`):**
  - **Mid-Explanation Brain-Check Pop-Up:** At key turning points between topics, 3almny hops up with a pixel `!` badge and opens a tactile Neo-Brutalist **Retro Comic Dialog Window** right over the stage (sharp `2px` border, hard `4px 4px 0px #18181B` shadow, comic tail pointing to 3almny, typewriter question text, and instant 1-tap reaction chips: `[A]` / `[B]` quick intuition check, `💡 Got it — keep going!`, `🔁 Replay this part`, or `🎤 Wait, ask 3almny`).
  - **Hand-Raise "Pause & Ask" Pop-Up:** Clicking/booping 3almny (or pressing `Space` / `Ask 3almny`) pauses narration, flashes a pixel lightbulb, and opens a lively **Ask 3almny Dialog** (Mic `Hold to Speak` with animated pixel wave + quick type box). When answered, 3almny pans to the right margin, drops a lavender `Q&A · Topic 0N` sticky card with a dashed arrow back to the concept, and offers `▶ Resume Lesson`.
  - **Playful, Never Annoying:** Every pop-up has a 1-click skip/dismiss, speed toggle (`0.75× / 1× / 1.25×`), and `Quiet / Minimize` toggle so students stay 100% in control.
- **Super-Organized 3-Column Excalidraw Whiteboard Grid (Warm Paper `#FAF6EE`):**
  - **Column 1 — Left Chapter Index Spine (`x: 0..140`):** Numbered vertical topic pills (`01`, `02`, `03`...) + slide tags linked by a clean vertical rail so zooming out reveals a crystal-clear lecture roadmap.
  - **Column 2 — Main Teaching Lane (`x: 180..1360`, fixed `1180px` width):** Each topic lives inside a clean, generously padded Topic Section Container (`72px` inner padding, `220px` vertical gap between topics, `≥ 96px` horizontal / `72px` vertical node spacing), max `5–6` main shapes, `<30%` boxed text (free-floating `Virgil` annotations), dark `#232326` formula/code blocks, and a bottom **Key Takeaway Strip**.
  - **Column 3 — Dedicated Right Margin Q&A Lane (`x: 1480..1920`):** Strictly reserved for lavender `Q&A · Topic 0N` cards (`+120px` clear gutter right of the main lane, stacked cleanly with `40px` gaps + dashed lavender connector arrows)—never overlapping or cluttering the main board.

---

## 6. Isometric 2.5D Animation & Step-by-Step Motion Rules

The Visual Lesson is **never a static picture**. Every visualizable concept must behave like a living, step-by-step interactive animation matching the motion quality of **Algo Lab** (`https://byte-sized-algorithms.vercel.app/#/memory/2`) and **System Design** (`https://designed-to-scale.vercel.app/`):

- **Progressive Build Across Steps (One Scene, Morphing State):**
  - Moving from Step 1 → Step 2 → Step 3 **animates the same isometric scene forward** instead of swapping unrelated flat images (e.g., Step 1 empty memory strip → Step 2 cube `42` drops smoothly into slot `102` and pill `x` pops in → Step 3 cube `102` drops into slot `105` → Step 4 pointer arrow draws itself from `p` to `x` and `value at p → 42` springs up).
- **Spacious, Zero-Overlap 2.5D Clarity:**
  - Render on a `960×600` stage with large bold primitives (`cubeSize: 54–70px`), deterministic node repulsion (`relaxIsoPositions`), a 12-position collision-free callout solver (`resolveCalloutPlacements`), diamond-perimeter trimmed arrows, Unicode math formatting (`Sₜ₊₁`, `γ`, `→`), and a 1-click **`Expand Stage / Split View`** button.
- **Continuous Micro-Motion Inside Every Step:**
  - **Packets & Hops:** Request/response/handshake dots visibly travel along isometric paths (`stroke-dashoffset` / path motion) with live metric counters updating as each hop lands.
  - **Block Drops & Lifts:** New 3D cubes drop into slots with spring easing; active theory layers smoothly slide out/lift up while inactive layers dim.
  - **Callout & Code Sync:** As each animation beat plays, the matching line in the right-hand pseudocode / state table highlights in sync.
- **Full Playback Controls:** Every visual lesson includes working **`Play` / `Pause`**, **`Replay` (`R`)**, and a bottom horizontal **`IN THIS LESSON` step timeline** (`←` / `→` keyboard navigation).
- **Left Collapsible Topic Folder Sidebar *(Algo Lab / System Design Style)*:**
  - When a lecture contains multiple topics, a clean left sidebar renders collapsible **Topic Folders** (`📁 01 · Topic Name`) containing nested sub-topics/steps (`↳ 1.1`, `↳ 1.2`) in `JetBrains Mono` / `Plus Jakarta Sans` so students see the full lecture map at a glance.
  - When a lecture is short (1 topic or 1 slide), the sidebar gracefully simplifies to a single flat lesson item instead of forcing empty folders.
- **Visualize First, Interactive Flashcards Second, Zero Logistics:**
  - **Never include course overview, grading policy, office hours, or "Thank You" slides** inside the Visual Lesson.
  - Visualize as many study concepts as possible with the 5 animated 2.5D engines. For genuinely plain verbal definitions/facts that do not need a diagram, render a tactile **Interactive Flip Flashcard Deck** (Warm Cream & Butter Yellow Neo-Brutalist cards, click/`Space` to flip Front Question → Back Simple-English Answer + `Got It` / `Review Again`) so even text-only concepts stay active recall.
- **Real Engine Requirements (No Fake Substitutes in Production):**
  - **PDF Ingestion:** Real PDF upload + actual slide rendering/cropping so Summary injects genuine professor slide images.
  - **Excalidraw:** Real embedded **Excalidraw** component/API (not a rough custom canvas).

---

## 7. UI/UX Principles

1. **One Clean Workspace, 5 Tabs:** Top navigation switches smoothly between `1. Visual Lesson`, `2. Excalidraw Tutor` (`2.1 Live Tutor` / `2.2 Guided Check` / `2.3 Teach It Back`), `3. Summary`, `4. Cheat Sheet`, and `5. Slide Chatbot`.
2. **Never Crowd the Canvas:** Isometric scenes display **3–6 clean 3D elements** with short 1–3 word pill labels; explanations live in the right-hand micro-step card, while topic navigation lives in the collapsible left folder sidebar.
3. **Zero-Friction Active Recall:** Mic button (`Hold to Speak`) drops spoken words directly onto Excalidraw as clean notes so students don't fight formatting while thinking.
4. **Keyboard-Friendly Flow:** `Left` / `Right` navigate steps, `Space` plays/pauses (or flips flashcards), `R` replays animations, `S` toggles the Split-Screen Slide Chatbot.
5. **Playful, Never Annoying:** Every buddy pop-up auto-dismisses softly and includes a quiet mute/hide toggle in the corner.

---

## 8. Pitch Presentation Deck Rules (AI Educathon 2026)

Match the presentation slides directly to the web app so judges immediately recognize **3almny's** brand before the live demo even starts:

- **Slide Background:** `#FAF6EE` Warm Paper with a faint `#E8E0D0` isometric diamond grid watermark.
- **Titles:** `Space Grotesk` Bold in `#18181B` with one key word highlighted in `#E86F51` Coral or boxed in `#F4D37B` Butter Yellow.
- **Data & Research Callouts:** Sharp Neo-Brutalist cream cards (`2px solid #18181B`, `4px 4px 0px #18181B` shadow) with `JetBrains Mono` labels (e.g., `SCHROEDER ET AL., 2018` · `g = 0.72 vs. 0.43`).
- **Mascot Touch:** Place **3almny** (8-bit buddy) in the bottom-right corner of 3–4 key slides with a punchy speech bubble summarizing the takeaway (e.g., on the Problem slide: `"80 slides. 1 exam. Zero sleep."`; on the Demo slide: `"Let's go! Move your mouse!"`).
