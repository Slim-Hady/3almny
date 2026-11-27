import {
  VISUAL_LESSON_LIMITS,
  VISUAL_LESSON_SCHEMA_VERSION,
  type FlashcardItem,
  type VisualFolder,
  type VisualLessonBlueprint,
  type VisualModule,
  type VisualNode,
} from "@/lib/visual-lesson/types";

export interface RawLectureSlideInput {
  lectureId: string;
  slideNumber: number;
  rawText: string;
  slideCategory: "study_content" | "logistics" | string;
  isBlank: boolean;
  isIncrementalReveal: boolean;
  equationsLatex: unknown;
  tablesMarkdown: unknown;
  diagramDescription: string;
}

export interface PreparedStudySlide {
  slideNumbers: number[];
  rawText: string;
  equationsLatex: string[];
  tablesMarkdown: string[];
  diagramDescription: string;
}

export interface PrepareStudySlidesResult {
  mergedSlides: PreparedStudySlide[];
  skippedLogisticsCount: number;
}

export interface GuardResult {
  blueprint: VisualLessonBlueprint;
  violations: string[];
}

export interface StepOrCardGuardResult extends GuardResult {
  brokenModuleIds: string[];
}

const LOGISTICS_TITLE_REGEX =
  /^(grading|grading policy|syllabus|office hours|attendance|attendance policy|thank you|q&a|references|bibliography|logistics|course logistics|reading list|homework policy|administrivia)$/i;

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        out.push(trimmed);
      }
    }
  }
  return out;
}

function dedupeStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

function mergeDistinctText(baseText: string, nextText: string): string {
  const base = baseText.trim();
  const next = nextText.trim();
  if (!next) return base;
  if (!base) return next;
  if (next.includes(base)) return next;
  if (base.includes(next)) return base;

  const baseLines = new Set(
    base
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  );
  const newLines = next
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !baseLines.has(line));

  if (newLines.length === 0) return base;
  return `${base}\n${newLines.join("\n")}`;
}

function cloneBlueprint(blueprint: VisualLessonBlueprint): VisualLessonBlueprint {
  return structuredClone(blueprint);
}

function truncateText(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  if (maxLen <= 1) return trimmed.slice(0, maxLen);
  return `${trimmed.slice(0, maxLen - 1).trimEnd()}…`;
}

function clampInt(value: number, min: number, max: number): number {
  const rounded = Math.round(value);
  if (!Number.isFinite(rounded)) return min;
  return Math.max(min, Math.min(max, rounded));
}

function normalizeTitleForLogisticsCheck(title: string): string {
  return title
    .trim()
    .replace(/^\d+\s*[·.:–-]\s*/, "")
    .trim();
}

function stripLatexDelimiters(raw: string): { cleaned: string; changed: boolean } {
  const trimmed = raw.trim();
  let cleaned = trimmed;

  if (cleaned.startsWith("$$") && cleaned.endsWith("$$") && cleaned.length >= 4) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith("$") &&
    cleaned.endsWith("$") &&
    cleaned.length >= 2
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  } else {
    cleaned = cleaned.replace(/^\$+|\$+$/g, "").trim();
  }

  return {
    cleaned: cleaned || trimmed,
    changed: cleaned !== trimmed,
  };
}

/**
 * Input Pre-Filter (Just-in-Time Context):
 * - Enforces strict per-PDF isolation (`slide.lectureId === lectureId`).
 * - Drops all `logistics` and `isBlank` slides (tracks `skippedLogisticsCount`).
 * - Merges adjacent `isIncrementalReveal === true` slides into one study block.
 */
export function prepareStudySlides(
  lectureId: string,
  slides: RawLectureSlideInput[]
): PrepareStudySlidesResult {
  for (const slide of slides) {
    if (slide.lectureId !== lectureId) {
      throw new Error(
        `Per-PDF isolation violation: slide ${slide.slideNumber} belongs to lecture "${slide.lectureId}", expected "${lectureId}".`
      );
    }
  }

  const sorted = [...slides].sort((a, b) => a.slideNumber - b.slideNumber);
  const mergedSlides: PreparedStudySlide[] = [];
  let skippedLogisticsCount = 0;

  for (const slide of sorted) {
    if (slide.slideCategory === "logistics" || slide.isBlank) {
      skippedLogisticsCount++;
      continue;
    }

    const equations = toStringArray(slide.equationsLatex);
    const tables = toStringArray(slide.tablesMarkdown);
    const rawText = (slide.rawText ?? "").trim();
    const diagramDescription = (slide.diagramDescription ?? "").trim();

    if (
      !rawText &&
      equations.length === 0 &&
      tables.length === 0 &&
      !diagramDescription
    ) {
      skippedLogisticsCount++;
      continue;
    }

    const previous = mergedSlides[mergedSlides.length - 1];
    if (slide.isIncrementalReveal && previous) {
      if (!previous.slideNumbers.includes(slide.slideNumber)) {
        previous.slideNumbers.push(slide.slideNumber);
      }
      previous.rawText = mergeDistinctText(previous.rawText, rawText);
      previous.equationsLatex = dedupeStrings([
        ...previous.equationsLatex,
        ...equations,
      ]);
      previous.tablesMarkdown = dedupeStrings([
        ...previous.tablesMarkdown,
        ...tables,
      ]);
      previous.diagramDescription = mergeDistinctText(
        previous.diagramDescription,
        diagramDescription
      );
      continue;
    }

    mergedSlides.push({
      slideNumbers: [slide.slideNumber],
      rawText,
      equationsLatex: dedupeStrings(equations),
      tablesMarkdown: dedupeStrings(tables),
      diagramDescription,
    });
  }

  return { mergedSlides, skippedLogisticsCount };
}

function looksLikeSectionHeading(slide: PreparedStudySlide): boolean {
  const firstLine = slide.rawText.split(/\r?\n/)[0]?.trim() ?? "";
  if (!firstLine) return false;
  if (/^(part|section|chapter|topic|example|algorithm|\d+\.)\b/i.test(firstLine)) {
    return true;
  }
  const lines = slide.rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length <= 2 && firstLine.length <= 65;
}

