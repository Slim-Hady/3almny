import { sanitizeHandwrittenMath } from "@/lib/excalidraw/guards";
import type { ExcalidrawQaMiniNode } from "@/lib/excalidraw/schema";
import {
  BOARD_GRID,
  EXCALIDRAW_FONT_FAMILY,
  EXCALIDRAW_PALETTE,
  mapPlanStepMoodToStageMood,
  type BoardBounds,
  type CompiledExcalidrawBundle,
  type CompiledExcalidrawElement,
  type CompiledStepSlice,
  type CompiledTopicLayout,
  type ExcalidrawBoundElementRef,
  type ExcalidrawCustomData,
  type ExcalidrawDoodleKind,
  type ExcalidrawEdgeSpec,
  type ExcalidrawHandwrittenNoteSpec,
  type ExcalidrawNodeColor,
  type ExcalidrawNodeKind,
  type ExcalidrawNodeSpec,
  type ExcalidrawPencilMarkColor,
  type ExcalidrawPencilMarkSpec,
  type ExcalidrawTeachingPlan,
  type ExcalidrawTopicSpec,
} from "@/lib/excalidraw/types";

// ---------------------------------------------------------------------------
// Deterministic Hashing, Text Wrapping & Measurement Helpers
// ---------------------------------------------------------------------------

const UPDATED_EPOCH_BASE = 1_760_000_000_000;

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % 2_000_000_000 || 1337;
}

