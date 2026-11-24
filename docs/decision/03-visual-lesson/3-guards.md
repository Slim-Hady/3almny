# FR-3: Isometric 2.5D Visual Lesson — Guards

## Input Guards
- **Per-PDF Isolation:** Only slides belonging to a single `pdfId` enter the prompt.
- **Batch Size Guard:** Lectures > 40 slides are split by topic chapters into safe chunks so JSON never hits token truncation.
- **Anti-Injection:** Slide text is wrapped in `<lecture_slides>` tags treated strictly as data.

## Output Guards
- **Strict Zod Schema (`VisualLessonBlueprintSchema`):**
  - `visualType` must be one of the 6 allowed enum values.
  - Every `arrow.from` / `arrow.to` and `packet.pathId` must reference an existing `node.id` (prevents broken SVG paths!).
  - Max **6 nodes** per scene (prevents visual clutter on small laptop screens).
  - Step count bounded (`1–8` steps per module).
- **Auto-Retry + Clean Fallback:** If Zod fails, retry once with the exact error. If still invalid for one slide, downgrade *only that slide* to `clean_reference` so the lesson still plays cleanly.