/**
 * Splits study slides into sequential chapter chunks when a lecture exceeds
 * `CHUNK_STUDY_SLIDE_THRESHOLD` (35), aiming for `CHUNK_TARGET_SLIDES` (~25)
 * per chunk and preferring natural heading boundaries.
 */
export function chunkStudySlides(
  mergedSlides: PreparedStudySlide[]
): PreparedStudySlide[][] {
  if (mergedSlides.length <= VISUAL_LESSON_LIMITS.CHUNK_STUDY_SLIDE_THRESHOLD) {
    return [mergedSlides];
  }

  const target = VISUAL_LESSON_LIMITS.CHUNK_TARGET_SLIDES;
  const chunks: PreparedStudySlide[][] = [];
  let cursor = 0;

  while (cursor < mergedSlides.length) {
    const remaining = mergedSlides.length - cursor;
    if (remaining <= VISUAL_LESSON_LIMITS.CHUNK_STUDY_SLIDE_THRESHOLD) {
      chunks.push(mergedSlides.slice(cursor));
      break;
    }

    let splitAt = cursor + target;
    const minSplit = Math.max(cursor + 16, splitAt - 4);
    const maxSplit = Math.min(mergedSlides.length - 10, splitAt + 4);

    for (let idx = splitAt; idx >= minSplit; idx--) {
      if (looksLikeSectionHeading(mergedSlides[idx])) {
        splitAt = idx;
        break;
      }
    }

    if (splitAt === cursor + target) {
      for (let idx = splitAt + 1; idx <= maxSplit; idx++) {
        if (looksLikeSectionHeading(mergedSlides[idx])) {
          splitAt = idx;
          break;
        }
      }
    }

    chunks.push(mergedSlides.slice(cursor, splitAt));
    cursor = splitAt;
  }

  return chunks;
}

/**
 * Guard #1: `validateSvgGraphLinks`
 * Verifies every arrow.from/to, packet.arrowId, callout.targetNodeId,
 * click_node checkpoint.targetNodeId, and mathSpec.tokens[].linkedNodeId.
 */
export function validateSvgGraphLinks(
  input: VisualLessonBlueprint
): GuardResult {
  const blueprint = cloneBlueprint(input);
  const violations: string[] = [];

  for (let fIdx = 0; fIdx < blueprint.folders.length; fIdx++) {
    const folder = blueprint.folders[fIdx];
    for (let mIdx = 0; mIdx < folder.modules.length; mIdx++) {
      const mod = folder.modules[mIdx];
      for (let sIdx = 0; sIdx < mod.steps.length; sIdx++) {
        const step = mod.steps[sIdx];
        const basePath = `folders[${fIdx}].modules[${mIdx}].steps[${sIdx}]`;
        const scene = step.sceneState;
        const validNodeIds = new Set(scene.nodes.map((n) => n.id));
        const validNodeList = JSON.stringify(Array.from(validNodeIds));

        const keptArrows = [];
        for (let aIdx = 0; aIdx < scene.arrows.length; aIdx++) {
          const arrow = scene.arrows[aIdx];
          let broken = false;

          if (!validNodeIds.has(arrow.from)) {
            broken = true;
            violations.push(
              `[${basePath}.sceneState.arrows[${aIdx}]] arrow "${arrow.id}" has from="${arrow.from}", which is missing. Valid node IDs in this step: ${validNodeList}. Update arrow.from or add node "${arrow.from}".`
            );
          }

          if (!validNodeIds.has(arrow.to)) {
            broken = true;
            violations.push(
              `[${basePath}.sceneState.arrows[${aIdx}]] arrow "${arrow.id}" has to="${arrow.to}", which is missing. Valid node IDs in this step: ${validNodeList}. Update arrow.to or add node "${arrow.to}".`
            );
          }

          if (arrow.from === arrow.to && arrow.curved !== true) {
            broken = true;
            violations.push(
              `[${basePath}.sceneState.arrows[${aIdx}]] arrow "${arrow.id}" is a self-loop (${arrow.from} -> ${arrow.to}) without curved: true. Point to a distinct node or set curved: true.`
            );
          }

          if (!broken) {
            keptArrows.push(arrow);
          }
        }
        scene.arrows = keptArrows;

        const validArrowIds = new Set(scene.arrows.map((a) => a.id));
        const validArrowList = JSON.stringify(Array.from(validArrowIds));

        const keptPackets = [];
        for (let pIdx = 0; pIdx < scene.packets.length; pIdx++) {
          const packet = scene.packets[pIdx];
          if (!validArrowIds.has(packet.arrowId)) {
            violations.push(
              `[${basePath}.sceneState.packets[${pIdx}]] packet "${packet.id}" references arrowId="${packet.arrowId}", which is missing. Valid arrow IDs in this step: ${validArrowList}.`
            );
          } else {
            keptPackets.push(packet);
          }
        }
        scene.packets = keptPackets;

        const keptCallouts = [];
        for (let cIdx = 0; cIdx < scene.callouts.length; cIdx++) {
          const callout = scene.callouts[cIdx];
          if (!validNodeIds.has(callout.targetNodeId)) {
            violations.push(
              `[${basePath}.sceneState.callouts[${cIdx}]] callout targets "${callout.targetNodeId}", which is missing. Valid node IDs: ${validNodeList}.`
            );
          } else {
            keptCallouts.push(callout);
          }
        }
        scene.callouts = keptCallouts;

        if (scene.mathSpec) {
          for (let tIdx = 0; tIdx < scene.mathSpec.tokens.length; tIdx++) {
            const token = scene.mathSpec.tokens[tIdx];
            if (token.linkedNodeId && !validNodeIds.has(token.linkedNodeId)) {
              violations.push(
                `[${basePath}.sceneState.mathSpec.tokens[${tIdx}]] linkedNodeId="${token.linkedNodeId}" is missing from sceneState.nodes. Valid node IDs: ${validNodeList}.`
              );
              delete token.linkedNodeId;
            }
          }
        }

        if (step.checkpoint && step.checkpoint.kind === "click_node") {
          const targetId = step.checkpoint.targetNodeId;
          if (!targetId || !validNodeIds.has(targetId)) {
            violations.push(
              `[${basePath}.checkpoint] kind="click_node" targets "${targetId ?? ""}", which is not in nodes[]. Valid IDs: ${validNodeList}.`
            );
            step.checkpoint = null;
          }
        }
      }
    }
  }

  return { blueprint, violations };
}