function wrapText(text: string, maxCharsPerLine: number): string {
  const clean = text.trim();
  if (!clean) return "";
  const paragraphs = clean.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let current = "";
    for (const word of words) {
      if (!current) {
        if (word.length <= maxCharsPerLine) {
          current = word;
        } else {
          // Break unusually long tokens cleanly
          let rest = word;
          while (rest.length > maxCharsPerLine) {
            lines.push(rest.slice(0, maxCharsPerLine));
            rest = rest.slice(maxCharsPerLine);
          }
          current = rest;
        }
      } else if (current.length + 1 + word.length <= maxCharsPerLine) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        if (word.length <= maxCharsPerLine) {
          current = word;
        } else {
          let rest = word;
          while (rest.length > maxCharsPerLine) {
            lines.push(rest.slice(0, maxCharsPerLine));
            rest = rest.slice(maxCharsPerLine);
          }
          current = rest;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.join("\n");
}

function measureTextBlock(
  text: string,
  fontSize: number,
  fontFamily: number,
  lineHeight = 1.25
): { width: number; height: number; lineCount: number } {
  const lines = text.split("\n");
  const maxChars = lines.reduce((acc, line) => Math.max(acc, line.length), 1);
  const charWidthFactor =
    fontFamily === EXCALIDRAW_FONT_FAMILY.CASCADIA
      ? 0.65
      : fontFamily === EXCALIDRAW_FONT_FAMILY.NUNITO
        ? 0.58
        : 0.6;

  const width = Math.ceil(maxChars * fontSize * charWidthFactor) + 8;
  const height = Math.ceil(lines.length * fontSize * lineHeight) + 4;
  return { width, height, lineCount: lines.length };
}

function formatSlideRangeLabel(slideNumbers: number[]): string {
  if (slideNumbers.length === 0) return "Slide 1";
  const sorted = [...slideNumbers].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first === last) return `Slide ${first}`;
  return `Slides ${first}–${last}`;
}

interface NodeStyleTokens {
  bg: string;
  stroke: string;
  text: string;
  fontFamily: number;
  fontSize: number;
  strokeStyle: "solid" | "dashed";
  strokeWidth: number;
  shapeType: "rectangle" | "diamond" | "ellipse" | "none";
}

function resolveNodeStyle(
  kind: ExcalidrawNodeKind,
  color: ExcalidrawNodeColor
): NodeStyleTokens {
  if (kind === "free_label") {
    const accentStroke =
      color === "coral"
        ? EXCALIDRAW_PALETTE.coral
        : color === "lavender"
          ? EXCALIDRAW_PALETTE.lavenderStroke
          : EXCALIDRAW_PALETTE.charcoal;
    return {
      bg: "transparent",
      stroke: accentStroke,
      text: EXCALIDRAW_PALETTE.charcoal,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      fontSize: 17,
      strokeStyle: "solid",
      strokeWidth: 1,
      shapeType: "none",
    };
  }

  if (kind === "formula_dark" || color === "dark") {
    return {
      bg: EXCALIDRAW_PALETTE.chalkboard,
      stroke: EXCALIDRAW_PALETTE.charcoal,
      text: EXCALIDRAW_PALETTE.chalkText,
      fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
      fontSize: 16,
      strokeStyle: "solid",
      strokeWidth: 2,
      shapeType: "rectangle",
    };
  }

  const colorPair: Record<
    Exclude<ExcalidrawNodeColor, "dark">,
    { bg: string; heroBg: string; stroke: string; heroText: string }
  > = {
    coral: {
      bg: EXCALIDRAW_PALETTE.coralSoft,
      heroBg: EXCALIDRAW_PALETTE.coral,
      stroke: EXCALIDRAW_PALETTE.coral,
      heroText: EXCALIDRAW_PALETTE.cream,
    },
    mint: {
      bg: EXCALIDRAW_PALETTE.mintSoft,
      heroBg: EXCALIDRAW_PALETTE.mint,
      stroke: "#4A8B3B",
      heroText: EXCALIDRAW_PALETTE.charcoal,
    },
    butter: {
      bg: EXCALIDRAW_PALETTE.butterSoft,
      heroBg: EXCALIDRAW_PALETTE.butter,
      stroke: "#C08B1F",
      heroText: EXCALIDRAW_PALETTE.charcoal,
    },
    lavender: {
      bg: EXCALIDRAW_PALETTE.lavenderSoft,
      heroBg: EXCALIDRAW_PALETTE.lavender,
      stroke: EXCALIDRAW_PALETTE.lavenderStroke,
      heroText: EXCALIDRAW_PALETTE.charcoal,
    },
    rose: {
      bg: "#FDECEF",
      heroBg: EXCALIDRAW_PALETTE.rose,
      stroke: "#C25962",
      heroText: EXCALIDRAW_PALETTE.charcoal,
    },
    ochre: {
      bg: "#FBF0E2",
      heroBg: EXCALIDRAW_PALETTE.ochre,
      stroke: "#B86E24",
      heroText: EXCALIDRAW_PALETTE.charcoal,
    },
    cream: {
      bg: EXCALIDRAW_PALETTE.cream,
      heroBg: EXCALIDRAW_PALETTE.cream,
      stroke: EXCALIDRAW_PALETTE.charcoal,
      heroText: EXCALIDRAW_PALETTE.charcoal,
    },
  };

  const palette = colorPair[color] ?? colorPair.cream;

  if (kind === "decision") {
    return {
      bg: palette.bg,
      stroke: palette.stroke,
      text: EXCALIDRAW_PALETTE.charcoal,
      fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
      fontSize: 15,
      strokeStyle: "solid",
      strokeWidth: 2,
      shapeType: "diamond",
    };
  }

  if (kind === "hero") {
    return {
      bg: palette.heroBg,
      stroke: EXCALIDRAW_PALETTE.charcoal,
      text: palette.heroText,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      fontSize: 18,
      strokeStyle: "solid",
      strokeWidth: 2,
      shapeType: "rectangle",
    };
  }

  if (kind === "callout") {
    return {
      bg: palette.bg,
      stroke: palette.stroke,
      text: EXCALIDRAW_PALETTE.charcoal,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      fontSize: 15,
      strokeStyle: "dashed",
      strokeWidth: 1.5,
      shapeType: "rectangle",
    };
  }

  // Default: "step"
  return {
    bg: palette.bg,
    stroke: palette.stroke,
    text: EXCALIDRAW_PALETTE.charcoal,
    fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
    fontSize: 16,
    strokeStyle: "solid",
    strokeWidth: 2,
    shapeType: "rectangle",
  };
}

// ---------------------------------------------------------------------------
// Low-level Excalidraw Element Factories
// ---------------------------------------------------------------------------

function makeBaseElement(params: {
  id: string;
  type: CompiledExcalidrawElement["type"];
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  backgroundColor?: string;
  fillStyle?: "solid" | "hachure" | "cross-hatch";
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  roughness?: number;
  opacity?: number;
  roundness?: { type: number; value?: number } | null;
  groupIds?: string[];
  boundElements?: ExcalidrawBoundElementRef[] | null;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  return {
    id: params.id,
    type: params.type,
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.round(params.width),
    height: Math.round(params.height),
    angle: 0,
    strokeColor: params.strokeColor,
    backgroundColor: params.backgroundColor ?? "transparent",
    fillStyle: params.fillStyle ?? "solid",
    strokeWidth: params.strokeWidth ?? 2,
    strokeStyle: params.strokeStyle ?? "solid",
    roughness: params.roughness ?? 0,
    opacity: params.opacity ?? 100,
    groupIds: params.groupIds ?? [],
    frameId: null,
    roundness: params.roundness ?? null,
    seed: hashSeed(params.id),
    version: 1,
    versionNonce: hashSeed(`${params.id}:nonce`),
    isDeleted: false,
    boundElements: params.boundElements ?? null,
    updated: UPDATED_EPOCH_BASE,
    link: null,
    locked: false,
    customData: params.customData,
  };
}

/**
 * Generates a real Excalidraw v2 `freedraw` pencil / highlighter stroke element
 * with smooth pressure simulation so the whiteboard looks hand-drawn by a Private TA.
 */
function makeFreedrawElement(params: {
  id: string;
  x: number;
  y: number;
  points: Array<[number, number]>;
  strokeColor: string;
  strokeWidth?: number;
  opacity?: number;
  groupIds?: string[];
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  const safePts: Array<[number, number]> =
    params.points.length >= 2
      ? params.points
      : [
          [0, 0],
          [12, 0],
        ];
  const xs = safePts.map((p) => p[0]);
  const ys = safePts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  // Normalize so points[0] starts near (0,0) with positive local origin
  const normalizedPoints: Array<[number, number]> = safePts.map(([px, py]) => [
    Math.round((px - minX) * 10) / 10,
    Math.round((py - minY) * 10) / 10,
  ]);
  const pressures = normalizedPoints.map((_, idx) => {
    const t = idx / Math.max(1, normalizedPoints.length - 1);
    return Math.round((0.35 + 0.5 * Math.sin(Math.PI * t)) * 100) / 100;
  });

  return {
    ...makeBaseElement({
      id: params.id,
      type: "freedraw",
      x: params.x + minX,
      y: params.y + minY,
      width: Math.max(2, maxX - minX),
      height: Math.max(2, maxY - minY),
      strokeColor: params.strokeColor,
      backgroundColor: "transparent",
      strokeWidth: params.strokeWidth ?? 2.5,
      opacity: params.opacity ?? 100,
      roughness: 1,
      roundness: null,
      groupIds: params.groupIds,
      boundElements: null,
      customData: params.customData,
    }),
    points: normalizedPoints,
    pressures,
    simulatePressure: true,
    lastCommittedPoint: null,
  };
}

function resolvePencilStrokeColor(color?: ExcalidrawPencilMarkColor): string {
  switch (color) {
    case "butter":
      return EXCALIDRAW_PALETTE.butter;
    case "mint":
      return "#4A8B3B";
    case "lavender":
      return EXCALIDRAW_PALETTE.lavenderStroke;
    case "ink":
      return EXCALIDRAW_PALETTE.charcoal;
    case "coral":
    default:
      return EXCALIDRAW_PALETTE.coral;
  }
}

/**
 * Generates authentic hand-drawn pencil / highlighter freedraw strokes
 * (organic circles, wavy underlines, translucent highlighter swipes, stars, warning marks).
 */
function emitPencilMarkElements(params: {
  idPrefix: string;
  mark: ExcalidrawPencilMarkSpec;
  target: PlacedNode;
  topicNumber: number;
  stepId: string;
}): CompiledExcalidrawElement[] {
  const { idPrefix, mark, target, topicNumber, stepId } = params;
  const customData: ExcalidrawCustomData = {
    source: "ai_plan",
    topicNumber,
    stepId,
    nodeId: target.spec.id,
    role: "pencil_mark",
  };
  const seed = hashSeed(idPrefix);
  const wobble = (i: number, amp: number) =>
    Math.sin(i * 1.9 + (seed % 17)) * amp;

  if (mark.kind === "underline") {
    const startX = target.x + 12;
    const baseY = target.y + target.height + 7;
    const span = Math.max(64, target.width - 24);
    const pts: Array<[number, number]> = [];
    const segs = 14;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      pts.push([t * span, Math.sin(t * Math.PI * 3.5) * 2.4 + wobble(i, 0.9)]);
    }
    return [
      makeFreedrawElement({
        id: `${idPrefix}_ul`,
        x: startX,
        y: baseY,
        points: pts,
        strokeColor: resolvePencilStrokeColor(mark.color ?? "coral"),
        strokeWidth: 3,
        customData,
      }),
    ];
  }

  if (mark.kind === "circle") {
    const rx = target.width / 2 + 15;
    const ry = target.height / 2 + 12;
    const cx = target.x + target.width / 2;
    const cy = target.y + target.height / 2;
    const pts: Array<[number, number]> = [];
    const steps = 26;
    // Slight > 2π sweep so the hand-drawn loop naturally overlaps like a real pen
    for (let i = 0; i <= steps; i++) {
      const angle = -0.3 + (i / steps) * (Math.PI * 2.12);
      const rScale = 1 + wobble(i, 0.045);
      pts.push([
        cx + Math.cos(angle) * rx * rScale,
        cy + Math.sin(angle) * ry * rScale,
      ]);
    }
    return [
      makeFreedrawElement({
        id: `${idPrefix}_circ`,
        x: 0,
        y: 0,
        points: pts,
        strokeColor: resolvePencilStrokeColor(mark.color ?? "coral"),
        strokeWidth: 2.6,
        opacity: 92,
        customData,
      }),
    ];
  }

  if (mark.kind === "highlight") {
    const startX = target.x + 14;
    const baseY = target.y + 18;
    const span = Math.max(60, target.width - 28);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push([t * span, wobble(i, 1.8)]);
    }
    const hlColor =
      mark.color === "mint"
        ? EXCALIDRAW_PALETTE.mint
        : mark.color === "coral"
          ? "#F5A894"
          : EXCALIDRAW_PALETTE.butter;
    return [
      makeFreedrawElement({
        id: `${idPrefix}_hl`,
        x: startX,
        y: baseY,
        points: pts,
        strokeColor: hlColor,
        strokeWidth: 16,
        opacity: 42,
        customData,
      }),
    ];
  }

  if (mark.kind === "star") {
    const sx = target.x + target.width - 4;
    const sy = target.y - 10;
    const starPts: Array<[number, number]> = [
      [0, -14],
      [4, -4],
      [14, -4],
      [6, 3],
      [9, 13],
      [0, 7],
      [-9, 13],
      [-6, 3],
      [-14, -4],
      [-4, -4],
      [0, -14],
    ];
    return [
      makeFreedrawElement({
        id: `${idPrefix}_star`,
        x: sx,
        y: sy,
        points: starPts,
        strokeColor: resolvePencilStrokeColor(mark.color ?? "coral"),
        strokeWidth: 2.4,
        customData,
      }),
    ];
  }

  // "warning": hand-drawn "!" mark beside top-right corner
  const wx = target.x + target.width + 10;
  const wy = target.y + 6;
  return [
    makeFreedrawElement({
      id: `${idPrefix}_warn_stem`,
      x: wx,
      y: wy,
      points: [
        [2, 0],
        [1, 10],
        [0, 18],
      ],
      strokeColor: EXCALIDRAW_PALETTE.coral,
      strokeWidth: 3.2,
      customData,
    }),
    makeFreedrawElement({
      id: `${idPrefix}_warn_dot`,
      x: wx,
      y: wy + 23,
      points: [
        [0, 0],
        [2.5, 1.5],
        [0, 3],
      ],
      strokeColor: EXCALIDRAW_PALETTE.coral,
      strokeWidth: 3.4,
      customData,
    }),
  ];
}

/**
 * Generates compact, recognizable hand-drawn Excalidraw mini-doodles
 * perched cleanly at the top-left corner of a node so concepts feel visual & alive.
 */
function emitNodeDoodleElements(params: {
  doodle: ExcalidrawDoodleKind;
  target: PlacedNode;
  topicNumber: number;
  stepId: string;
}): CompiledExcalidrawElement[] {
  const { doodle, target, topicNumber, stepId } = params;
  const idBase = `${target.spec.id}_doodle`;
  const customData: ExcalidrawCustomData = {
    source: "ai_plan",
    topicNumber,
    stepId,
    nodeId: target.spec.id,
    role: "doodle",
  };
  const stroke =
    target.spec.kind === "formula_dark"
      ? EXCALIDRAW_PALETTE.butter
      : EXCALIDRAW_PALETTE.charcoal;
  const accent = EXCALIDRAW_PALETTE.coral;
  // Anchor neatly above top-left corner of the node (clear of center text)
  const ox = target.x + 8;
  const oy = target.y - 34;

  const fd = (
    suffix: string,
    pts: Array<[number, number]>,
    color: string = stroke,
    sw = 2.1
  ) =>
    makeFreedrawElement({
      id: `${idBase}_${suffix}`,
      x: ox,
      y: oy,
      points: pts,
      strokeColor: color,
      strokeWidth: sw,
      customData,
    });

  switch (doodle) {
    case "sensor_waves":
      return [
        fd("dot", [[6, 18], [10, 15], [12, 19], [8, 22], [6, 18]], accent, 2.8),
        fd("w1", [[16, 12], [20, 17], [16, 24]], accent, 2),
        fd("w2", [[22, 8], [28, 17], [22, 27]], stroke, 2),
        fd("w3", [[28, 4], [36, 17], [28, 30]], stroke, 1.8),
      ];
    case "cloud":
      return [
        fd(
          "puff",
          [
            [6, 24],
            [2, 19],
            [6, 13],
            [13, 12],
            [18, 6],
            [27, 7],
            [31, 13],
            [38, 15],
            [39, 22],
            [34, 25],
            [8, 25],
          ],
          stroke,
          2.2
        ),
      ];
    case "database":
      return [
        fd("top", [[4, 9], [14, 5], [28, 9], [14, 13], [4, 9]], stroke, 2),
        fd("left", [[4, 9], [4, 25], [14, 29], [28, 25], [28, 9]], stroke, 2),
        fd("mid", [[4, 17], [14, 21], [28, 17]], accent, 1.8),
      ];
    case "chip":
      return [
        fd("body", [[10, 8], [28, 8], [28, 24], [10, 24], [10, 8]], stroke, 2.2),
        fd("p1", [[14, 2], [14, 8]], accent, 1.8),
        fd("p2", [[24, 2], [24, 8]], accent, 1.8),
        fd("p3", [[14, 24], [14, 30]], accent, 1.8),
        fd("p4", [[24, 24], [24, 30]], accent, 1.8),
        fd("p5", [[4, 13], [10, 13]], stroke, 1.8),
        fd("p6", [[28, 19], [34, 19]], stroke, 1.8),
      ];
    case "router":
      return [
        fd("box", [[4, 18], [34, 18], [34, 28], [4, 28], [4, 18]], stroke, 2.2),
        fd("ant1", [[11, 18], [8, 6]], stroke, 2),
        fd("ant2", [[27, 18], [30, 6]], stroke, 2),
        fd("arc", [[15, 11], [19, 7], [23, 11]], accent, 2),
      ];
    case "person":
      return [
        fd("head", [[14, 8], [18, 4], [23, 8], [19, 13], [14, 8]], stroke, 2.2),
        fd("body", [[7, 28], [11, 18], [19, 16], [27, 18], [30, 28]], accent, 2.2),
      ];
    case "lightbulb":
      return [
        fd(
          "bulb",
          [[14, 22], [10, 14], [14, 7], [22, 7], [26, 14], [22, 22], [14, 22]],
          accent,
          2.2
        ),
        fd("base", [[15, 25], [21, 25]], stroke, 2.2),
        fd("r1", [[18, 1], [18, 4]], accent, 2),
        fd("r2", [[5, 12], [8, 13]], accent, 2),
        fd("r3", [[28, 13], [31, 12]], accent, 2),
      ];
    case "shield":
      return [
        fd(
          "crest",
          [[18, 4], [30, 9], [28, 21], [18, 29], [8, 21], [6, 9], [18, 4]],
          stroke,
          2.2
        ),
        fd("chk", [[13, 16], [17, 21], [24, 12]], accent, 2.2),
      ];
    case "signal_wave":
      return [
        fd(
          "sine",
          [[2, 16], [8, 6], [15, 16], [22, 26], [29, 16], [36, 6]],
          accent,
          2.4
        ),
      ];
    case "graph_curve":
      return [
        fd("axes", [[6, 4], [6, 26], [34, 26]], stroke, 2),
        fd("curve", [[9, 23], [16, 19], [24, 11], [32, 7]], accent, 2.4),
      ];
    case "home":
      return [
        fd("roof", [[4, 16], [19, 4], [34, 16]], accent, 2.4),
        fd("walls", [[9, 16], [9, 28], [29, 28], [29, 16]], stroke, 2.1),
      ];
    case "phone":
      return [
        fd("frame", [[11, 4], [27, 4], [27, 28], [11, 28], [11, 4]], stroke, 2.2),
        fd("btn", [[17, 24], [21, 24]], accent, 2.2),
      ];
    case "server":
      return [
        fd("r1", [[6, 5], [32, 5], [32, 14], [6, 14], [6, 5]], stroke, 2),
        fd("r2", [[6, 18], [32, 18], [32, 27], [6, 27], [6, 18]], stroke, 2),
        fd("led1", [[11, 9], [14, 9]], accent, 2.6),
        fd("led2", [[11, 22], [14, 22]], "#4A8B3B", 2.6),
      ];
    case "battery":
      return [
        fd("cell", [[4, 9], [31, 9], [31, 24], [4, 24], [4, 9]], stroke, 2.2),
        fd("tip", [[32, 13], [35, 13], [35, 20], [32, 20]], stroke, 2),
        fd("bar1", [[9, 13], [9, 20]], "#4A8B3B", 3),
        fd("bar2", [[16, 13], [16, 20]], "#4A8B3B", 3),
      ];
    case "gear":
    default:
      return [
        fd(
          "ring",
          [[18, 6], [27, 10], [29, 18], [24, 26], [14, 26], [9, 18], [11, 10], [18, 6]],
          stroke,
          2.2
        ),
        fd("hub", [[16, 16], [20, 14], [21, 18], [17, 19], [16, 16]], accent, 2.2),
      ];
  }
}

/**
 * Generates an unboxed Virgil handwritten TA margin note + hand-drawn curved
 * pointer squiggle placed cleanly in open Col 2 whitespace (never colliding with boxes).
 */
function emitHandwrittenNoteElements(params: {
  idPrefix: string;
  note: ExcalidrawHandwrittenNoteSpec;
  target: PlacedNode;
  occupiedBoxes: BoardBounds[];
  innerLeft: number;
  innerRight: number;
  topicNumber: number;
  stepId: string;
}): { elements: CompiledExcalidrawElement[]; bounds: BoardBounds } {
  const {
    idPrefix,
    note,
    target,
    occupiedBoxes,
    innerLeft,
    innerRight,
    topicNumber,
    stepId,
  } = params;

  const prefixByKind: Record<ExcalidrawHandwrittenNoteSpec["kind"], string> = {
    analogy: "Think of it like: ",
    example: "e.g. ",
    plain_english: "In plain English: ",
    exam_trap: "Watch out: ",
  };
  const colorByKind: Record<ExcalidrawHandwrittenNoteSpec["kind"], string> = {
    analogy: EXCALIDRAW_PALETTE.lavenderStroke,
    example: "#2E6F40",
    plain_english: EXCALIDRAW_PALETTE.charcoal,
    exam_trap: EXCALIDRAW_PALETTE.coral,
  };

  const rawPrefixed = note.text.toLowerCase().startsWith("e.g.") ||
    note.text.toLowerCase().startsWith("think of") ||
    note.text.toLowerCase().startsWith("like ") ||
    note.text.toLowerCase().startsWith("watch out")
    ? note.text
    : `${prefixByKind[note.kind]}${note.text}`;
  const wrapped = wrapText(rawPrefixed, 30);
  const measured = measureTextBlock(
    wrapped,
    14,
    EXCALIDRAW_FONT_FAMILY.VIRGIL,
    1.28
  );
  const noteW = Math.min(280, Math.max(168, measured.width + 12));
  const noteH = Math.max(36, measured.height + 8);

  const overlapsAny = (cand: BoardBounds) =>
    occupiedBoxes.some((b) => {
      const pad = 14;
      return !(
        cand.x + cand.width + pad <= b.x ||
        cand.x >= b.x + b.width + pad ||
        cand.y + cand.height + pad <= b.y ||
        cand.y >= b.y + b.height + pad
      );
    });

  // Candidate slots: below-right, right margin, left margin, below-center, then bottom stack
  const candidates: Array<{ x: number; y: number; side: "below" | "right" | "left" }> = [
    {
      x: Math.min(innerRight - noteW, Math.max(innerLeft, target.x + 12)),
      y: target.y + target.height + 24,
      side: "below",
    },
    {
      x: Math.min(innerRight - noteW, target.x + target.width + 30),
      y: target.y + 8,
      side: "right",
    },
    {
      x: Math.max(innerLeft, target.x - noteW - 30),
      y: target.y + 8,
      side: "left",
    },
  ];

  let chosen = candidates.find(
    (c) =>
      c.x >= innerLeft &&
      c.x + noteW <= innerRight &&
      !overlapsAny({ x: c.x, y: c.y, width: noteW, height: noteH })
  );

  if (!chosen) {
    const lowestOccupiedY = occupiedBoxes.reduce(
      (maxY, b) => Math.max(maxY, b.y + b.height),
      target.y + target.height
    );
    chosen = {
      x: Math.min(innerRight - noteW, Math.max(innerLeft, target.x)),
      y: lowestOccupiedY + 26,
      side: "below",
    };
  }

  const bounds: BoardBounds = {
    x: Math.round(chosen.x),
    y: Math.round(chosen.y),
    width: Math.round(noteW),
    height: Math.round(noteH),
  };

  const customData: ExcalidrawCustomData = {
    source: "ai_plan",
    topicNumber,
    stepId,
    nodeId: target.spec.id,
    role: "handwritten_note",
  };
  const strokeColor = colorByKind[note.kind];

  // Hand-drawn tiny curved pencil pointer from note toward target node
  const pointerPts: Array<[number, number]> =
    chosen.side === "right"
      ? [
          [bounds.x - 4, bounds.y + 16],
          [target.x + target.width + 14, bounds.y + 10],
          [target.x + target.width + 4, target.y + target.height / 2],
        ]
      : chosen.side === "left"
        ? [
            [bounds.x + bounds.width + 4, bounds.y + 16],
            [target.x - 14, bounds.y + 10],
            [target.x - 4, target.y + target.height / 2],
          ]
        : [
            [bounds.x + 22, bounds.y - 3],
            [bounds.x + 12, target.y + target.height + 12],
            [target.x + Math.min(target.width / 2, 36), target.y + target.height + 4],
          ];

  const elements: CompiledExcalidrawElement[] = [
    makeFreedrawElement({
      id: `${idPrefix}_ptr`,
      x: 0,
      y: 0,
      points: pointerPts,
      strokeColor,
      strokeWidth: 2,
      opacity: 85,
      customData,
    }),
    makeTextElement({
      id: `${idPrefix}_txt`,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      text: wrapped,
      fontSize: 14,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      strokeColor,
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1.28,
      customData,
    }),
  ];

  return { elements, bounds };
}

function makeTextElement(params: {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontFamily: number;
  strokeColor: string;
  textAlign?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
  containerId?: string | null;
  lineHeight?: number;
  groupIds?: string[];
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  return {
    ...makeBaseElement({
      id: params.id,
      type: "text",
      x: params.x,
      y: params.y,
      width: params.width,
      height: params.height,
      strokeColor: params.strokeColor,
      backgroundColor: "transparent",
      strokeWidth: 1,
      roughness: 0,
      roundness: null,
      groupIds: params.groupIds,
      boundElements: null,
      customData: params.customData,
    }),
    text: params.text,
    originalText: params.text,
    fontSize: params.fontSize,
    fontFamily: params.fontFamily,
    textAlign: params.textAlign ?? "left",
    verticalAlign: params.verticalAlign ?? "top",
    containerId: params.containerId ?? null,
    lineHeight: params.lineHeight ?? 1.25,
    autoResize: true,
  };
}

function makeLineElement(params: {
  id: string;
  x: number;
  y: number;
  points: Array<[number, number]>;
  strokeColor: string;
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  const xs = params.points.map((p) => p[0]);
  const ys = params.points.map((p) => p[1]);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);

  return {
    ...makeBaseElement({
      id: params.id,
      type: "line",
      x: params.x,
      y: params.y,
      width,
      height,
      strokeColor: params.strokeColor,
      backgroundColor: "transparent",
      strokeWidth: params.strokeWidth ?? 2,
      strokeStyle: params.strokeStyle ?? "solid",
      roughness: 0,
      roundness: null,
      boundElements: null,
      customData: params.customData,
    }),
    points: params.points.map(([px, py]) => [Math.round(px), Math.round(py)]),
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: null,
  };
}

function makeDotElement(params: {
  id: string;
  cx: number;
  cy: number;
  size: number;
  color: string;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  return makeBaseElement({
    id: params.id,
    type: "ellipse",
    x: params.cx - params.size / 2,
    y: params.cy - params.size / 2,
    width: params.size,
    height: params.size,
    strokeColor: params.color,
    backgroundColor: params.color,
    strokeWidth: 1,
    roughness: 0,
    roundness: { type: 2 },
    customData: params.customData,
  });
}

// ---------------------------------------------------------------------------
// Node Sizing, Pattern Placement, Overlap Repulsion & Perimeter Arrows
// ---------------------------------------------------------------------------

interface MeasuredNode {
  spec: ExcalidrawNodeSpec;
  stepId: string;
  stepIndex: number;
  style: NodeStyleTokens;
  displayText: string;
  width: number;
  height: number;
  textWidth: number;
  textHeight: number;
}

interface PlacedNode extends MeasuredNode {
  x: number;
  y: number;
  primaryElementId: string;
  isBindableShape: boolean;
}

function measureNodeSpec(
  spec: ExcalidrawNodeSpec,
  stepId: string,
  stepIndex: number,
  maxBoxWidth: number
): MeasuredNode {
  const style = resolveNodeStyle(spec.kind, spec.color);
  const labelWrapChars =
    spec.kind === "formula_dark"
      ? 34
      : spec.kind === "hero"
        ? 24
        : spec.kind === "decision"
          ? 18
          : 22;

  const wrappedLabel = wrapText(spec.label, labelWrapChars);
  const wrappedSub = spec.sublabel
    ? wrapText(spec.sublabel, labelWrapChars + 4)
    : "";
  const displayText = wrappedSub
    ? `${wrappedLabel}\n${wrappedSub}`
    : wrappedLabel;

  const measured = measureTextBlock(
    displayText,
    style.fontSize,
    style.fontFamily,
    1.25
  );

  if (style.shapeType === "none") {
    // Free-floating handwritten annotation: no heavy container
    const width = Math.min(maxBoxWidth, Math.max(150, measured.width + 16));
    const height = Math.max(46, measured.height + 12);
    return {
      spec,
      stepId,
      stepIndex,
      style,
      displayText,
      width,
      height,
      textWidth: measured.width,
      textHeight: measured.height,
    };
  }

  if (style.shapeType === "diamond") {
    // Diamonds have narrower inner text area (~55%), so scale up generously
    const width = Math.min(
      maxBoxWidth,
      Math.max(210, Math.ceil(measured.width * 1.48) + 36)
    );
    const height = Math.max(118, Math.ceil(measured.height * 1.55) + 32);
    return {
      spec,
      stepId,
      stepIndex,
      style,
      displayText,
      width,
      height,
      textWidth: measured.width,
      textHeight: measured.height,
    };
  }

  const padX = spec.kind === "formula_dark" ? 48 : 38;
  const padY = spec.kind === "hero" ? 34 : 28;
  const minW =
    spec.kind === "hero"
      ? 230
      : spec.kind === "formula_dark"
        ? 280
        : 185;
  const minH =
    spec.kind === "hero"
      ? 88
      : spec.kind === "formula_dark"
        ? 84
        : 76;

  const width = Math.min(maxBoxWidth, Math.max(minW, measured.width + padX));
  const height = Math.max(minH, measured.height + padY);

  return {
    spec,
    stepId,
    stepIndex,
    style,
    displayText,
    width,
    height,
    textWidth: measured.width,
    textHeight: measured.height,
  };
}

interface PatternStructuralResult {
  placed: PlacedNode[];
  structuralElements: Array<{
    stepId: string;
    element: CompiledExcalidrawElement;
  }>;
}

function layoutRowCentered(
  nodes: MeasuredNode[],
  innerLeft: number,
  usableWidth: number,
  topY: number,
  gapX: number
): Array<{ node: MeasuredNode; x: number; y: number }> {
  const totalW =
    nodes.reduce((sum, n) => sum + n.width, 0) +
    Math.max(0, nodes.length - 1) * gapX;
  const startX = innerLeft + Math.max(0, (usableWidth - totalW) / 2);
  const maxH = nodes.reduce((m, n) => Math.max(m, n.height), 0);

  let cursorX = startX;
  return nodes.map((node) => {
    const x = cursorX;
    const y = topY + (maxH - node.height) / 2;
    cursorX += node.width + gapX;
    return { node, x, y };
  });
}

function placeNodesByPattern(params: {
  topic: ExcalidrawTopicSpec;
  measuredNodes: MeasuredNode[];
  allEdges: ExcalidrawEdgeSpec[];
  innerLeft: number;
  innerRight: number;
  usableWidth: number;
  diagramTop: number;
}): PatternStructuralResult {
  const {
    topic,
    measuredNodes,
    allEdges,
    innerLeft,
    innerRight,
    usableWidth,
    diagramTop,
  } = params;
  const gapX = BOARD_GRID.col2.minNodeGapX; // 96
  const gapY = BOARD_GRID.col2.minNodeGapY; // 72
  const centerX = innerLeft + usableWidth / 2;

  const coords = new Map<string, { x: number; y: number }>();
  const structuralElements: Array<{
    stepId: string;
    element: CompiledExcalidrawElement;
  }> = [];

  const n = measuredNodes.length;
  const pattern = topic.visualPattern;

  if (n === 0) {
    return { placed: [], structuralElements: [] };
  }

  if (pattern === "fan_out" && n >= 2) {
    const hub = measuredNodes[0];
    const targets = measuredNodes.slice(1);
    const totalTargetsH =
      targets.reduce((sum, t) => sum + t.height, 0) +
      Math.max(0, targets.length - 1) * gapY;

    const hubX = innerLeft + 24;
    const hubY = diagramTop + Math.max(0, (totalTargetsH - hub.height) / 2);
    coords.set(hub.spec.id, { x: hubX, y: hubY });

    const maxTargetW = targets.reduce((m, t) => Math.max(m, t.width), 0);
    const targetX = Math.max(
      hubX + hub.width + gapX + 64,
      innerRight - maxTargetW - 24
    );

    let curY = diagramTop;
    for (const target of targets) {
      coords.set(target.spec.id, { x: targetX, y: curY });
      curY += target.height + gapY;
    }
  } else if (pattern === "convergence" && n >= 2) {
    const inputs = measuredNodes.slice(0, n - 1);
    const sink = measuredNodes[n - 1];
    const totalInputsH =
      inputs.reduce((sum, t) => sum + t.height, 0) +
      Math.max(0, inputs.length - 1) * gapY;

    const inputX = innerLeft + 24;
    let curY = diagramTop;
    for (const inp of inputs) {
      coords.set(inp.spec.id, { x: inputX, y: curY });
      curY += inp.height + gapY;
    }

    const maxInputW = inputs.reduce((m, t) => Math.max(m, t.width), 0);
    const sinkX = Math.max(
      inputX + maxInputW + gapX + 64,
      innerRight - sink.width - 24
    );
    const sinkY = diagramTop + Math.max(0, (totalInputsH - sink.height) / 2);
    coords.set(sink.spec.id, { x: sinkX, y: sinkY });
  } else if (pattern === "compare" && n >= 2) {
    const leftNodes: MeasuredNode[] = [];
    const rightNodes: MeasuredNode[] = [];
    measuredNodes.forEach((node, idx) => {
      if (node.spec.group === "left") {
        leftNodes.push(node);
      } else if (node.spec.group === "right") {
        rightNodes.push(node);
      } else if (idx % 2 === 0) {
        leftNodes.push(node);
      } else {
        rightNodes.push(node);
      }
    });
    if (leftNodes.length === 0 && rightNodes.length > 1) {
      leftNodes.push(rightNodes.shift()!);
    }
    if (rightNodes.length === 0 && leftNodes.length > 1) {
      rightNodes.push(leftNodes.pop()!);
    }

    const halfW = (usableWidth - gapX) / 2;
    const leftCenter = innerLeft + halfW / 2;
    const rightCenter = innerRight - halfW / 2;

    let leftY = diagramTop;
    for (const node of leftNodes) {
      coords.set(node.spec.id, { x: leftCenter - node.width / 2, y: leftY });
      leftY += node.height + gapY;
    }

    let rightY = diagramTop;
    for (const node of rightNodes) {
      coords.set(node.spec.id, { x: rightCenter - node.width / 2, y: rightY });
      rightY += node.height + gapY;
    }
  } else if (pattern === "timeline") {
    if (n <= 3) {
      // Crisp horizontal timeline spine + marker dots + cards below
      const spineY = diagramTop + 20;
      const row = layoutRowCentered(
        measuredNodes,
        innerLeft,
        usableWidth,
        spineY + 46,
        gapX
      );
      for (const item of row) {
        coords.set(item.node.spec.id, { x: item.x, y: item.y });
      }
    } else {
      // Vertical timeline spine on left + dots + staggered/aligned milestone cards
      const spineX = innerLeft + 44;
      let curY = diagramTop;

      for (let i = 0; i < measuredNodes.length; i++) {
        const node = measuredNodes[i];
        const cardX = spineX + 64 + (i % 2 === 1 ? 140 : 0);
        const clampedCardX = Math.min(cardX, innerRight - node.width);
        coords.set(node.spec.id, { x: clampedCardX, y: curY });
        curY += node.height + gapY;
      }
    }
  } else if (pattern === "tree" && n >= 2) {
    // BFS depth layers from root node (using edges when available)
    const adj = new Map<string, string[]>();
    const inDeg = new Map<string, number>();
    for (const node of measuredNodes) {
      adj.set(node.spec.id, []);
      inDeg.set(node.spec.id, 0);
    }
    for (const edge of allEdges) {
      if (adj.has(edge.from) && adj.has(edge.to)) {
        adj.get(edge.from)!.push(edge.to);
        inDeg.set(edge.to, (inDeg.get(edge.to) ?? 0) + 1);
      }
    }

    const root =
      measuredNodes.find((node) => (inDeg.get(node.spec.id) ?? 0) === 0) ??
      measuredNodes[0];

    const levels: MeasuredNode[][] = [[root]];
    const visited = new Set<string>([root.spec.id]);
    let frontier = [root.spec.id];

    while (frontier.length > 0) {
      const nextIds: string[] = [];
      for (const id of frontier) {
        for (const childId of adj.get(id) ?? []) {
          if (!visited.has(childId)) {
            visited.add(childId);
            nextIds.push(childId);
          }
        }
      }
      if (nextIds.length === 0) break;
      const layer = nextIds
        .map((id) => measuredNodes.find((m) => m.spec.id === id))
        .filter((m): m is MeasuredNode => Boolean(m));
      if (layer.length > 0) levels.push(layer);
      frontier = nextIds;
    }

    // Any disconnected nodes go cleanly into level 1 (or a balanced level 2)
    const remaining = measuredNodes.filter((m) => !visited.has(m.spec.id));
    if (remaining.length > 0) {
      if (levels.length === 1) {
        if (remaining.length <= 3) {
          levels.push(remaining);
        } else {
          levels.push(remaining.slice(0, 2));
          levels.push(remaining.slice(2));
        }
      } else {
        levels.push(remaining);
      }
    }

    let curY = diagramTop;
    for (const layer of levels) {
      // Split any layer with > 3 nodes into 2 sub-rows so nothing cramps horizontally
      const subRows: MeasuredNode[][] =
        layer.length <= 3
          ? [layer]
          : [layer.slice(0, Math.ceil(layer.length / 2)), layer.slice(Math.ceil(layer.length / 2))];

      for (const subRow of subRows) {
        const rowPlaced = layoutRowCentered(
          subRow,
          innerLeft,
          usableWidth,
          curY,
          gapX
        );
        let rowMaxH = 0;
        for (const item of rowPlaced) {
          coords.set(item.node.spec.id, { x: item.x, y: item.y });
          rowMaxH = Math.max(rowMaxH, item.node.height);
        }
        curY += rowMaxH + gapY + 24;
      }
    }
  } else if (pattern === "cycle" && n >= 2) {
    // Spacious elliptical ring layout (top -> right -> bottom -> left)
    const rx = n <= 3 ? 280 : 340;
    const ry = n <= 3 ? 130 : 165;
    const maxNodeH = measuredNodes.reduce((m, nd) => Math.max(m, nd.height), 0);
    const cy = diagramTop + ry + maxNodeH / 2 + 12;

    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const node = measuredNodes[i];
      const cx = centerX + rx * Math.cos(angle);
      const ny = cy + ry * Math.sin(angle);
      coords.set(node.spec.id, {
        x: cx - node.width / 2,
        y: ny - node.height / 2,
      });
    }
  } else if (pattern === "formula_breakdown" && n >= 2) {
    // Prominent formula/hero node centered at top, annotated parts fanned below
    const formulaIdx = measuredNodes.findIndex(
      (m) => m.spec.kind === "formula_dark"
    );
    const heroIdx = formulaIdx !== -1 ? formulaIdx : 0;
    const heroNode = measuredNodes[heroIdx];
    const parts = measuredNodes.filter((_, idx) => idx !== heroIdx);

    coords.set(heroNode.spec.id, {
      x: centerX - heroNode.width / 2,
      y: diagramTop,
    });

    const partsTop = diagramTop + heroNode.height + gapY + 32;
    const subRows: MeasuredNode[][] =
      parts.length <= 3
        ? [parts]
        : [
            parts.slice(0, Math.ceil(parts.length / 2)),
            parts.slice(Math.ceil(parts.length / 2)),
          ];

    let curY = partsTop;
    for (const subRow of subRows) {
      const rowPlaced = layoutRowCentered(
        subRow,
        innerLeft,
        usableWidth,
        curY,
        gapX
      );
      let maxH = 0;
      for (const item of rowPlaced) {
        coords.set(item.node.spec.id, { x: item.x, y: item.y });
        maxH = Math.max(maxH, item.node.height);
      }
      curY += maxH + gapY;
    }
  } else {
    // "flow" (default) — crisp 1-row (<=3 nodes) or 2-row staged assembly line (4..6 nodes)
    const rows: MeasuredNode[][] =
      n <= 3
        ? [measuredNodes]
        : [
            measuredNodes.slice(0, Math.ceil(n / 2)),
            measuredNodes.slice(Math.ceil(n / 2)),
          ];

    let curY = diagramTop;
    for (const rowNodes of rows) {
      const rowPlaced = layoutRowCentered(
        rowNodes,
        innerLeft,
        usableWidth,
        curY,
        gapX
      );
      let maxH = 0;
      for (const item of rowPlaced) {
        coords.set(item.node.spec.id, { x: item.x, y: item.y });
        maxH = Math.max(maxH, item.node.height);
      }
      curY += maxH + gapY + 20;
    }
  }

  // Build PlacedNode list & clamp horizontally inside Col 2 safe bounds
  const placed: PlacedNode[] = measuredNodes.map((node) => {
    const pos = coords.get(node.spec.id) ?? { x: innerLeft, y: diagramTop };
    const clampedX = Math.max(
      innerLeft,
      Math.min(innerRight - node.width, pos.x)
    );
    const clampedY = Math.max(diagramTop, pos.y);
    return {
      ...node,
      x: Math.round(clampedX),
      y: Math.round(clampedY),
      primaryElementId: node.spec.id,
      isBindableShape: node.style.shapeType !== "none",
    };
  });

  // Deterministic AABB Repulsion Safety Pass:
  // Guarantees ZERO overlaps and >= 96px horizontal OR >= 72px vertical clearance
  // while keeping every node strictly inside [innerLeft, innerRight].
  const maxPasses = 48;
  for (let pass = 0; pass < maxPasses; pass++) {
    let moved = false;

    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];

        const overlapX =
          Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY =
          Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);

        // Already clear horizontally (>= gapX) or vertically (>= gapY)?
        if (-overlapX >= gapX || -overlapY >= gapY) {
          continue;
        }

        const needX = gapX + overlapX;
        const needY = gapY + overlapY;

        // Try horizontal separation first only if both fit comfortably inside Col 2
        const leftBox = a.x <= b.x ? a : b;
        const rightBox = a.x <= b.x ? b : a;
        const canPushRight =
          rightBox.x + needX + rightBox.width <= innerRight;
        const canSplitHorizontal =
          leftBox.x - needX / 2 >= innerLeft &&
          rightBox.x + needX / 2 + rightBox.width <= innerRight;

        if (needX <= needY && (canPushRight || canSplitHorizontal)) {
          if (canSplitHorizontal) {
            leftBox.x = Math.round(leftBox.x - needX / 2);
            rightBox.x = Math.round(rightBox.x + needX / 2);
          } else {
            rightBox.x = Math.round(rightBox.x + needX);
          }
          moved = true;
        } else {
          // Push lower box downward (unbounded vertically; topic frame expands to fit)
          const lower = a.y <= b.y ? b : a;
          lower.y = Math.round(lower.y + needY);
          moved = true;
        }
      }
    }

    // Re-clamp horizontal bounds & top floor after each pass
    for (const box of placed) {
      box.x = Math.max(innerLeft, Math.min(innerRight - box.width, box.x));
      box.y = Math.max(diagramTop, box.y);
    }

    if (!moved) break;
  }

  // Emit structural lines/dots AFTER repulsion so alignment is pixel-exact
  if (pattern === "compare" && placed.length >= 2) {
    const minY = placed.reduce((m, p) => Math.min(m, p.y), Infinity);
    const maxY = placed.reduce((m, p) => Math.max(m, p.y + p.height), 0);
    structuralElements.push({
      stepId: placed[0].stepId,
      element: makeLineElement({
        id: `t${topic.topicNumber}_compare_divider`,
        x: centerX,
        y: minY - 12,
        points: [
          [0, 0],
          [0, Math.max(140, maxY - minY + 24)],
        ],
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 2,
        strokeStyle: "dashed",
        customData: {
          source: "ai_plan",
          topicNumber: topic.topicNumber,
          stepId: placed[0].stepId,
        },
      }),
    });
  } else if (pattern === "timeline" && placed.length >= 2) {
    const allRoughlyHorizontal =
      placed.length <= 3 &&
      Math.max(...placed.map((p) => p.y)) - Math.min(...placed.map((p) => p.y)) <
        60;

    if (allRoughlyHorizontal) {
      const spineY = Math.max(diagramTop + 12, Math.min(...placed.map((p) => p.y)) - 44);
      const xs = placed.map((p) => p.x + p.width / 2);
      const minCenterX = Math.min(...xs);
      const maxCenterX = Math.max(...xs);

      structuralElements.push({
        stepId: placed[0].stepId,
        element: makeLineElement({
          id: `t${topic.topicNumber}_timeline_spine`,
          x: Math.max(innerLeft + 16, minCenterX - 30),
          y: spineY,
          points: [
            [0, 0],
            [Math.max(120, maxCenterX - minCenterX + 60), 0],
          ],
          strokeColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 3,
          customData: {
            source: "ai_plan",
            topicNumber: topic.topicNumber,
            stepId: placed[0].stepId,
          },
        }),
      });

      for (const p of placed) {
        const cx = p.x + p.width / 2;
        structuralElements.push({
          stepId: p.stepId,
          element: makeDotElement({
            id: `${p.spec.id}_dot`,
            cx,
            cy: spineY,
            size: 16,
            color: EXCALIDRAW_PALETTE.coral,
            customData: {
              source: "ai_plan",
              topicNumber: topic.topicNumber,
              stepId: p.stepId,
              nodeId: p.spec.id,
            },
          }),
        });
        structuralElements.push({
          stepId: p.stepId,
          element: makeLineElement({
            id: `${p.spec.id}_tick`,
            x: cx,
            y: spineY + 8,
            points: [
              [0, 0],
              [0, Math.max(12, p.y - spineY - 12)],
            ],
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            strokeWidth: 1.5,
            strokeStyle: "dashed",
            customData: {
              source: "ai_plan",
              topicNumber: topic.topicNumber,
              stepId: p.stepId,
            },
          }),
        });
      }
    } else {
      const spineX = innerLeft + 24;
      const dotYs = placed.map((p) => p.y + p.height / 2);
      const minDotY = Math.min(...dotYs);
      const maxDotY = Math.max(...dotYs);

      structuralElements.push({
        stepId: placed[0].stepId,
        element: makeLineElement({
          id: `t${topic.topicNumber}_timeline_spine`,
          x: spineX,
          y: minDotY,
          points: [
            [0, 0],
            [0, Math.max(40, maxDotY - minDotY)],
          ],
          strokeColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 3,
          customData: {
            source: "ai_plan",
            topicNumber: topic.topicNumber,
            stepId: placed[0].stepId,
          },
        }),
      });

      for (const p of placed) {
        const dotY = p.y + p.height / 2;
        structuralElements.push({
          stepId: p.stepId,
          element: makeDotElement({
            id: `${p.spec.id}_dot`,
            cx: spineX,
            cy: dotY,
            size: 16,
            color: EXCALIDRAW_PALETTE.coral,
            customData: {
              source: "ai_plan",
              topicNumber: topic.topicNumber,
              stepId: p.stepId,
              nodeId: p.spec.id,
            },
          }),
        });
        if (p.x > spineX + 18) {
          structuralElements.push({
            stepId: p.stepId,
            element: makeLineElement({
              id: `${p.spec.id}_tick`,
              x: spineX + 8,
              y: dotY,
              points: [
                [0, 0],
                [p.x - spineX - 14, 0],
              ],
              strokeColor: EXCALIDRAW_PALETTE.mutedInk,
              strokeWidth: 1.5,
              strokeStyle: "dashed",
              customData: {
                source: "ai_plan",
                topicNumber: topic.topicNumber,
                stepId: p.stepId,
              },
            }),
          });
        }
      }
    }
  }

  return { placed, structuralElements };
}

