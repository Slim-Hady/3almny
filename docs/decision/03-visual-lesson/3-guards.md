# FR-3: Isometric 2.5D Visual Lesson — Guards & Edge Cases

## 1. Input Guards
- **Per-PDF Isolation:** Rejects any mixed `pdfId` slide list.
- **Pre-Filter Logistics:** Strips slides already tagged `slideCategory === "logistics"` or `isBlank === true` before sending to the LLM (saves tokens!).
- **Long-Lecture Chunking:** Lectures > 45 study slides are split into sequential chapter batches and stitched into `folders[]` so JSON never truncates mid-object.

## 2. Output & Graph Integrity Guards (Zod + Custom Validator)
- **Strict Enum Guard:** `visualType` must be one of the 5 isometric templates or `flashcard_deck`.
- **Zero-Broken-SVG Graph Guard:** Programmatically verify every `arrow.from`, `arrow.to`, and `packet.pathId` references an existing `node.id` in that step (auto-strips invalid orphan arrows instead of crashing SVG render).
- **Canvas Anti-Clutter Guard:** Hard cap at **6 nodes** per scene and **28 chars** per node label.
- **Logistics Regex Backup Guard:** Strips any module whose title accidentally matches `/^(course overview|grading|syllabus|office hours|thank you)$/i`.
- **Valid `slideNumbers` Guard:** Clamps every cited slide to `1..totalSlides`.

## 3. Edge Cases Handled
| Edge Case | Guard Behavior |
| :--- | :--- |
| **1-Slide or Single-Topic PDF** | Sets `isFlatSingleModule: true` → left sidebar renders 1 clean flat item instead of an awkward 1-item folder. |
| **All-Logistics / Syllabus-Only PDF** | Returns `hasStudyContent: false` → UI displays a friendly **3almny** message suggesting Summary or Slide Chat instead of crashing. |
| **Purely Theoretical / Law / History PDF** | Routes non-visual concepts to `flashcard_deck` so student still gets active recall flip cards. |
| **1 Malformed Module Inside a 10-Module Deck** | Auto-retry once with exact Zod error; if still broken, downgrade **only that 1 module** to `flashcard_deck` while the other 9 animated modules play cleanly! |
| **Student stuck on Draw-to-Unlock (3 failed tries)** | Software unlocks a **"Show Solution & Continue"** button after 3 attempts so the student is never permanently trapped. |