function findNearestFreeSlot(
  node: VisualNode,
  occupied: Set<string>,
  isCompareEngine: boolean
): { gridX: number; gridY: number; gridZ: number } {
  const startX = clampInt(
    node.gridX,
    VISUAL_LESSON_LIMITS.GRID_X_MIN,
    VISUAL_LESSON_LIMITS.GRID_X_MAX
  );
  const startY = clampInt(
    node.gridY,
    VISUAL_LESSON_LIMITS.GRID_Y_MIN,
    VISUAL_LESSON_LIMITS.GRID_Y_MAX
  );
  const startZ = clampInt(
    node.gridZ ?? 0,
    VISUAL_LESSON_LIMITS.GRID_Z_MIN,
    VISUAL_LESSON_LIMITS.GRID_Z_MAX
  );

  let minX: number = VISUAL_LESSON_LIMITS.GRID_X_MIN;
  let maxX: number = VISUAL_LESSON_LIMITS.GRID_X_MAX;
  if (isCompareEngine && node.group === "left") {
    minX = 0;
    maxX = 1;
  } else if (isCompareEngine && node.group === "right") {
    minX = 3;
    maxX = 4;
  }

  let best: { gridX: number; gridY: number; gridZ: number; dist: number } | null =
    null;

  for (let z = VISUAL_LESSON_LIMITS.GRID_Z_MIN; z <= VISUAL_LESSON_LIMITS.GRID_Z_MAX; z++) {
    for (let x = minX; x <= maxX; x++) {
      for (
        let y = VISUAL_LESSON_LIMITS.GRID_Y_MIN;
        y <= VISUAL_LESSON_LIMITS.GRID_Y_MAX;
        y++
      ) {
        const key = `${x},${y},${z}`;
        if (occupied.has(key)) continue;
        // Prefer staying on same z-plane before elevating
        const dist =
          Math.abs(x - startX) +
          Math.abs(y - startY) +
          Math.abs(z - startZ) * 3;
        if (!best || dist < best.dist) {
          best = { gridX: x, gridY: y, gridZ: z, dist };
        }
      }
    }
  }

  if (best) {
    return { gridX: best.gridX, gridY: best.gridY, gridZ: best.gridZ };
  }

  // Fallback across the full grid if restricted half was completely full
  for (let z = VISUAL_LESSON_LIMITS.GRID_Z_MIN; z <= VISUAL_LESSON_LIMITS.GRID_Z_MAX; z++) {
    for (let x = VISUAL_LESSON_LIMITS.GRID_X_MIN; x <= VISUAL_LESSON_LIMITS.GRID_X_MAX; x++) {
      for (let y = VISUAL_LESSON_LIMITS.GRID_Y_MIN; y <= VISUAL_LESSON_LIMITS.GRID_Y_MAX; y++) {
        const key = `${x},${y},${z}`;
        if (!occupied.has(key)) {
          return { gridX: x, gridY: y, gridZ: z };
        }
      }
    }
  }

  return { gridX: startX, gridY: startY, gridZ: startZ };
}

/**
 * Guard #2: `enforceNoNodeCollisions`
 * Detects duplicate `(gridX, gridY, gridZ ?? 0)` coordinates within any step
 * and deterministically nudges colliding nodes to the nearest free slot.
 */
export function enforceNoNodeCollisions(
  input: VisualLessonBlueprint
): GuardResult {
  const blueprint = cloneBlueprint(input);
  const violations: string[] = [];

  for (let fIdx = 0; fIdx < blueprint.folders.length; fIdx++) {
    const folder = blueprint.folders[fIdx];
    for (let mIdx = 0; mIdx < folder.modules.length; mIdx++) {
      const mod = folder.modules[mIdx];
      const isCompare = mod.visualType === "isometric_compare";

      for (let sIdx = 0; sIdx < mod.steps.length; sIdx++) {
        const step = mod.steps[sIdx];
        const basePath = `folders[${fIdx}].modules[${mIdx}].steps[${sIdx}].sceneState.nodes`;
        const occupied = new Map<string, string>();
        const occupiedKeys = new Set<string>();

        for (const node of step.sceneState.nodes) {
          const x = clampInt(
            node.gridX,
            VISUAL_LESSON_LIMITS.GRID_X_MIN,
            VISUAL_LESSON_LIMITS.GRID_X_MAX
          );
          const y = clampInt(
            node.gridY,
            VISUAL_LESSON_LIMITS.GRID_Y_MIN,
            VISUAL_LESSON_LIMITS.GRID_Y_MAX
          );
          const z = clampInt(
            node.gridZ ?? 0,
            VISUAL_LESSON_LIMITS.GRID_Z_MIN,
            VISUAL_LESSON_LIMITS.GRID_Z_MAX
          );

          const key = `${x},${y},${z}`;
          const existingId = occupied.get(key);

          if (existingId !== undefined) {
            const freeSlot = findNearestFreeSlot(node, occupiedKeys, isCompare);
            violations.push(
              `[${basePath}] Nodes "${existingId}" and "${node.id}" both occupy (gridX=${x}, gridY=${y}, gridZ=${z}). Move "${node.id}" to a free slot (e.g. gridX=${freeSlot.gridX}, gridY=${freeSlot.gridY}, gridZ=${freeSlot.gridZ}).`
            );
            node.gridX = freeSlot.gridX;
            node.gridY = freeSlot.gridY;
            node.gridZ = freeSlot.gridZ;
            const newKey = `${freeSlot.gridX},${freeSlot.gridY},${freeSlot.gridZ}`;
            occupied.set(newKey, node.id);
            occupiedKeys.add(newKey);
          } else {
            node.gridX = x;
            node.gridY = y;
            if (node.gridZ !== undefined) {
              node.gridZ = z;
            }
            occupied.set(key, node.id);
            occupiedKeys.add(key);
          }
        }
      }
    }
  }

  return { blueprint, violations };
}