function getBoxCenter(box: BoardBounds): { cx: number; cy: number } {
  return { cx: box.x + box.width / 2, cy: box.y + box.height / 2 };
}

/**
 * Computes exact perimeter intersection point from the center of `box`
 * along direction `(dx, dy)` plus `gap` pixels outward.
 */
function perimeterPoint(
  box: BoardBounds,
  shapeType: "rectangle" | "diamond" | "ellipse" | "none",
  dx: number,
  dy: number,
  gap: number
): { x: number; y: number } {
  const { cx, cy } = getBoxCenter(box);
  const hw = Math.max(1, box.width / 2);
  const hh = Math.max(1, box.height / 2);
  const len = Math.hypot(dx, dy);
  if (len < 0.001) {
    return { x: cx + hw + gap, y: cy };
  }

  const ux = dx / len;
  const uy = dy / len;

  let t = 1;
  if (shapeType === "ellipse") {
    t = 1 / Math.hypot(ux / hw, uy / hh);
  } else if (shapeType === "diamond") {
    t = 1 / (Math.abs(ux) / hw + Math.abs(uy) / hh);
  } else {
    const tx = Math.abs(ux) > 0.0001 ? hw / Math.abs(ux) : Infinity;
    const ty = Math.abs(uy) > 0.0001 ? hh / Math.abs(uy) : Infinity;
    t = Math.min(tx, ty);
  }

  return {
    x: cx + ux * (t + gap),
    y: cy + uy * (t + gap),
  };
}