/**
 * Guard #3: `enforceCanvasClutterCap`
 * Enforces max 6 nodes/step, <= 28-char node labels, coordinate bounds
 * (gridX 0..4, gridY 0..3, gridZ 0..4), and text caps on titles/headings/callouts.
 */
export function enforceCanvasClutterCap(
  input: VisualLessonBlueprint
): GuardResult {
  const blueprint = cloneBlueprint(input);
  const violations: string[] = [];

  blueprint.title = truncateText(
    blueprint.title,
    VISUAL_LESSON_LIMITS.MAX_TITLE_LENGTH
  );

  for (let fIdx = 0; fIdx < blueprint.folders.length; fIdx++) {
    const folder = blueprint.folders[fIdx];
    for (let mIdx = 0; mIdx < folder.modules.length; mIdx++) {
      const mod = folder.modules[mIdx];
      mod.title = truncateText(
        mod.title,
        VISUAL_LESSON_LIMITS.MAX_MODULE_TITLE_LENGTH
      );

      for (let sIdx = 0; sIdx < mod.steps.length; sIdx++) {
        const step = mod.steps[sIdx];
        const basePath = `folders[${fIdx}].modules[${mIdx}].steps[${sIdx}]`;
        step.heading = truncateText(
          step.heading,
          VISUAL_LESSON_LIMITS.MAX_HEADING_LENGTH
        );
        step.codeLines = step.codeLines.slice(
          0,
          VISUAL_LESSON_LIMITS.MAX_CODE_LINES
        );

        const scene = step.sceneState;

        if (scene.compareLabels) {
          scene.compareLabels = {
            left: truncateText(
              scene.compareLabels.left,
              VISUAL_LESSON_LIMITS.MAX_COMPARE_LABEL_LENGTH
            ),
            right: truncateText(
              scene.compareLabels.right,
              VISUAL_LESSON_LIMITS.MAX_COMPARE_LABEL_LENGTH
            ),
          };
        }

        if (scene.nodes.length > VISUAL_LESSON_LIMITS.MAX_NODES_PER_STEP) {
          violations.push(
            `[${basePath}.sceneState.nodes] Found ${scene.nodes.length} nodes (max ${VISUAL_LESSON_LIMITS.MAX_NODES_PER_STEP}). Merge or trim to <= ${VISUAL_LESSON_LIMITS.MAX_NODES_PER_STEP} nodes.`
          );

          const checkpointTarget =
            step.checkpoint?.kind === "click_node"
              ? step.checkpoint.targetNodeId
              : undefined;

          const scored = scene.nodes.map((node, index) => ({
            node,
            index,
            priority:
              (node.id === checkpointTarget ? 100 : 0) +
              (node.emphasis === "active" ? 10 : 0),
          }));
          scored.sort((a, b) => b.priority - a.priority || a.index - b.index);
          const keptIndices = new Set(
            scored
              .slice(0, VISUAL_LESSON_LIMITS.MAX_NODES_PER_STEP)
              .map((entry) => entry.index)
          );
          scene.nodes = scene.nodes.filter((_, idx) => keptIndices.has(idx));
        }

        for (const node of scene.nodes) {
          if (node.label.trim().length > VISUAL_LESSON_LIMITS.MAX_NODE_LABEL_LENGTH) {
            violations.push(
              `[${basePath}.sceneState.nodes] Node "${node.id}" label has ${node.label.trim().length} chars (max ${VISUAL_LESSON_LIMITS.MAX_NODE_LABEL_LENGTH}). Shorten to 1–4 words.`
            );
            node.label = truncateText(
              node.label,
              VISUAL_LESSON_LIMITS.MAX_NODE_LABEL_LENGTH
            );
          }

          const origX = node.gridX;
          const origY = node.gridY;
          const origZ = node.gridZ ?? 0;

          if (
            origX < VISUAL_LESSON_LIMITS.GRID_X_MIN ||
            origX > VISUAL_LESSON_LIMITS.GRID_X_MAX ||
            origY < VISUAL_LESSON_LIMITS.GRID_Y_MIN ||
            origY > VISUAL_LESSON_LIMITS.GRID_Y_MAX ||
            origZ < VISUAL_LESSON_LIMITS.GRID_Z_MIN ||
            origZ > VISUAL_LESSON_LIMITS.GRID_Z_MAX
          ) {
            violations.push(
              `[${basePath}.sceneState.nodes] Node "${node.id}" has out-of-bounds coordinates (${origX}, ${origY}, ${origZ}). Valid bounds: gridX 0..4, gridY 0..3, gridZ 0..4.`
            );
          }

          node.gridX = clampInt(
            origX,
            VISUAL_LESSON_LIMITS.GRID_X_MIN,
            VISUAL_LESSON_LIMITS.GRID_X_MAX
          );
          node.gridY = clampInt(
            origY,
            VISUAL_LESSON_LIMITS.GRID_Y_MIN,
            VISUAL_LESSON_LIMITS.GRID_Y_MAX
          );
          if (node.gridZ !== undefined) {
            node.gridZ = clampInt(
              origZ,
              VISUAL_LESSON_LIMITS.GRID_Z_MIN,
              VISUAL_LESSON_LIMITS.GRID_Z_MAX
            );
          }
        }

        for (const callout of scene.callouts) {
          callout.text = truncateText(
            callout.text,
            VISUAL_LESSON_LIMITS.MAX_CALLOUT_TEXT_LENGTH
          );
        }

        if (scene.mathSpec?.plotLabels) {
          scene.mathSpec.plotLabels = scene.mathSpec.plotLabels.map((lbl) =>
            truncateText(lbl, VISUAL_LESSON_LIMITS.MAX_PLOT_LABEL_LENGTH)
          );
        }
      }
    }
  }

  return { blueprint, violations };
}