function computeBoundsForElements(
  elements: CompiledExcalidrawElement[],
  padding = 0
): BoardBounds | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    if (el.points && el.points.length > 0) {
      for (const [px, py] of el.points) {
        minX = Math.min(minX, el.x + px);
        minY = Math.min(minY, el.y + py);
        maxX = Math.max(maxX, el.x + px);
        maxY = Math.max(maxY, el.y + py);
      }
    } else {
      minX = Math.min(minX, el.x);
      minY = Math.min(minY, el.y);
      maxX = Math.max(maxX, el.x + el.width);
      maxY = Math.max(maxY, el.y + el.height);
    }
  }

  if (!Number.isFinite(minX)) return null;

  return {
    x: Math.round(minX - padding),
    y: Math.round(minY - padding),
    width: Math.round(Math.max(40, maxX - minX + padding * 2)),
    height: Math.round(Math.max(40, maxY - minY + padding * 2)),
  };
}

// ---------------------------------------------------------------------------
// Main 3-Column Teaching Plan Compiler (`compileExcalidrawPlan`)
// ---------------------------------------------------------------------------

export function compileExcalidrawPlan(
  plan: ExcalidrawTeachingPlan
): CompiledExcalidrawBundle {
  if (!plan.topics || plan.topics.length === 0) {
    return {
      elements: [],
      topics: [],
      totalBounds: {
        x: 0,
        y: BOARD_GRID.startY,
        width: BOARD_GRID.col2.endX,
        height: 400,
      },
    };
  }

  const allElements: CompiledExcalidrawElement[] = [];
  const compiledTopics: CompiledTopicLayout[] = [];

  const innerLeft = BOARD_GRID.col2.x + BOARD_GRID.col2.innerPadding; // 252
  const innerRight = BOARD_GRID.col2.endX - BOARD_GRID.col2.innerPadding; // 1288
  const usableWidth = innerRight - innerLeft; // 1036
  const maxBoxWidth = Math.floor((usableWidth - BOARD_GRID.col2.minNodeGapX) / 2);

  let currentTopicY: number = BOARD_GRID.startY;
  let prevSpineAnchorY: number | null = null;

  for (let tIdx = 0; tIdx < plan.topics.length; tIdx++) {
    const topic = plan.topics[tIdx];
    const topicNumber = topic.topicNumber;
    const topicPadNum = String(topicNumber).padStart(2, "0");

    // 1. Collect all nodes & edges across steps in presentation order
    const measuredNodes: MeasuredNode[] = [];
    const allTopicEdges: ExcalidrawEdgeSpec[] = [];

    for (let sIdx = 0; sIdx < topic.steps.length; sIdx++) {
      const step = topic.steps[sIdx];
      for (const node of step.nodes) {
        measuredNodes.push(measureNodeSpec(node, step.stepId, sIdx, maxBoxWidth));
      }
      for (const edge of step.edges) {
        allTopicEdges.push(edge);
      }
    }

    const diagramTop =
      currentTopicY + BOARD_GRID.col2.headerHeight + 48;

    // 2. Run pattern placement + zero-overlap repulsion pass
    const { placed, structuralElements } = placeNodesByPattern({
      topic,
      measuredNodes,
      allEdges: allTopicEdges,
      innerLeft,
      innerRight,
      usableWidth,
      diagramTop,
    });

    const placedById = new Map<string, PlacedNode>();
    for (const p of placed) {
      placedById.set(p.spec.id, p);
    }

    let lowestDiagramY = placed.reduce(
      (maxY, p) => Math.max(maxY, p.y + p.height),
      diagramTop + 120
    );

    // 3. Emit Diagram Nodes, Doodles, Arrows, Pencil Marks & Handwritten TA Notes per step
    // (Run BEFORE sizing the frame & Takeaway strip so handwritten margin notes expand the frame cleanly!)
    const elementById = new Map<string, CompiledExcalidrawElement>();
    const stepElementsMap = new Map<string, CompiledExcalidrawElement[]>();
    for (const step of topic.steps) {
      stepElementsMap.set(step.stepId, []);
    }

    // Add structural elements (timeline spines/dots, compare dividers) into their owning step
    for (const se of structuralElements) {
      const bucket = stepElementsMap.get(se.stepId);
      if (bucket) {
        bucket.push(se.element);
      }
      elementById.set(se.element.id, se.element);
    }

    // Emit nodes (with authentic hand-drawn roughness + optional domain doodle sketches)
    for (const node of placed) {
      const bucket = stepElementsMap.get(node.stepId)!;
      const customData: ExcalidrawCustomData = {
        source: "ai_plan",
        topicNumber,
        stepId: node.stepId,
        nodeId: node.spec.id,
      };

      if (!node.isBindableShape) {
        // Free-floating Virgil handwritten annotation (no box!)
        const textEl = makeTextElement({
          id: node.spec.id,
          x: node.x + 8,
          y: node.y + 6,
          width: node.width - 16,
          height: node.height - 12,
          text: node.displayText,
          fontSize: node.style.fontSize,
          fontFamily: node.style.fontFamily,
          strokeColor: node.style.stroke,
          textAlign: "left",
          verticalAlign: "top",
          containerId: null,
          customData,
        });
        bucket.push(textEl);
        elementById.set(textEl.id, textEl);
      } else {
        const textId = `${node.spec.id}_text`;
        const shapeEl = makeBaseElement({
          id: node.spec.id,
          type: node.style.shapeType === "diamond" ? "diamond" : "rectangle",
          x: node.x,
          y: node.y,
          width: node.width,
          height: node.height,
          strokeColor: node.style.stroke,
          backgroundColor: node.style.bg,
          fillStyle: node.spec.kind === "callout" ? "hachure" : "solid",
          strokeWidth: node.style.strokeWidth,
          strokeStyle: node.style.strokeStyle,
          roughness: node.spec.kind === "formula_dark" ? 1 : 1.4,
          roundness:
            node.style.shapeType === "diamond" ? { type: 2 } : { type: 3 },
          boundElements: [{ id: textId, type: "text" }],
          customData,
        });

        const textEl = makeTextElement({
          id: textId,
          x: node.x + Math.max(8, (node.width - node.textWidth) / 2),
          y: node.y + Math.max(8, (node.height - node.textHeight) / 2),
          width: Math.min(node.width - 16, node.textWidth),
          height: Math.min(node.height - 16, node.textHeight),
          text: node.displayText,
          fontSize: node.style.fontSize,
          fontFamily: node.style.fontFamily,
          strokeColor: node.style.text,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: shapeEl.id,
          customData,
        });

        bucket.push(shapeEl, textEl);
        elementById.set(shapeEl.id, shapeEl);
        elementById.set(textEl.id, textEl);
      }

      if (node.spec.doodle) {
        const doodleEls = emitNodeDoodleElements({
          doodle: node.spec.doodle,
          target: node,
          topicNumber,
          stepId: node.stepId,
        });
        for (const dEl of doodleEls) {
          bucket.push(dEl);
          elementById.set(dEl.id, dEl);
        }
      }
    }

    // Track bidirectional edge pairs so reverse arrows bow cleanly instead of overlapping
    const edgePairSet = new Set(allTopicEdges.map((e) => `${e.from}->${e.to}`));

    for (const step of topic.steps) {
      const bucket = stepElementsMap.get(step.stepId)!;
      for (const edge of step.edges) {
        const fromNode = placedById.get(edge.from);
        const toNode = placedById.get(edge.to);
        if (!fromNode || !toNode) continue;

        const fromCenter = getBoxCenter(fromNode);
        const toCenter = getBoxCenter(toNode);
        const dx = toCenter.cx - fromCenter.cx;
        const dy = toCenter.cy - fromCenter.cy;

        const startPt = perimeterPoint(
          fromNode,
          fromNode.style.shapeType,
          dx,
          dy,
          6
        );
        const endPt = perimeterPoint(
          toNode,
          toNode.style.shapeType,
          -dx,
          -dy,
          6
        );

        const relEndX = Math.round(endPt.x - startPt.x);
        const relEndY = Math.round(endPt.y - startPt.y);

        const hasReverse = edgePairSet.has(`${edge.to}->${edge.from}`);
        const dist = Math.max(1, Math.hypot(relEndX, relEndY));
        const unitPerpX = -relEndY / dist;
        const unitPerpY = relEndX / dist;

        // Detect if the straight segment cuts across any 3rd node's bounding box
        const intersectingObstacles = placed.filter((other) => {
          if (other.spec.id === fromNode.spec.id || other.spec.id === toNode.spec.id) {
            return false;
          }
          const pad = 20;
          const minX = other.x - pad;
          const maxX = other.x + other.width + pad;
          const minY = other.y - pad;
          const maxY = other.y + other.height + pad;
          for (let s = 1; s <= 9; s += 1) {
            const t = s / 10;
            const px = startPt.x + relEndX * t;
            const py = startPt.y + relEndY * t;
            if (px >= minX && px <= maxX && py >= minY && py <= maxY) {
              return true;
            }
          }
          return false;
        });

        let points: Array<[number, number]>;
        if (hasReverse) {
          const perpX = unitPerpX * 42;
          const perpY = unitPerpY * 42;
          points = [
            [0, 0],
            [Math.round(relEndX / 2 + perpX), Math.round(relEndY / 2 + perpY)],
            [relEndX, relEndY],
          ];
        } else if (intersectingObstacles.length > 0) {
          const midAbsX = startPt.x + relEndX / 2;
          const midAbsY = startPt.y + relEndY / 2;
          let avgSignedSide = 0;
          let maxHalfSpan = 48;
          for (const obs of intersectingObstacles) {
            const obsCx = obs.x + obs.width / 2;
            const obsCy = obs.y + obs.height / 2;
            avgSignedSide +=
              (obsCx - midAbsX) * unitPerpX + (obsCy - midAbsY) * unitPerpY;
            maxHalfSpan = Math.max(
              maxHalfSpan,
              Math.abs(unitPerpX) * (obs.width / 2) +
                Math.abs(unitPerpY) * (obs.height / 2)
            );
          }
          const bowDir = avgSignedSide >= 0 ? -1 : 1;
          const bowDist = Math.min(135, Math.max(58, Math.round(maxHalfSpan + 36)));
          points = [
            [0, 0],
            [
              Math.round(relEndX / 2 + unitPerpX * bowDist * bowDir),
              Math.round(relEndY / 2 + unitPerpY * bowDist * bowDir),
            ],
            [relEndX, relEndY],
          ];
        } else {
          points = [
            [0, 0],
            [relEndX, relEndY],
          ];
        }

        const xs = points.map((p) => p[0]);
        const ys = points.map((p) => p[1]);
        const arrowWidth = Math.max(...xs) - Math.min(...xs);
        const arrowHeight = Math.max(...ys) - Math.min(...ys);

        const arrowLabelId = edge.label ? `${edge.id}_label` : null;
        const arrowCustomData: ExcalidrawCustomData = {
          source: "ai_plan",
          topicNumber,
          stepId: step.stepId,
        };

        const arrowEl: CompiledExcalidrawElement = {
          ...makeBaseElement({
            id: edge.id,
            type: "arrow",
            x: startPt.x,
            y: startPt.y,
            width: arrowWidth,
            height: arrowHeight,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            backgroundColor: "transparent",
            strokeWidth: 2.2,
            strokeStyle: edge.style === "dashed" ? "dashed" : "solid",
            roughness: 1.3,
            roundness: { type: 2 },
            boundElements: arrowLabelId
              ? [{ id: arrowLabelId, type: "text" }]
              : null,
            customData: arrowCustomData,
          }),
          points,
          lastCommittedPoint: null,
          startBinding: fromNode.isBindableShape
            ? {
                elementId: fromNode.primaryElementId,
                focus: 0,
                gap: 6,
                fixedPoint: null,
              }
            : null,
          endBinding: toNode.isBindableShape
            ? {
                elementId: toNode.primaryElementId,
                focus: 0,
                gap: 6,
                fixedPoint: null,
              }
            : null,
          startArrowhead: null,
          endArrowhead: "arrow",
        };

        if (fromNode.isBindableShape) {
          const fromEl = elementById.get(fromNode.primaryElementId);
          if (fromEl) {
            fromEl.boundElements = [
              ...(fromEl.boundElements ?? []),
              { id: arrowEl.id, type: "arrow" },
            ];
          }
        }
        if (toNode.isBindableShape) {
          const toEl = elementById.get(toNode.primaryElementId);
          if (toEl) {
            toEl.boundElements = [
              ...(toEl.boundElements ?? []),
              { id: arrowEl.id, type: "arrow" },
            ];
          }
        }

        bucket.push(arrowEl);
        elementById.set(arrowEl.id, arrowEl);

        if (edge.label && arrowLabelId) {
          const spanChars =
            Math.abs(relEndX) >= Math.abs(relEndY)
              ? Math.max(8, Math.min(14, Math.floor((dist - 22) / 8.2)))
              : 14;
          const wrappedEdgeLabel = wrapText(edge.label, spanChars);
          const lblMeasured = measureTextBlock(
            wrappedEdgeLabel,
            12,
            EXCALIDRAW_FONT_FAMILY.VIRGIL,
            1.18
          );
          const midPt = points.length === 3 ? points[1] : [relEndX / 2, relEndY / 2];
          const labelEl = makeTextElement({
            id: arrowLabelId,
            x: startPt.x + midPt[0] - lblMeasured.width / 2,
            y: startPt.y + midPt[1] - lblMeasured.height / 2 - 14,
            width: lblMeasured.width,
            height: lblMeasured.height,
            text: wrappedEdgeLabel,
            fontSize: 12,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "center",
            verticalAlign: "middle",
            containerId: arrowEl.id,
            customData: arrowCustomData,
          });
          bucket.push(labelEl);
          elementById.set(labelEl.id, labelEl);
        }
      }
    }

    // Emit Real Pencil/Highlighter Freedraw Marks & Unboxed Handwritten TA Margin Notes
    const occupiedBoxes: BoardBounds[] = placed.map((p) => ({
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
    }));

    let markIdx = 0;
    let noteIdx = 0;
    for (const step of topic.steps) {
      const bucket = stepElementsMap.get(step.stepId)!;

      // Guarantee at least one organic pencil underline on the hero node of Step 0
      // even for older cached plans that didn't include explicit pencilMarks
      const explicitMarks = step.pencilMarks ?? [];
      const effectiveMarks: ExcalidrawPencilMarkSpec[] =
        explicitMarks.length > 0
          ? explicitMarks
          : step.stepId.endsWith("_s1") && step.nodes[0]
            ? [
                {
                  targetNodeId: step.nodes[0].id,
                  kind: "underline",
                  color: "coral",
                },
              ]
            : [];

      for (const mark of effectiveMarks) {
        const target = placedById.get(mark.targetNodeId);
        if (!target) continue;
        markIdx++;
        const markEls = emitPencilMarkElements({
          idPrefix: `t${topicNumber}_pm${markIdx}`,
          mark,
          target,
          topicNumber,
          stepId: step.stepId,
        });
        for (const el of markEls) {
          bucket.push(el);
          elementById.set(el.id, el);
          lowestDiagramY = Math.max(lowestDiagramY, el.y + el.height + 6);
        }
      }

      for (const note of step.handwrittenNotes ?? []) {
        const target = placedById.get(note.targetNodeId);
        if (!target) continue;
        noteIdx++;
        const { elements: noteEls, bounds: noteBounds } =
          emitHandwrittenNoteElements({
            idPrefix: `t${topicNumber}_hn${noteIdx}`,
            note,
            target,
            occupiedBoxes,
            innerLeft,
            innerRight,
            topicNumber,
            stepId: step.stepId,
          });
        occupiedBoxes.push(noteBounds);
        lowestDiagramY = Math.max(
          lowestDiagramY,
          noteBounds.y + noteBounds.height + 8
        );
        for (const el of noteEls) {
          bucket.push(el);
          elementById.set(el.id, el);
        }
      }
    }

    // 4. Size Key Takeaway Strip & Topic Section Container dynamically (after handwritten notes!)
    const takeawayWrapped = wrapText(
      `★ Key Takeaway: ${topic.keyTakeaway}`,
      88
    );
    const takeawayMeasured = measureTextBlock(
      takeawayWrapped,
      15,
      EXCALIDRAW_FONT_FAMILY.NUNITO,
      1.3
    );
    const takeawayW = BOARD_GRID.col2.width - 96; // 1084
    const takeawayH = Math.max(
      BOARD_GRID.col2.takeawayHeight,
      takeawayMeasured.height + 28
    );
    const takeawayX = BOARD_GRID.col2.x + 48;
    const takeawayY = lowestDiagramY + 46;

    const frameHeight = Math.max(
      360,
      takeawayY + takeawayH + 40 - currentTopicY
    );
    const frameBounds: BoardBounds = {
      x: BOARD_GRID.col2.x,
      y: currentTopicY,
      width: BOARD_GRID.col2.width,
      height: frameHeight,
    };

    // 5. Emit Col 1 Left Chapter Spine (badge + slide range pill + rail)
    const spineElements: CompiledExcalidrawElement[] = [];
    const badgeW = 96;
    const badgeH = 58;
    const badgeX = Math.round(BOARD_GRID.col1.railX - badgeW / 2); // 20
    const badgeY = currentTopicY + 10;

    if (prevSpineAnchorY !== null && badgeY > prevSpineAnchorY + 8) {
      spineElements.push(
        makeLineElement({
          id: `t${topicNumber}_spine_rail`,
          x: BOARD_GRID.col1.railX,
          y: prevSpineAnchorY,
          points: [
            [0, 0],
            [0, badgeY - prevSpineAnchorY - 6],
          ],
          strokeColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 3,
          strokeStyle: "dashed",
          customData: { source: "ai_spine", topicNumber },
        })
      );
    }

    const badgeId = `t${topicNumber}_spine_badge`;
    const badgeTextId = `t${topicNumber}_spine_badge_text`;
    const badgeGroupId = `grp_spine_${topicNumber}`;

    spineElements.push(
      makeBaseElement({
        id: badgeId,
        type: "rectangle",
        x: badgeX,
        y: badgeY,
        width: badgeW,
        height: badgeH,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        backgroundColor: EXCALIDRAW_PALETTE.coral,
        strokeWidth: 2,
        roughness: 1,
        roundness: { type: 3 },
        groupIds: [badgeGroupId],
        boundElements: [{ id: badgeTextId, type: "text" }],
        customData: { source: "ai_spine", topicNumber },
      }),
      makeTextElement({
        id: badgeTextId,
        x: badgeX + 12,
        y: badgeY + 14,
        width: badgeW - 24,
        height: 30,
        text: topicPadNum,
        fontSize: 24,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.cream,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: badgeId,
        groupIds: [badgeGroupId],
        customData: { source: "ai_spine", topicNumber },
      })
    );

    const pillW = 120;
    const pillH = 30;
    const pillX = Math.round(BOARD_GRID.col1.railX - pillW / 2); // 8
    const pillY = badgeY + badgeH + 10;
    const pillId = `t${topicNumber}_spine_slides`;
    const pillTextId = `t${topicNumber}_spine_slides_text`;
    const slideRangeLabel = formatSlideRangeLabel(topic.slideNumbers);

    spineElements.push(
      makeBaseElement({
        id: pillId,
        type: "rectangle",
        x: pillX,
        y: pillY,
        width: pillW,
        height: pillH,
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        backgroundColor: EXCALIDRAW_PALETTE.cream,
        strokeWidth: 1.5,
        roundness: { type: 3 },
        groupIds: [badgeGroupId],
        boundElements: [{ id: pillTextId, type: "text" }],
        customData: { source: "ai_spine", topicNumber },
      }),
      makeTextElement({
        id: pillTextId,
        x: pillX + 6,
        y: pillY + 6,
        width: pillW - 12,
        height: 18,
        text: slideRangeLabel,
        fontSize: 12,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.mutedInk,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: pillId,
        groupIds: [badgeGroupId],
        customData: { source: "ai_spine", topicNumber },
      })
    );

    prevSpineAnchorY = pillY + pillH + 6;

    // 6. Emit Col 2 Topic Section Container + Header + Hand-Drawn Coral Underline
    const frameElements: CompiledExcalidrawElement[] = [];
    const headerTitle = `${topicPadNum} · ${topic.title}`;
    const headerMeasured = measureTextBlock(
      headerTitle,
      24,
      EXCALIDRAW_FONT_FAMILY.NUNITO,
      1.2
    );
    const titleUnderlineSpan = Math.min(
      frameBounds.width - 100,
      Math.max(140, headerMeasured.width)
    );

    frameElements.push(
      makeBaseElement({
        id: `t${topicNumber}_frame_box`,
        type: "rectangle",
        x: frameBounds.x,
        y: frameBounds.y,
        width: frameBounds.width,
        height: frameBounds.height,
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        backgroundColor: EXCALIDRAW_PALETTE.cream,
        strokeWidth: 2,
        strokeStyle: "dashed",
        roughness: 0.8,
        roundness: { type: 3 },
        customData: { source: "ai_frame", topicNumber },
      }),
      makeTextElement({
        id: `t${topicNumber}_frame_title`,
        x: frameBounds.x + 36,
        y: frameBounds.y + 20,
        width: Math.min(frameBounds.width - 72, headerMeasured.width + 24),
        height: 34,
        text: headerTitle,
        fontSize: 24,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "top",
        customData: { source: "ai_frame", topicNumber },
      }),
      makeFreedrawElement({
        id: `t${topicNumber}_frame_title_pen`,
        x: frameBounds.x + 36,
        y: frameBounds.y + 56,
        points: [
          [0, 1],
          [titleUnderlineSpan * 0.25, -1.5],
          [titleUnderlineSpan * 0.5, 1.5],
          [titleUnderlineSpan * 0.75, -1],
          [titleUnderlineSpan, 1],
        ],
        strokeColor: EXCALIDRAW_PALETTE.coral,
        strokeWidth: 2.6,
        opacity: 85,
        customData: { source: "ai_frame", topicNumber },
      }),
      makeLineElement({
        id: `t${topicNumber}_frame_divider`,
        x: frameBounds.x + 36,
        y: frameBounds.y + BOARD_GRID.col2.headerHeight,
        points: [
          [0, 0],
          [frameBounds.width - 72, 0],
        ],
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 1.5,
        strokeStyle: "solid",
        customData: { source: "ai_frame", topicNumber },
      })
    );

    // 7. Emit Bottom Key Takeaway Strip
    const takeawayBoxId = `t${topicNumber}_takeaway_box`;
    const takeawayTextId = `t${topicNumber}_takeaway_text`;
    const takeawayElements: CompiledExcalidrawElement[] = [
      makeBaseElement({
        id: takeawayBoxId,
        type: "rectangle",
        x: takeawayX,
        y: takeawayY,
        width: takeawayW,
        height: takeawayH,
        strokeColor: EXCALIDRAW_PALETTE.butter,
        backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
        strokeWidth: 2,
        roundness: { type: 3 },
        boundElements: [{ id: takeawayTextId, type: "text" }],
        customData: { source: "ai_takeaway", topicNumber },
      }),
      makeTextElement({
        id: takeawayTextId,
        x: takeawayX + 20,
        y: takeawayY + Math.max(8, (takeawayH - takeawayMeasured.height) / 2),
        width: takeawayW - 40,
        height: takeawayMeasured.height,
        text: takeawayWrapped,
        fontSize: 15,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: takeawayBoxId,
        lineHeight: 1.3,
        customData: { source: "ai_takeaway", topicNumber },
      }),
    ];

    // 8. Build CompiledStepSlice[] with exact elementIds & focusBounds
    const compiledSteps: CompiledStepSlice[] = topic.steps.map((step) => {
      const sliceElements = stepElementsMap.get(step.stepId) ?? [];
      const focusBounds =
        computeBoundsForElements(sliceElements, 64) ?? frameBounds;

      return {
        stepId: step.stepId,
        spokenLine: step.spokenLine,
        almyMood: mapPlanStepMoodToStageMood(step.almyMood),
        elementIds: sliceElements.map((el) => el.id),
        focusBounds,
      };
    });

    // Order elements cleanly back-to-front: frame -> spine -> steps -> takeaway
    allElements.push(...frameElements, ...spineElements);
    for (const step of topic.steps) {
      allElements.push(...(stepElementsMap.get(step.stepId) ?? []));
    }
    allElements.push(...takeawayElements);

    compiledTopics.push({
      topicNumber,
      title: topic.title,
      slideNumbers: topic.slideNumbers,
      visualPattern: topic.visualPattern,
      keyTakeaway: topic.keyTakeaway,
      quickPopCheck: topic.quickPopCheck ?? null,
      writtenCheck: topic.writtenCheck ?? null,
      guidedCheckPrompt: topic.guidedCheckPrompt,
      teachBackPrompt: topic.teachBackPrompt,
      keyCriteria: topic.keyCriteria,
      frameBounds,
      spineElementIds: spineElements.map((e) => e.id),
      frameElementIds: frameElements.map((e) => e.id),
      takeawayElementIds: takeawayElements.map((e) => e.id),
      steps: compiledSteps,
    });

    currentTopicY += frameHeight + BOARD_GRID.col2.topicGapY;
  }

  const totalHeight =
    compiledTopics.length > 0
      ? compiledTopics[compiledTopics.length - 1].frameBounds.y +
        compiledTopics[compiledTopics.length - 1].frameBounds.height -
        BOARD_GRID.startY
      : 400;

  return {
    elements: allElements,
    topics: compiledTopics,
    totalBounds: {
      x: 0,
      y: BOARD_GRID.startY,
      width: BOARD_GRID.col2.endX,
      height: Math.max(400, totalHeight),
    },
  };
}