/**
 * Guard #4: `rejectLogisticsModules`
 * Rejects & strips any leaked logistics folders or modules.
 */
export function rejectLogisticsModules(
  input: VisualLessonBlueprint
): GuardResult {
  const blueprint = cloneBlueprint(input);
  const violations: string[] = [];
  let strippedCount = 0;

  const keptFolders: VisualFolder[] = [];

  for (let fIdx = 0; fIdx < blueprint.folders.length; fIdx++) {
    const folder = blueprint.folders[fIdx];
    const cleanFolderTitle = normalizeTitleForLogisticsCheck(folder.folderTitle);

    if (LOGISTICS_TITLE_REGEX.test(cleanFolderTitle)) {
      violations.push(
        `[folders[${fIdx}]] Folder "${folder.folderTitle}" is non-study logistics content and must be removed.`
      );
      strippedCount += Math.max(1, folder.modules.length);
      continue;
    }

    const keptModules: VisualModule[] = [];
    for (let mIdx = 0; mIdx < folder.modules.length; mIdx++) {
      const mod = folder.modules[mIdx];
      const cleanModTitle = normalizeTitleForLogisticsCheck(mod.title);
      if (LOGISTICS_TITLE_REGEX.test(cleanModTitle)) {
        violations.push(
          `[folders[${fIdx}].modules[${mIdx}]] Module "${mod.title}" is non-study logistics content and must be removed.`
        );
        strippedCount++;
        continue;
      }
      keptModules.push(mod);
    }

    if (keptModules.length > 0) {
      keptFolders.push({ ...folder, modules: keptModules });
    }
  }

  blueprint.folders = keptFolders;
  blueprint.skippedLogisticsCount =
    (blueprint.skippedLogisticsCount ?? 0) + strippedCount;

  return { blueprint, violations };
}

/**
 * Guard #5: `clampSlideNumbers`
 * Flags and clamps every slide reference into `1..Math.max(1, totalSlides)`.
 */
export function clampSlideNumbers(
  input: VisualLessonBlueprint,
  totalSlides: number
): GuardResult {
  const blueprint = cloneBlueprint(input);
  const violations: string[] = [];
  const maxSlide = Math.max(1, Math.floor(totalSlides));

  for (let fIdx = 0; fIdx < blueprint.folders.length; fIdx++) {
    const folder = blueprint.folders[fIdx];
    for (let mIdx = 0; mIdx < folder.modules.length; mIdx++) {
      const mod = folder.modules[mIdx];
      const basePath = `folders[${fIdx}].modules[${mIdx}]`;

      const clampedModuleSlides: number[] = [];
      const seen = new Set<number>();

      for (const n of mod.slideNumbers) {
        if (n < 1 || n > maxSlide) {
          violations.push(
            `[${basePath}.slideNumbers] Slide number ${n} is out of range (valid: 1..${maxSlide}).`
          );
        }
        const clamped = clampInt(n, 1, maxSlide);
        if (!seen.has(clamped)) {
          seen.add(clamped);
          clampedModuleSlides.push(clamped);
        }
      }
      clampedModuleSlides.sort((a, b) => a - b);
      mod.slideNumbers = clampedModuleSlides.length > 0 ? clampedModuleSlides : [1];

      for (let sIdx = 0; sIdx < mod.steps.length; sIdx++) {
        const cp = mod.steps[sIdx].checkpoint;
        if (cp) {
          if (cp.slideNumber < 1 || cp.slideNumber > maxSlide) {
            violations.push(
              `[${basePath}.steps[${sIdx}].checkpoint.slideNumber] Slide number ${cp.slideNumber} is out of range (valid: 1..${maxSlide}).`
            );
          }
          cp.slideNumber = clampInt(cp.slideNumber, 1, maxSlide);
        }
      }

      for (let cIdx = 0; cIdx < mod.flashcards.length; cIdx++) {
        const card = mod.flashcards[cIdx];
        if (card.slideNumber < 1 || card.slideNumber > maxSlide) {
          violations.push(
            `[${basePath}.flashcards[${cIdx}].slideNumber] Slide number ${card.slideNumber} is out of range (valid: 1..${maxSlide}).`
          );
        }
        card.slideNumber = clampInt(card.slideNumber, 1, maxSlide);
      }
    }
  }

  return { blueprint, violations };
}

/**
 * Guard #6: `sanitizeMathSpecDelimiters`
 * Flags and strips accidental `$` / `$$` wrappers from `mathSpec.equationLatex`
 * and `mathSpec.tokens[].symbolLatex`.
 */
export function sanitizeMathSpecDelimiters(
  input: VisualLessonBlueprint
): GuardResult {
  const blueprint = cloneBlueprint(input);
  const violations: string[] = [];

  for (let fIdx = 0; fIdx < blueprint.folders.length; fIdx++) {
    const folder = blueprint.folders[fIdx];
    for (let mIdx = 0; mIdx < folder.modules.length; mIdx++) {
      const mod = folder.modules[mIdx];
      for (let sIdx = 0; sIdx < mod.steps.length; sIdx++) {
        const mathSpec = mod.steps[sIdx].sceneState.mathSpec;
        if (!mathSpec) continue;

        const basePath = `folders[${fIdx}].modules[${mIdx}].steps[${sIdx}].sceneState.mathSpec`;
        const eqResult = stripLatexDelimiters(mathSpec.equationLatex);
        if (eqResult.changed) {
          violations.push(
            `[${basePath}.equationLatex] equationLatex contains "$" or "$$" delimiters. Provide raw KaTeX without dollar wrappers.`
          );
          mathSpec.equationLatex = eqResult.cleaned;
        }

        for (let tIdx = 0; tIdx < mathSpec.tokens.length; tIdx++) {
          const token = mathSpec.tokens[tIdx];
          const symResult = stripLatexDelimiters(token.symbolLatex);
          if (symResult.changed) {
            violations.push(
              `[${basePath}.tokens[${tIdx}].symbolLatex] symbolLatex contains "$" or "$$" delimiters. Provide raw KaTeX without dollar wrappers.`
            );
            token.symbolLatex = symResult.cleaned;
          }
        }
      }
    }
  }

  return { blueprint, violations };
}