// ---------------------------------------------------------------------------
// Col 3 Dedicated Right-Margin Q&A Allocator (`allocateQaMarginSlot`)
// ---------------------------------------------------------------------------

export interface AllocateQaMarginSlotParams {
  qaId: string;
  topicNumber: number;
  question: string;
  ccLine: string;
  miniNodes?: ExcalidrawQaMiniNode[];
  topicFrameBounds: BoardBounds;
  existingQaBottomY?: number;
  anchorBounds?: BoardBounds | null;
}

export interface AllocateQaMarginSlotResult {
  elements: CompiledExcalidrawElement[];
  marginBounds: BoardBounds;
}

/**
 * Deterministically compiles a Col 3 (`x = 1480..1920`) lavender Q&A card,
 * optional 1–3 mini-nodes stacked inside, and a dashed lavender connector
 * arrow back to the active topic's anchor node or Col 2 frame edge.
 * Strictly zero overlap with Col 2 or previous Col 3 Q&A cards.
 */
export function allocateQaMarginSlot(
  params: AllocateQaMarginSlotParams
): AllocateQaMarginSlotResult {
  const {
    qaId,
    topicNumber,
    topicFrameBounds,
    existingQaBottomY = 0,
    anchorBounds,
  } = params;

  const topicPadNum = String(topicNumber).padStart(2, "0");
  const cardX = BOARD_GRID.col3.x; // 1480
  const cardW = BOARD_GRID.col3.width; // 440
  const cardY = Math.round(
    Math.max(
      topicFrameBounds.y,
      existingQaBottomY > 0
        ? existingQaBottomY + BOARD_GRID.col3.qaGapY
        : topicFrameBounds.y
    )
  );

  const customData: ExcalidrawCustomData = {
    source: "ai_qa",
    topicNumber,
    qaId,
  };

  const innerPad = 22;
  const contentW = cardW - innerPad * 2; // 396

  const cleanQuestion = sanitizeHandwrittenMath(params.question);
  const cleanAnswer = sanitizeHandwrittenMath(params.ccLine);

  const headerText = `Q&A · Topic ${topicPadNum}`;
  const wrappedQuestion = wrapText(`Q: ${cleanQuestion}`, 44);
  const wrappedAnswer = wrapText(cleanAnswer, 46);

  const questionMeasured = measureTextBlock(
    wrappedQuestion,
    14,
    EXCALIDRAW_FONT_FAMILY.NUNITO,
    1.28
  );
  const answerMeasured = measureTextBlock(
    wrappedAnswer,
    14,
    EXCALIDRAW_FONT_FAMILY.VIRGIL,
    1.3
  );

  const innerElements: CompiledExcalidrawElement[] = [];
  let cursorY = cardY + 18;

  // Header label
  innerElements.push(
    makeTextElement({
      id: `${qaId}_header`,
      x: cardX + innerPad,
      y: cursorY,
      width: contentW,
      height: 22,
      text: headerText,
      fontSize: 13,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.lavenderStroke,
      textAlign: "left",
      verticalAlign: "top",
      customData,
    })
  );
  cursorY += 28;

  // Student question
  innerElements.push(
    makeTextElement({
      id: `${qaId}_question`,
      x: cardX + innerPad,
      y: cursorY,
      width: contentW,
      height: questionMeasured.height,
      text: wrappedQuestion,
      fontSize: 14,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1.28,
      customData,
    })
  );
  cursorY += questionMeasured.height + 12;

  // Thin lavender divider
  innerElements.push(
    makeLineElement({
      id: `${qaId}_divider`,
      x: cardX + innerPad,
      y: cursorY,
      points: [
        [0, 0],
        [contentW, 0],
      ],
      strokeColor: EXCALIDRAW_PALETTE.lavender,
      strokeWidth: 1.5,
      customData,
    })
  );
  cursorY += 14;

  // Concise tutor answer
  innerElements.push(
    makeTextElement({
      id: `${qaId}_answer`,
      x: cardX + innerPad,
      y: cursorY,
      width: contentW,
      height: answerMeasured.height,
      text: wrappedAnswer,
      fontSize: 14,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1.3,
      customData,
    })
  );
  cursorY += answerMeasured.height + 14;

  // Optional 1..3 mini-nodes stacked cleanly inside the Col 3 card
  const miniNodes = (params.miniNodes ?? []).slice(0, 3);
  for (let i = 0; i < miniNodes.length; i++) {
    const mini = miniNodes[i];
    const cleanLabel = sanitizeHandwrittenMath(mini.label);
    const cleanSub = mini.sublabel ? sanitizeHandwrittenMath(mini.sublabel) : "";
    const miniText = cleanSub
      ? `${wrapText(cleanLabel, 38)}\n${wrapText(cleanSub, 42)}`
      : wrapText(cleanLabel, 38);

    const isFormula = mini.kind === "formula_dark";
    const fontFamily = isFormula
      ? EXCALIDRAW_FONT_FAMILY.CASCADIA
      : EXCALIDRAW_FONT_FAMILY.EXCALIFONT;
    const miniMeasured = measureTextBlock(miniText, 13, fontFamily, 1.25);
    const miniH = Math.max(46, miniMeasured.height + 20);
    const miniBoxId = `${qaId}_mini_${i + 1}`;
    const miniTextId = `${qaId}_mini_${i + 1}_text`;

    innerElements.push(
      makeBaseElement({
        id: miniBoxId,
        type: "rectangle",
        x: cardX + innerPad,
        y: cursorY,
        width: contentW,
        height: miniH,
        strokeColor: isFormula
          ? EXCALIDRAW_PALETTE.charcoal
          : EXCALIDRAW_PALETTE.lavenderStroke,
        backgroundColor: isFormula
          ? EXCALIDRAW_PALETTE.chalkboard
          : EXCALIDRAW_PALETTE.cream,
        strokeWidth: 1.5,
        roundness: { type: 3 },
        boundElements: [{ id: miniTextId, type: "text" }],
        customData,
      }),
      makeTextElement({
        id: miniTextId,
        x: cardX + innerPad + 12,
        y: cursorY + Math.max(6, (miniH - miniMeasured.height) / 2),
        width: contentW - 24,
        height: miniMeasured.height,
        text: miniText,
        fontSize: 13,
        fontFamily,
        strokeColor: isFormula
          ? EXCALIDRAW_PALETTE.chalkText
          : EXCALIDRAW_PALETTE.charcoal,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: miniBoxId,
        lineHeight: 1.25,
        customData,
      })
    );

    cursorY += miniH + 12;
  }

  const cardH = Math.max(150, Math.round(cursorY + 12 - cardY));
  const marginBounds: BoardBounds = {
    x: cardX,
    y: cardY,
    width: cardW,
    height: cardH,
  };

  const cardBoxId = `${qaId}_card`;
  const arrowId = `${qaId}_arrow`;

  // Connect dashed lavender arrow from Col 2 anchor edge -> Col 3 Q&A card left edge
  const targetX = cardX - 6;
  const targetY = cardY + Math.min(48, Math.round(cardH / 2));

  const sourceX = anchorBounds
    ? Math.min(BOARD_GRID.col2.endX, anchorBounds.x + anchorBounds.width + 6)
    : BOARD_GRID.col2.endX + 4;
  const sourceY = anchorBounds
    ? Math.round(anchorBounds.y + anchorBounds.height / 2)
    : Math.max(
        topicFrameBounds.y + 40,
        Math.min(topicFrameBounds.y + topicFrameBounds.height - 40, targetY)
      );

  const relX = Math.round(targetX - sourceX);
  const relY = Math.round(targetY - sourceY);
  const points: Array<[number, number]> =
    Math.abs(relY) > 24
      ? [
          [0, 0],
          [Math.round(relX * 0.55), Math.round(relY * 0.25)],
          [relX, relY],
        ]
      : [
          [0, 0],
          [relX, relY],
        ];

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);

  const cardBox = makeBaseElement({
    id: cardBoxId,
    type: "rectangle",
    x: cardX,
    y: cardY,
    width: cardW,
    height: cardH,
    strokeColor: EXCALIDRAW_PALETTE.lavenderStroke,
    backgroundColor: EXCALIDRAW_PALETTE.lavenderSoft,
    strokeWidth: 2,
    roundness: { type: 3 },
    boundElements: [{ id: arrowId, type: "arrow" }],
    customData,
  });

  const connectorArrow: CompiledExcalidrawElement = {
    ...makeBaseElement({
      id: arrowId,
      type: "arrow",
      x: sourceX,
      y: sourceY,
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
      strokeColor: EXCALIDRAW_PALETTE.lavenderStroke,
      backgroundColor: "transparent",
      strokeWidth: 2,
      strokeStyle: "dashed",
      roughness: 0,
      roundness: { type: 2 },
      boundElements: null,
      customData,
    }),
    points,
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: {
      elementId: cardBoxId,
      focus: 0,
      gap: 6,
      fixedPoint: null,
    },
    startArrowhead: null,
    endArrowhead: "arrow",
  };

  return {
    elements: [cardBox, ...innerElements, connectorArrow],
    marginBounds,
  };
}