/**
 * Guard #7: `enforceStepOrCardIntegrity`
 * Verifies step/card counts, `math_intuition` mathSpec presence, checkpoint
 * well-formedness, sequential stepIndex, and activeCodeLine/activePlotIndex bounds.
 */
export function enforceStepOrCardIntegrity(
  input: VisualLessonBlueprint
): StepOrCardGuardResult {
  const blueprint = cloneBlueprint(input);
  const violations: string[] = [];
  const brokenModuleIds = new Set<string>();

  for (let fIdx = 0; fIdx < blueprint.folders.length; fIdx++) {
    const folder = blueprint.folders[fIdx];
    for (let mIdx = 0; mIdx < folder.modules.length; mIdx++) {
      const mod = folder.modules[mIdx];
      const basePath = `folders[${fIdx}].modules[${mIdx}]`;

      if (mod.visualType === "flashcard_deck") {
        mod.steps = [];

        if (mod.flashcards.length < VISUAL_LESSON_LIMITS.MIN_FLASHCARDS_PER_DECK) {
          violations.push(
            `[${basePath}.flashcards] flashcard_deck "${mod.title}" has ${mod.flashcards.length} cards (min ${VISUAL_LESSON_LIMITS.MIN_FLASHCARDS_PER_DECK}). Add at least ${VISUAL_LESSON_LIMITS.MIN_FLASHCARDS_PER_DECK} exam-ready cards.`
          );
          brokenModuleIds.add(mod.moduleId);
        } else if (
          mod.flashcards.length > VISUAL_LESSON_LIMITS.MAX_FLASHCARDS_PER_DECK
        ) {
          violations.push(
            `[${basePath}.flashcards] flashcard_deck "${mod.title}" has ${mod.flashcards.length} cards (max ${VISUAL_LESSON_LIMITS.MAX_FLASHCARDS_PER_DECK}). Trim to <= ${VISUAL_LESSON_LIMITS.MAX_FLASHCARDS_PER_DECK} cards.`
          );
          mod.flashcards = mod.flashcards.slice(
            0,
            VISUAL_LESSON_LIMITS.MAX_FLASHCARDS_PER_DECK
          );
        }
        continue;
      }

      // 2.5D visual engines
      mod.flashcards = [];

      if (mod.steps.length < VISUAL_LESSON_LIMITS.MIN_STEPS_PER_25D_MODULE) {
        violations.push(
          `[${basePath}.steps] 2.5D module "${mod.title}" (${mod.visualType}) has ${mod.steps.length} steps (min ${VISUAL_LESSON_LIMITS.MIN_STEPS_PER_25D_MODULE}). Provide 2–6 progressive steps.`
        );
        brokenModuleIds.add(mod.moduleId);
      } else if (mod.steps.length > VISUAL_LESSON_LIMITS.MAX_STEPS_PER_25D_MODULE) {
        violations.push(
          `[${basePath}.steps] 2.5D module "${mod.title}" has ${mod.steps.length} steps (max ${VISUAL_LESSON_LIMITS.MAX_STEPS_PER_25D_MODULE}). Trim to <= ${VISUAL_LESSON_LIMITS.MAX_STEPS_PER_25D_MODULE} steps.`
        );
        mod.steps = mod.steps.slice(
          0,
          VISUAL_LESSON_LIMITS.MAX_STEPS_PER_25D_MODULE
        );
      }

      for (let sIdx = 0; sIdx < mod.steps.length; sIdx++) {
        const step = mod.steps[sIdx];
        const stepPath = `${basePath}.steps[${sIdx}]`;
        step.stepIndex = sIdx;

        // Clamp activeCodeLine to codeLines range
        if (step.codeLines.length === 0) {
          step.activeCodeLine = null;
        } else if (step.activeCodeLine !== null) {
          step.activeCodeLine = clampInt(
            step.activeCodeLine,
            0,
            step.codeLines.length - 1
          );
        }

        // Validate mathSpec on math_intuition modules
        if (mod.visualType === "math_intuition") {
          if (
            !step.sceneState.mathSpec ||
            !step.sceneState.mathSpec.equationLatex.trim() ||
            step.sceneState.mathSpec.tokens.length === 0
          ) {
            violations.push(
              `[${stepPath}.sceneState.mathSpec] math_intuition step is missing valid mathSpec (equationLatex + tokens[]).`
            );
            brokenModuleIds.add(mod.moduleId);
          } else {
            const ms = step.sceneState.mathSpec;
            if (ms.plotValues && ms.plotValues.length > 0) {
              if (ms.activePlotIndex !== undefined) {
                ms.activePlotIndex = clampInt(
                  ms.activePlotIndex,
                  0,
                  ms.plotValues.length - 1
                );
              }
            } else {
              delete ms.activePlotIndex;
            }
          }
        } else {
          // Ensure non-math engines do not carry stale mathSpec
          step.sceneState.mathSpec = null;
        }

        // Validate checkpoint integrity
        const cp = step.checkpoint;
        if (cp) {
          const validNodeIds = new Set(step.sceneState.nodes.map((n) => n.id));
          if (cp.kind === "click_node") {
            if (
              step.sceneState.nodes.length < 2 ||
              !cp.targetNodeId ||
              !validNodeIds.has(cp.targetNodeId)
            ) {
              violations.push(
                `[${stepPath}.checkpoint] click_node checkpoint requires >= 2 nodes and a valid targetNodeId in nodes[].`
              );
              step.checkpoint = null;
            }
          } else if (cp.kind === "multiple_choice") {
            const opts = cp.options ?? [];
            const correctIdx = cp.correctOptionIndex;
            if (
              opts.length < 2 ||
              correctIdx === undefined ||
              correctIdx < 0 ||
              correctIdx >= opts.length
            ) {
              violations.push(
                `[${stepPath}.checkpoint] multiple_choice checkpoint must have >= 2 options and a valid 0-based correctOptionIndex.`
              );
              step.checkpoint = null;
            }
          } else if (cp.kind === "short_answer") {
            if (!cp.expectedAnswer || cp.expectedAnswer.trim().length === 0) {
              violations.push(
                `[${stepPath}.checkpoint] short_answer checkpoint is missing expectedAnswer.`
              );
              step.checkpoint = null;
            }
          }
        }
      }
    }
  }

  return {
    blueprint,
    violations,
    brokenModuleIds: Array.from(brokenModuleIds),
  };
}