// ---------------------------------------------------------------------------
// Mode 2.3 Teach It Back — Structured Left-Side Speaking Outline
// ---------------------------------------------------------------------------

export interface BuildTeachBackOutlineParams {
  lectureTitle: string;
  topics: CompiledTopicLayout[];
  selectedTopicNumbers: number[];
  scope: "whole_lecture" | "selected_topics";
  elementLookup?: Map<string, CompiledExcalidrawElement>;
}

function extractTopicSubHeadlines(
  topic: CompiledTopicLayout,
  elementLookup?: Map<string, CompiledExcalidrawElement>
): string[] {
  const seen = new Set<string>();
  const bullets: string[] = [];

  const pushUnique = (raw: string) => {
    const cleaned = sanitizeHandwrittenMath(raw)
      .replace(/^[\s•\-*]+/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned || cleaned.length < 3) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    bullets.push(cleaned);
  };

  // 1. Concrete concept node headlines from the topic's diagram steps
  if (elementLookup) {
    for (const step of topic.steps) {
      for (const id of step.elementIds) {
        const el = elementLookup.get(id);
        if (!el || el.type !== "text" || !el.text) continue;
        // Skip arrow labels (containerId points to an arrow)
        if (el.containerId) {
          const container = elementLookup.get(el.containerId);
          if (container?.type === "arrow" || container?.type === "line") {
            continue;
          }
        }
        const firstLine = el.text.split("\n")[0]?.trim() ?? "";
        if (firstLine && firstLine.length <= 58) {
          pushUnique(firstLine);
        }
        if (bullets.length >= 4) break;
      }
      if (bullets.length >= 4) break;
    }
  }

  // 2. Concrete rubric criteria the student should cover when explaining
  for (const criterion of topic.keyCriteria) {
    if (bullets.length >= 5) break;
    pushUnique(criterion);
  }

  if (bullets.length === 0 && topic.keyTakeaway) {
    pushUnique(topic.keyTakeaway);
  }

  return bullets.slice(0, 5);
}