/**
 * Guard #8: `singleModuleFlashcardFallback`
 * Post-retry fault isolation: downgrades ONLY a single broken 2.5D module into
 * a grounded `flashcard_deck` synthesized from its summary and cited slides,
 * leaving all sibling 2.5D modules intact.
 */
export function singleModuleFlashcardFallback(
  mod: VisualModule,
  studySlides: PreparedStudySlide[]
): VisualModule {
  const slideSet = new Set(mod.slideNumbers);
  const matchingSlides = studySlides.filter((s) =>
    s.slideNumbers.some((n) => slideSet.has(n))
  );
  const fallbackSlides =
    matchingSlides.length > 0 ? matchingSlides : studySlides.slice(0, 3);

  const primarySlideNumber = mod.slideNumbers[0] ?? fallbackSlides[0]?.slideNumbers[0] ?? 1;
  const cards: FlashcardItem[] = [];

  // Card 1: Core takeaway from module summary
  cards.push({
    cardId: `fc_${mod.moduleId}_fallback_1`,
    frontQuestion: `What is the core idea behind ${mod.title}?`,
    backAnswer:
      mod.summary.trim() ||
      `Review the key mechanism introduced for ${mod.title} on Slide ${primarySlideNumber}.`,
    examTip: `Grounded on Slide ${primarySlideNumber}. Check how this connects to the surrounding steps.`,
    slideNumber: primarySlideNumber,
  });

  // Additional grounded cards from cited slides (equations, diagrams, or text)
  for (let i = 0; i < fallbackSlides.length && cards.length < 4; i++) {
    const slide = fallbackSlides[i];
    const slideNum = slide.slideNumbers[0] ?? primarySlideNumber;

    if (slide.equationsLatex.length > 0) {
      const eq = stripLatexDelimiters(slide.equationsLatex[0]).cleaned;
      cards.push({
        cardId: `fc_${mod.moduleId}_fallback_${cards.length + 1}`,
        frontQuestion: `What does the formula $${eq}$ capture in ${mod.title}?`,
        backAnswer: truncateText(
          slide.rawText.replace(/\s+/g, " ") ||
            slide.diagramDescription ||
            mod.summary,
          360
        ),
        examTip: `Trace each variable in $${eq}$ from Slide ${slideNum}.`,
        slideNumber: slideNum,
      });
      continue;
    }

    const snippet = (slide.diagramDescription || slide.rawText)
      .replace(/\s+/g, " ")
      .trim();
    if (snippet.length > 15) {
      const firstSentence = snippet.split(/(?<=[.!?])\s+/)[0] ?? snippet;
      cards.push({
        cardId: `fc_${mod.moduleId}_fallback_${cards.length + 1}`,
        frontQuestion: `Explain the key mechanism shown for ${mod.title} on Slide ${slideNum}.`,
        backAnswer: truncateText(firstSentence, 360),
        examTip: `Verify the exact conditions and edge cases stated on Slide ${slideNum}.`,
        slideNumber: slideNum,
      });
    }
  }

  // Guarantee at least 2 valid flashcards
  while (cards.length < VISUAL_LESSON_LIMITS.MIN_FLASHCARDS_PER_DECK) {
    cards.push({
      cardId: `fc_${mod.moduleId}_fallback_${cards.length + 1}`,
      frontQuestion: `When should you apply ${mod.title} when solving an exam problem?`,
      backAnswer: truncateText(
        mod.summary || `Apply ${mod.title} whenever its slide conditions hold.`,
        360
      ),
      examTip: `Cross-check Slide ${primarySlideNumber} for exact assumptions.`,
      slideNumber: primarySlideNumber,
    });
  }

  return {
    ...mod,
    visualType: "flashcard_deck",
    steps: [],
    flashcards: cards.slice(0, 4),
  };
}

/**
 * Guard #9: `autoFlattenSingleModule`
 * Enforces flat single-module mode and empty-study state flags after all
 * filtering, stitching, and fallbacks complete.
 */
export function autoFlattenSingleModule(
  input: VisualLessonBlueprint
): VisualLessonBlueprint {
  const blueprint = cloneBlueprint(input);

  if (blueprint.folders.length === 0) {
    blueprint.hasStudyContent = false;
    blueprint.isFlatSingleModule = false;
    return blueprint;
  }

  blueprint.hasStudyContent = true;
  blueprint.isFlatSingleModule =
    blueprint.folders.length === 1 && blueprint.folders[0].modules.length === 1;

  return blueprint;
}

/**
 * Phase A: Runs Guards 1–7 in validation mode for `AIHarness` self-heal retry.
 * Returns actionable violation strings (empty array means Attempt 1 is clean).
 */
export function checkVisualLessonInvariants(
  blueprint: VisualLessonBlueprint,
  totalSlides: number
): string[] {
  const violations: string[] = [];

  violations.push(...rejectLogisticsModules(blueprint).violations);
  violations.push(...sanitizeMathSpecDelimiters(blueprint).violations);
  violations.push(...enforceCanvasClutterCap(blueprint).violations);
  violations.push(...enforceNoNodeCollisions(blueprint).violations);
  violations.push(...validateSvgGraphLinks(blueprint).violations);
  violations.push(...clampSlideNumbers(blueprint, totalSlides).violations);
  violations.push(...enforceStepOrCardIntegrity(blueprint).violations);

  return dedupeStrings(violations);
}

/**
 * Phase B: Post-retry deterministic sanitization pipeline running all 9 guards
 * in safe dependency order so a malformed node, link, or module can NEVER crash
 * the 2.5D SVG renderer.
 */
export function sanitizeVisualLessonBlueprint(
  input: VisualLessonBlueprint,
  context: {
    lectureId: string;
    totalSlides: number;
    skippedLogisticsCount: number;
    studySlides: PreparedStudySlide[];
  }
): VisualLessonBlueprint {
  let bp = cloneBlueprint(input);
  bp.pdfId = context.lectureId;
  bp.schemaVersion = VISUAL_LESSON_SCHEMA_VERSION;

  bp = rejectLogisticsModules(bp).blueprint;
  bp = sanitizeMathSpecDelimiters(bp).blueprint;
  bp = enforceCanvasClutterCap(bp).blueprint;
  bp = enforceNoNodeCollisions(bp).blueprint;
  bp = validateSvgGraphLinks(bp).blueprint;
  bp = clampSlideNumbers(bp, context.totalSlides).blueprint;

  const integrity = enforceStepOrCardIntegrity(bp);
  bp = integrity.blueprint;

  if (integrity.brokenModuleIds.length > 0) {
    const brokenSet = new Set(integrity.brokenModuleIds);
    bp.folders = bp.folders.map((folder) => ({
      ...folder,
      modules: folder.modules.map((mod) =>
        brokenSet.has(mod.moduleId)
          ? singleModuleFlashcardFallback(mod, context.studySlides)
          : mod
      ),
    }));
  }

  bp = clampSlideNumbers(bp, context.totalSlides).blueprint;
  bp.skippedLogisticsCount = Math.max(
    bp.skippedLogisticsCount ?? 0,
    context.skippedLogisticsCount
  );
  bp = autoFlattenSingleModule(bp);

  return bp;
}

/**
 * Stitches multiple chunk blueprints sequentially into one cohesive lecture
 * blueprint with unique IDs (`folderId`, `moduleId`, `checkpointId`, `cardId`)
 * and re-indexed folder numbers (`"01 · ..."`, `"02 · ..."`).
 */
export function stitchChunkBlueprints(params: {
  lectureId: string;
  lectureTitle: string;
  skippedLogisticsCount: number;
  chunks: VisualLessonBlueprint[];
}): VisualLessonBlueprint {
  const allFolders: VisualFolder[] = [];
  const usedModuleIds = new Set<string>();
  const usedCheckpointIds = new Set<string>();
  const usedCardIds = new Set<string>();
  const combinedOutline: string[] = [];

  for (const chunk of params.chunks) {
    if (chunk._outline) {
      combinedOutline.push(...chunk._outline);
    }
    for (const folder of chunk.folders) {
      if (allFolders.length >= VISUAL_LESSON_LIMITS.MAX_FOLDERS) {
        // Merge overflow modules into the last folder (up to MAX_MODULES_PER_FOLDER)
        const lastFolder = allFolders[allFolders.length - 1];
        if (lastFolder) {
          const room =
            VISUAL_LESSON_LIMITS.MAX_MODULES_PER_FOLDER -
            lastFolder.modules.length;
          if (room > 0) {
            lastFolder.modules.push(...folder.modules.slice(0, room));
          }
        }
        continue;
      }
      allFolders.push(structuredClone(folder));
    }
  }

  const normalizedFolders: VisualFolder[] = allFolders.map((folder, fIdx) => {
    const num = fIdx + 1;
    const padded = String(num).padStart(2, "0");
    const cleanTitle = normalizeTitleForLogisticsCheck(folder.folderTitle);
    const folderId = `topic_${padded}`;
    const folderTitle = truncateText(
      `${padded} · ${cleanTitle || `Topic ${num}`}`,
      80
    );

    const modules = folder.modules
      .slice(0, VISUAL_LESSON_LIMITS.MAX_MODULES_PER_FOLDER)
      .map((mod, mIdx) => {
        let moduleId = mod.moduleId;
        if (!moduleId || usedModuleIds.has(moduleId)) {
          moduleId = `mod_${num}_${mIdx + 1}`;
          let suffix = 2;
          while (usedModuleIds.has(moduleId)) {
            moduleId = `mod_${num}_${mIdx + 1}_${suffix++}`;
          }
        }
        usedModuleIds.add(moduleId);

        const steps = mod.steps.map((step, sIdx) => {
          const cp = step.checkpoint
            ? { ...step.checkpoint }
            : step.checkpoint;
          if (cp) {
            let cpId = cp.checkpointId;
            if (!cpId || usedCheckpointIds.has(cpId)) {
              cpId = `chk_${moduleId}_${sIdx}`;
              let suffix = 2;
              while (usedCheckpointIds.has(cpId)) {
                cpId = `chk_${moduleId}_${sIdx}_${suffix++}`;
              }
            }
            usedCheckpointIds.add(cpId);
            cp.checkpointId = cpId;
          }
          return { ...step, stepIndex: sIdx, checkpoint: cp };
        });

        const flashcards = mod.flashcards.map((card, cIdx) => {
          let cardId = card.cardId;
          if (!cardId || usedCardIds.has(cardId)) {
            cardId = `fc_${moduleId}_${cIdx + 1}`;
            let suffix = 2;
            while (usedCardIds.has(cardId)) {
              cardId = `fc_${moduleId}_${cIdx + 1}_${suffix++}`;
            }
          }
          usedCardIds.add(cardId);
          return { ...card, cardId };
        });

        return {
          ...mod,
          moduleId,
          steps,
          flashcards,
        };
      });

    return {
      folderId,
      folderTitle,
      modules,
    };
  });

  const merged: VisualLessonBlueprint = {
    ...(combinedOutline.length > 0 ? { _outline: combinedOutline } : {}),
    pdfId: params.lectureId,
    schemaVersion: VISUAL_LESSON_SCHEMA_VERSION,
    title: truncateText(
      params.chunks[0]?.title || params.lectureTitle,
      VISUAL_LESSON_LIMITS.MAX_TITLE_LENGTH
    ),
    isFlatSingleModule: false,
    hasStudyContent: normalizedFolders.length > 0,
    skippedLogisticsCount: params.skippedLogisticsCount,
    folders: normalizedFolders,
  };

  return autoFlattenSingleModule(merged);
}