/**
 * Builds a clean, locked left-side speaking outline (`x: 36..446`) for Mode 2.3
 * Teach It Back so the student sees exact numbered topics + concrete sub-headlines
 * in order while keeping the entire right workspace (`x >= 496`) open for freehand
 * diagrams. Marked `source: "ai_frame"` so `updateSceneNonDestructive()` updates it
 * cleanly without ever touching student strokes or polluting grade summaries.
 */
export function buildTeachBackOutlineElements(
  params: BuildTeachBackOutlineParams
): CompiledExcalidrawElement[] {
  const { lectureTitle, topics, selectedTopicNumbers, scope, elementLookup } =
    params;

  const activeTopics =
    scope === "whole_lecture"
      ? topics
      : topics.filter((t) => selectedTopicNumbers.includes(t.topicNumber));
  const includedTopics = activeTopics.length > 0 ? activeTopics : topics.slice(0, 1);

  if (includedTopics.length === 0) return [];

  const cardX = 36;
  const cardY = 36;
  const cardW = 412;
  const innerPad = 20;
  const contentW = cardW - innerPad * 2;
  const customData: ExcalidrawCustomData = {
    source: "ai_frame",
    topicNumber: 0,
  };

  const innerEls: CompiledExcalidrawElement[] = [];
  let cursorY = cardY + 18;

  // Top Header Strip
  const titleBadge =
    scope === "whole_lecture"
      ? `SPEAKING OUTLINE · ALL ${includedTopics.length} TOPICS`
      : `SPEAKING OUTLINE · ${includedTopics.length} SELECTED ${includedTopics.length === 1 ? "TOPIC" : "TOPICS"}`;

  innerEls.push(
    makeTextElement({
      id: "tb_outline_kicker",
      x: cardX + innerPad,
      y: cursorY,
      width: contentW,
      height: 20,
      text: titleBadge,
      fontSize: 12,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.coral,
      textAlign: "left",
      verticalAlign: "top",
      customData,
    })
  );
  cursorY += 22;

  const wrappedDeck = wrapText(sanitizeHandwrittenMath(lectureTitle), 32);
  const deckMeasured = measureTextBlock(
    wrappedDeck,
    18,
    EXCALIDRAW_FONT_FAMILY.NUNITO,
    1.2
  );
  innerEls.push(
    makeTextElement({
      id: "tb_outline_title",
      x: cardX + innerPad,
      y: cursorY,
      width: contentW,
      height: deckMeasured.height,
      text: wrappedDeck,
      fontSize: 18,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1.2,
      customData,
    })
  );
  cursorY += deckMeasured.height + 8;

  innerEls.push(
    makeTextElement({
      id: "tb_outline_sub",
      x: cardX + innerPad,
      y: cursorY,
      width: contentW,
      height: 20,
      text: "Cover these points in order & sketch freely on the right →",
      fontSize: 12,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      strokeColor: EXCALIDRAW_PALETTE.mutedInk,
      textAlign: "left",
      verticalAlign: "top",
      customData,
    })
  );
  cursorY += 26;

  innerEls.push(
    makeLineElement({
      id: "tb_outline_top_divider",
      x: cardX + innerPad,
      y: cursorY,
      points: [
        [0, 0],
        [contentW, 0],
      ],
      strokeColor: EXCALIDRAW_PALETTE.softSand,
      strokeWidth: 1.5,
      customData,
    })
  );
  cursorY += 16;

  // Numbered Topic Cards with Concrete Sub-Headlines
  for (let idx = 0; idx < includedTopics.length; idx += 1) {
    const topic = includedTopics[idx];
    const tNum = String(topic.topicNumber).padStart(2, "0");
    const subHeadlines = extractTopicSubHeadlines(topic, elementLookup);

    const topicHeaderText = wrapText(`${tNum} · ${sanitizeHandwrittenMath(topic.title)}`, 36);
    const topicHeaderMeasured = measureTextBlock(
      topicHeaderText,
      15,
      EXCALIDRAW_FONT_FAMILY.NUNITO,
      1.25
    );

    const bulletLinesText = subHeadlines
      .map((item) => wrapText(`• ${item}`, 42))
      .join("\n");
    const bulletsMeasured = bulletLinesText
      ? measureTextBlock(
          bulletLinesText,
          13,
          EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
          1.32
        )
      : { width: contentW - 20, height: 0, lineCount: 0 };

    const blockPadY = 12;
    const blockH =
      blockPadY * 2 +
      topicHeaderMeasured.height +
      (bulletsMeasured.height > 0 ? 8 + bulletsMeasured.height : 0);

    const blockId = `tb_outline_t${topic.topicNumber}_box`;
    innerEls.push(
      makeBaseElement({
        id: blockId,
        type: "rectangle",
        x: cardX + innerPad,
        y: cursorY,
        width: contentW,
        height: blockH,
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        backgroundColor:
          idx % 2 === 0 ? EXCALIDRAW_PALETTE.warmPaper : EXCALIDRAW_PALETTE.cream,
        strokeWidth: 1.5,
        roundness: { type: 3 },
        customData,
      }),
      makeTextElement({
        id: `tb_outline_t${topic.topicNumber}_hdr`,
        x: cardX + innerPad + 12,
        y: cursorY + blockPadY,
        width: contentW - 24,
        height: topicHeaderMeasured.height,
        text: topicHeaderText,
        fontSize: 15,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.25,
        customData,
      })
    );

    if (bulletLinesText) {
      innerEls.push(
        makeTextElement({
          id: `tb_outline_t${topic.topicNumber}_pts`,
          x: cardX + innerPad + 16,
          y: cursorY + blockPadY + topicHeaderMeasured.height + 8,
          width: contentW - 28,
          height: bulletsMeasured.height,
          text: bulletLinesText,
          fontSize: 13,
          fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
          strokeColor: EXCALIDRAW_PALETTE.mutedInk,
          textAlign: "left",
          verticalAlign: "top",
          lineHeight: 1.32,
          customData,
        })
      );
    }

    cursorY += blockH + 12;
  }

  const cardH = Math.max(240, Math.round(cursorY + 8 - cardY));
  const outerBox = makeBaseElement({
    id: "tb_outline_panel",
    type: "rectangle",
    x: cardX,
    y: cardY,
    width: cardW,
    height: cardH,
    strokeColor: EXCALIDRAW_PALETTE.lavenderStroke,
    backgroundColor: EXCALIDRAW_PALETTE.cream,
    strokeWidth: 2,
    strokeStyle: "dashed",
    roundness: { type: 3 },
    customData,
  });

  // Subtle vertical workspace separator + freehand zone hint to the right
  const dividerX = cardX + cardW + 32;
  const workspaceDivider = makeLineElement({
    id: "tb_sketch_divider",
    x: dividerX,
    y: cardY,
    points: [
      [0, 0],
      [0, Math.max(480, cardH)],
    ],
    strokeColor: EXCALIDRAW_PALETTE.softSand,
    strokeWidth: 2,
    strokeStyle: "dashed",
    customData,
  });

  const sketchZoneHint = makeTextElement({
    id: "tb_sketch_hint",
    x: dividerX + 24,
    y: cardY + 8,
    width: 560,
    height: 24,
    text: "YOUR SKETCH ZONE — draw freely here while speaking",
    fontSize: 14,
    fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
    strokeColor: EXCALIDRAW_PALETTE.mutedInk,
    textAlign: "left",
    verticalAlign: "top",
    customData,
  });

  // Lock outline elements so student selections/drags never accidentally move the checklist
  return [outerBox, ...innerEls, workspaceDivider, sketchZoneHint].map((el) => ({
    ...el,
    locked: true,
  }));
}
