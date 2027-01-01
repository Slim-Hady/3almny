import { sanitizeHandwrittenMath } from "@/lib/excalidraw/guards";
import { deriveShortBeatCaption } from "@/lib/excalidraw/caption";
import {
  EXCALIDRAW_FONT_FAMILY,
  EXCALIDRAW_PALETTE,
  mapPlanStepMoodToStageMood,
  type BoardBounds,
  type CompiledBeatSlice,
  type CompiledExcalidrawElement,
  type ExcalidrawBeatDrawKind,
  type ExcalidrawCustomData,
  type ExcalidrawDoodleKind,
  type ExcalidrawGraphCurveKind,
  type ExcalidrawMentorCalloutBadge,
  type ExcalidrawNodeColor,
  type ExcalidrawPencilMarkColor,
  type ExcalidrawPencilMarkKind,
  type ExcalidrawStepBeatSpec,
  type ExcalidrawStepSpec,
} from "@/lib/excalidraw/types";

// ---------------------------------------------------------------------------
// Geometry, Hashing, Wrapping & Low-Level Excalidraw Factories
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

/**
 * Deterministic short CC caption when the model omits `caption`.
 * Takes the first sentence and caps it at 16 words, so the caption bar can
 * never fall back to the full 30–70 word spoken explanation.
 */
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
      ? 0.68
      : fontFamily === EXCALIDRAW_FONT_FAMILY.NUNITO
        ? 0.62
        : 0.65;
  const width = Math.ceil(maxChars * fontSize * charWidthFactor) + 14;
  const height = Math.ceil(lines.length * fontSize * lineHeight) + 8;
  return { width, height, lineCount: lines.length };
}

function rectsOverlap(a: BoardBounds, b: BoardBounds, pad = 0): boolean {
  return !(
    a.x + a.width + pad <= b.x ||
    a.x >= b.x + b.width + pad ||
    a.y + a.height + pad <= b.y ||
    a.y >= b.y + b.height + pad
  );
}

function computeUnionBounds(
  elements: CompiledExcalidrawElement[],
  pad = 24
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
    x: Math.round(minX - pad),
    y: Math.round(minY - pad),
    width: Math.max(120, Math.round(maxX - minX + pad * 2)),
    height: Math.max(80, Math.round(maxY - minY + pad * 2)),
  };
}

function resolveColorStyle(
  color?: ExcalidrawNodeColor,
  isHero = false
): { bg: string; stroke: string; text: string; chipBg: string; accent: string } {
  if (color === "dark") {
    return {
      bg: EXCALIDRAW_PALETTE.chalkboard,
      stroke: EXCALIDRAW_PALETTE.charcoal,
      text: EXCALIDRAW_PALETTE.chalkText,
      chipBg: "#34343A",
      accent: EXCALIDRAW_PALETTE.chalkAccent,
    };
  }
  const map: Record<
    Exclude<ExcalidrawNodeColor, "dark">,
    { bg: string; heroBg: string; stroke: string; heroText: string; chipBg: string; accent: string }
  > = {
    coral: {
      bg: EXCALIDRAW_PALETTE.coralSoft,
      heroBg: "#FAD8CE",
      stroke: EXCALIDRAW_PALETTE.coral,
      heroText: EXCALIDRAW_PALETTE.charcoal,
      chipBg: "#FFFDF8",
      accent: EXCALIDRAW_PALETTE.coral,
    },
    mint: {
      bg: EXCALIDRAW_PALETTE.mintSoft,
      heroBg: "#D7F0CC",
      stroke: "#3E7B32",
      heroText: EXCALIDRAW_PALETTE.charcoal,
      chipBg: "#FFFDF8",
      accent: "#3E7B32",
    },
    butter: {
      bg: EXCALIDRAW_PALETTE.butterSoft,
      heroBg: "#FAE5A3",
      stroke: "#B88116",
      heroText: EXCALIDRAW_PALETTE.charcoal,
      chipBg: "#FFFDF8",
      accent: "#B88116",
    },
    lavender: {
      bg: EXCALIDRAW_PALETTE.lavenderSoft,
      heroBg: "#E6DDFD",
      stroke: EXCALIDRAW_PALETTE.lavenderStroke,
      heroText: EXCALIDRAW_PALETTE.charcoal,
      chipBg: "#FFFDF8",
      accent: EXCALIDRAW_PALETTE.lavenderStroke,
    },
    rose: {
      bg: "#FDECEF",
      heroBg: "#FAD6DC",
      stroke: "#C25962",
      heroText: EXCALIDRAW_PALETTE.charcoal,
      chipBg: "#FFFDF8",
      accent: "#C25962",
    },
    ochre: {
      bg: "#FBF0E2",
      heroBg: "#F5DCBC",
      stroke: "#B86E24",
      heroText: EXCALIDRAW_PALETTE.charcoal,
      chipBg: "#FFFDF8",
      accent: "#B86E24",
    },
    cream: {
      bg: EXCALIDRAW_PALETTE.cream,
      heroBg: EXCALIDRAW_PALETTE.cream,
      stroke: EXCALIDRAW_PALETTE.charcoal,
      heroText: EXCALIDRAW_PALETTE.charcoal,
      chipBg: EXCALIDRAW_PALETTE.warmPaper,
      accent: EXCALIDRAW_PALETTE.coral,
    },
  };
  const pair = map[color ?? "cream"] ?? map.cream;
  return {
    bg: isHero ? pair.heroBg : pair.bg,
    stroke: isHero ? EXCALIDRAW_PALETTE.charcoal : pair.stroke,
    text: isHero ? pair.heroText : EXCALIDRAW_PALETTE.charcoal,
    chipBg: pair.chipBg,
    accent: pair.accent,
  };
}

function resolvePencilColor(color?: ExcalidrawPencilMarkColor): string {
  switch (color) {
    case "butter":
      return EXCALIDRAW_PALETTE.butter;
    case "mint":
      return "#3E7B32";
    case "lavender":
      return EXCALIDRAW_PALETTE.lavenderStroke;
    case "ink":
      return EXCALIDRAW_PALETTE.charcoal;
    case "coral":
    default:
      return EXCALIDRAW_PALETTE.coral;
  }
}

function makeRect(params: {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  backgroundColor?: string;
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  fillStyle?: "solid" | "hachure" | "cross-hatch";
  roughness?: number;
  opacity?: number;
  roundness?: { type: number; value?: number } | null;
  type?: "rectangle" | "diamond" | "ellipse";
  boundElements?: Array<{ id: string; type: "arrow" | "text" }> | null;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  return {
    id: params.id,
    type: params.type ?? "rectangle",
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(2, Math.round(params.width)),
    height: Math.max(2, Math.round(params.height)),
    angle: 0,
    strokeColor: params.strokeColor,
    backgroundColor: params.backgroundColor ?? "transparent",
    fillStyle: params.fillStyle ?? "solid",
    strokeWidth: params.strokeWidth ?? 2,
    strokeStyle: params.strokeStyle ?? "solid",
    roughness: params.roughness ?? 1,
    opacity: params.opacity ?? 100,
    groupIds: [],
    frameId: null,
    roundness: params.roundness === undefined ? { type: 3 } : params.roundness,
    seed: hashSeed(params.id),
    version: 1,
    versionNonce: hashSeed(`${params.id}:n`),
    isDeleted: false,
    boundElements: params.boundElements ?? null,
    updated: UPDATED_EPOCH_BASE,
    link: null,
    locked: false,
    customData: params.customData,
  };
}

function makeText(params: {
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
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  return {
    id: params.id,
    type: "text",
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(4, Math.round(params.width)),
    height: Math.max(4, Math.round(params.height)),
    angle: 0,
    strokeColor: params.strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: hashSeed(params.id),
    version: 1,
    versionNonce: hashSeed(`${params.id}:n`),
    isDeleted: false,
    boundElements: null,
    updated: UPDATED_EPOCH_BASE,
    link: null,
    locked: false,
    text: params.text,
    originalText: params.text,
    fontSize: params.fontSize,
    fontFamily: params.fontFamily,
    textAlign: params.textAlign ?? "left",
    verticalAlign: params.verticalAlign ?? "top",
    containerId: params.containerId ?? null,
    lineHeight: params.lineHeight ?? 1.25,
    autoResize: true,
    customData: params.customData,
  };
}

function makeLine(params: {
  id: string;
  x: number;
  y: number;
  points: Array<[number, number]>;
  strokeColor: string;
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  opacity?: number;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  const xs = params.points.map((p) => p[0]);
  const ys = params.points.map((p) => p[1]);
  return {
    id: params.id,
    type: "line",
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(Math.max(...xs) - Math.min(...xs))),
    height: Math.max(1, Math.round(Math.max(...ys) - Math.min(...ys))),
    angle: 0,
    strokeColor: params.strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: params.strokeWidth ?? 1.6,
    strokeStyle: params.strokeStyle ?? "solid",
    roughness: 0.8,
    opacity: params.opacity ?? 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 2 },
    seed: hashSeed(params.id),
    version: 1,
    versionNonce: hashSeed(`${params.id}:n`),
    isDeleted: false,
    boundElements: null,
    updated: UPDATED_EPOCH_BASE,
    link: null,
    locked: false,
    points: params.points.map(([px, py]) => [Math.round(px), Math.round(py)]),
    lastCommittedPoint: null,
    customData: params.customData,
  };
}

function makeArrow(params: {
  id: string;
  x: number;
  y: number;
  points: Array<[number, number]>;
  strokeColor: string;
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  startArrowhead?: "arrow" | "dot" | null;
  endArrowhead?: "arrow" | "dot" | null;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  const xs = params.points.map((p) => p[0]);
  const ys = params.points.map((p) => p[1]);
  return {
    id: params.id,
    type: "arrow",
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: Math.max(1, Math.round(Math.max(...xs) - Math.min(...xs))),
    height: Math.max(1, Math.round(Math.max(...ys) - Math.min(...ys))),
    angle: 0,
    strokeColor: params.strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: params.strokeWidth ?? 2.2,
    strokeStyle: params.strokeStyle ?? "solid",
    roughness: 1.1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 2 },
    seed: hashSeed(params.id),
    version: 1,
    versionNonce: hashSeed(`${params.id}:n`),
    isDeleted: false,
    boundElements: null,
    updated: UPDATED_EPOCH_BASE,
    link: null,
    locked: false,
    points: params.points.map(([px, py]) => [Math.round(px), Math.round(py)]),
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: params.startArrowhead ?? null,
    endArrowhead: params.endArrowhead === undefined ? "arrow" : params.endArrowhead,
    customData: params.customData,
  };
}

function makeFreedraw(params: {
  id: string;
  x: number;
  y: number;
  points: Array<[number, number]>;
  strokeColor: string;
  strokeWidth?: number;
  opacity?: number;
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

  const normalizedPoints: Array<[number, number]> = safePts.map(([px, py]) => [
    Math.round((px - minX) * 10) / 10,
    Math.round((py - minY) * 10) / 10,
  ]);
  const pressures = normalizedPoints.map((_, idx) => {
    const t = idx / Math.max(1, normalizedPoints.length - 1);
    return Math.round((0.38 + 0.48 * Math.sin(Math.PI * t)) * 100) / 100;
  });

  return {
    id: params.id,
    type: "freedraw",
    x: Math.round(params.x + minX),
    y: Math.round(params.y + minY),
    width: Math.max(2, Math.round(maxX - minX)),
    height: Math.max(2, Math.round(maxY - minY)),
    angle: 0,
    strokeColor: params.strokeColor,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: params.strokeWidth ?? 2.6,
    strokeStyle: "solid",
    roughness: 1,
    opacity: params.opacity ?? 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: hashSeed(params.id),
    version: 1,
    versionNonce: hashSeed(`${params.id}:n`),
    isDeleted: false,
    boundElements: null,
    updated: UPDATED_EPOCH_BASE,
    link: null,
    locked: false,
    points: normalizedPoints,
    pressures,
    simulatePressure: true,
    lastCommittedPoint: null,
    customData: params.customData,
  };
}

function makeShadowRect(
  id: string,
  bounds: BoardBounds,
  customData: ExcalidrawCustomData,
  offset = 4
): CompiledExcalidrawElement {
  return makeRect({
    id,
    x: bounds.x + offset,
    y: bounds.y + offset,
    width: bounds.width,
    height: bounds.height,
    strokeColor: "transparent",
    backgroundColor: EXCALIDRAW_PALETTE.softSand,
    strokeWidth: 0,
    roughness: 0,
    opacity: 75,
    roundness: { type: 3 },
    customData: { ...customData, role: "shadow" },
  });
}

function perimeterPoint(
  box: BoardBounds,
  dx: number,
  dy: number,
  gap = 6
): { x: number; y: number } {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const hw = Math.max(1, box.width / 2);
  const hh = Math.max(1, box.height / 2);
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  if (absDx < 0.001 && absDy < 0.001) return { x: cx + hw + gap, y: cy };
  const t = Math.min(
    absDx > 0.001 ? hw / absDx : Infinity,
    absDy > 0.001 ? hh / absDy : Infinity
  );
  const norm = Math.max(1, Math.hypot(dx, dy));
  return {
    x: Math.round(cx + dx * t + (dx / norm) * gap),
    y: Math.round(cy + dy * t + (dy / norm) * gap),
  };
}

function evaluateCurveYNorm(
  curve: ExcalidrawGraphCurveKind | undefined,
  t: number
): number {
  switch (curve) {
    case "ascending":
      return 0.14 + 0.72 * Math.pow(t, 1.35);
    case "descending":
      return 0.14 + 0.74 * Math.exp(-3.0 * t);
    case "bell":
      return 0.12 + 0.76 * Math.exp(-Math.pow((t - 0.5) / 0.21, 2));
    case "u_curve":
      return 0.18 + 0.66 * Math.pow((t - 0.5) * 2, 2);
    case "s_curve":
      return 0.14 + 0.74 / (1 + Math.exp(-9 * (t - 0.5)));
    case "sine":
      return 0.5 + 0.34 * Math.sin(t * Math.PI * 2);
    case "step":
      return t < 0.33 ? 0.22 : t < 0.66 ? 0.54 : 0.84;
    default:
      return 0.16 + 0.68 * Math.pow(t, 1.15);
  }
}

function emitMiniDoodle(params: {
  idPrefix: string;
  doodle: ExcalidrawDoodleKind;
  cx: number;
  topY: number;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement[] {
  const { idPrefix, doodle, cx, topY, customData } = params;
  const cd: ExcalidrawCustomData = { ...customData, role: "doodle" };
  const ink = EXCALIDRAW_PALETTE.charcoal;
  const coral = EXCALIDRAW_PALETTE.coral;
  const y = topY + 14;

  switch (doodle) {
    case "sensor_waves":
      return [
        makeRect({
          id: `${idPrefix}_d1`,
          type: "ellipse",
          x: cx - 4,
          y: y - 4,
          width: 8,
          height: 8,
          strokeColor: coral,
          backgroundColor: EXCALIDRAW_PALETTE.coralSoft,
          strokeWidth: 1.8,
          roughness: 0.6,
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d2`,
          x: cx + 7,
          y: y - 7,
          points: [[0, 0], [4, 4], [4, 10], [0, 14]],
          strokeColor: coral,
          strokeWidth: 1.8,
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d3`,
          x: cx - 12,
          y: y - 7,
          points: [[4, 0], [0, 4], [0, 10], [4, 14]],
          strokeColor: coral,
          strokeWidth: 1.8,
          customData: cd,
        }),
      ];
    case "cloud":
      return [
        makeLine({
          id: `${idPrefix}_d1`,
          x: cx - 16,
          y: y - 8,
          points: [
            [4, 16], [0, 12], [3, 6], [10, 4], [14, 0],
            [22, 1], [26, 6], [32, 8], [32, 14], [26, 16], [4, 16],
          ],
          strokeColor: ink,
          strokeWidth: 1.8,
          customData: cd,
        }),
      ];
    case "database":
      return [
        makeRect({
          id: `${idPrefix}_d1`,
          type: "ellipse",
          x: cx - 12,
          y: y - 10,
          width: 24,
          height: 8,
          strokeColor: ink,
          backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
          strokeWidth: 1.6,
          roughness: 0.6,
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d2`,
          x: cx - 12,
          y: y - 6,
          points: [[0, 0], [0, 14], [6, 18], [18, 18], [24, 14], [24, 0]],
          strokeColor: ink,
          strokeWidth: 1.6,
          customData: cd,
        }),
      ];
    case "phone":
      return [
        makeRect({
          id: `${idPrefix}_d1`,
          x: cx - 9,
          y: y - 12,
          width: 18,
          height: 24,
          strokeColor: ink,
          backgroundColor: EXCALIDRAW_PALETTE.cream,
          strokeWidth: 1.7,
          roughness: 0.5,
          roundness: { type: 3 },
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d2`,
          x: cx - 4,
          y: y + 7,
          points: [[0, 0], [8, 0]],
          strokeColor: coral,
          strokeWidth: 2,
          customData: cd,
        }),
      ];
    case "router":
    case "server":
    case "chip":
      return [
        makeRect({
          id: `${idPrefix}_d1`,
          x: cx - 14,
          y: y - 9,
          width: 28,
          height: 18,
          strokeColor: ink,
          backgroundColor: EXCALIDRAW_PALETTE.cream,
          strokeWidth: 1.7,
          roughness: 0.5,
          roundness: { type: 3 },
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d2`,
          x: cx - 9,
          y: y - 3,
          points: [[0, 0], [18, 0]],
          strokeColor: coral,
          strokeWidth: 2,
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d3`,
          x: cx - 9,
          y: y + 3,
          points: [[0, 0], [11, 0]],
          strokeColor: "#3E7B32",
          strokeWidth: 2,
          customData: cd,
        }),
      ];
    case "shield":
      return [
        makeLine({
          id: `${idPrefix}_d1`,
          x: cx - 10,
          y: y - 11,
          points: [[10, 0], [20, 4], [18, 15], [10, 22], [2, 15], [0, 4], [10, 0]],
          strokeColor: "#3E7B32",
          strokeWidth: 1.9,
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d2`,
          x: cx - 4,
          y: y - 1,
          points: [[0, 2], [3, 5], [9, -2]],
          strokeColor: ink,
          strokeWidth: 1.8,
          customData: cd,
        }),
      ];
    case "lightbulb":
    case "gear":
    default:
      return [
        makeRect({
          id: `${idPrefix}_d1`,
          type: "ellipse",
          x: cx - 8,
          y: y - 10,
          width: 16,
          height: 16,
          strokeColor: coral,
          backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
          strokeWidth: 1.8,
          roughness: 0.6,
          customData: cd,
        }),
        makeLine({
          id: `${idPrefix}_d2`,
          x: cx - 4,
          y: y + 9,
          points: [[0, 0], [8, 0]],
          strokeColor: ink,
          strokeWidth: 1.8,
          customData: cd,
        }),
      ];
  }
}

function emitEmphasisMarkOnBounds(params: {
  idPrefix: string;
  kind: ExcalidrawPencilMarkKind;
  color?: ExcalidrawPencilMarkColor;
  target: BoardBounds;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement[] {
  const { idPrefix, kind, target, customData } = params;
  const cd: ExcalidrawCustomData = { ...customData, role: "pencil_mark" };
  const strokeColor = resolvePencilColor(params.color ?? "coral");
  const seed = hashSeed(idPrefix);
  const wobble = (i: number, amp: number) => Math.sin(i * 1.9 + (seed % 17)) * amp;

  if (kind === "highlight") {
    const startX = target.x + 12;
    const midY = target.y + Math.min(26, target.height * 0.36);
    const span = Math.max(80, target.width - 24);
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 10; i++) {
      pts.push([(span * i) / 10, wobble(i, 1.8)]);
    }
    return [
      makeFreedraw({
        id: `${idPrefix}_hl`,
        x: startX,
        y: midY,
        points: pts,
        strokeColor: resolvePencilColor(params.color ?? "butter"),
        strokeWidth: 18,
        opacity: 42,
        customData: cd,
      }),
    ];
  }

  if (kind === "circle") {
    const cx = target.x + target.width / 2;
    const cy = target.y + target.height / 2;
    const rx = target.width / 2 + 12;
    const ry = target.height / 2 + 10;
    const pts: Array<[number, number]> = [];
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2.08 - 0.12;
      pts.push([
        cx + Math.cos(a) * (rx + wobble(i, 2.5)),
        cy + Math.sin(a) * (ry + wobble(i + 3, 2.2)),
      ]);
    }
    return [
      makeFreedraw({
        id: `${idPrefix}_cir`,
        x: 0,
        y: 0,
        points: pts,
        strokeColor,
        strokeWidth: 2.8,
        opacity: 88,
        customData: cd,
      }),
    ];
  }

  if (kind === "star") {
    const sx = target.x + target.width + 18;
    const sy = target.y + 14;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 10; i++) {
      const r = i % 2 === 0 ? 15 : 6.2;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r)]);
    }
    return [
      makeLine({
        id: `${idPrefix}_star`,
        x: sx,
        y: sy,
        points: pts,
        strokeColor: resolvePencilColor(params.color ?? "coral"),
        strokeWidth: 2.4,
        customData: cd,
      }),
    ];
  }

  if (kind === "warning") {
    const wx = target.x + target.width + 14;
    const wy = target.y + 4;
    return [
      makeLine({
        id: `${idPrefix}_warn1`,
        x: wx,
        y: wy,
        points: [[0, 0], [0, 16]],
        strokeColor: EXCALIDRAW_PALETTE.coral,
        strokeWidth: 3,
        customData: cd,
      }),
      makeRect({
        id: `${idPrefix}_warn2`,
        type: "ellipse",
        x: wx - 2,
        y: wy + 20,
        width: 5,
        height: 5,
        strokeColor: EXCALIDRAW_PALETTE.coral,
        backgroundColor: EXCALIDRAW_PALETTE.coral,
        strokeWidth: 1,
        roughness: 0,
        customData: cd,
      }),
    ];
  }

  // Default: hand-drawn double underline below target
  const startX = target.x + 14;
  const baseY = target.y + target.height + 7;
  const span = Math.max(72, target.width - 28);
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 14; i++) {
    pts.push([(span * i) / 14, wobble(i, 2.2)]);
  }
  return [
    makeFreedraw({
      id: `${idPrefix}_ul`,
      x: startX,
      y: baseY,
      points: pts,
      strokeColor,
      strokeWidth: 2.8,
      opacity: 90,
      customData: cd,
    }),
  ];
}

function phaseLabelForDrawKind(kind: ExcalidrawBeatDrawKind): string {
  switch (kind) {
    case "component_card":
      return "Sketching component...";
    case "connect_arrow":
      return "Connecting flow...";
    case "formula_block":
      return "Writing key equation...";
    case "formula_callout":
      return "Unpacking symbol...";
    case "table_setup":
      return "Setting up comparison...";
    case "table_row":
      return "Adding comparison row...";
    case "timeline_setup":
      return "Drawing actors...";
    case "timeline_step":
      return "Tracing message step...";
    case "stack_layer":
      return "Building architecture layer...";
    case "graph_setup":
      return "Drawing plot axes...";
    case "graph_curve":
      return "Sketching curve...";
    case "graph_marker":
      return "Marking key point...";
    case "memory_strip":
      return "Sketching memory cells...";
    case "memory_pointer":
      return "Tracing pointer arrow...";
    case "cycle_stage":
      return "Drawing cycle stage...";
    case "tree_root":
    case "tree_branch":
      return "Branching concept tree...";
    case "worked_given":
      return "Setting up worked example...";
    case "worked_step":
      return "Solving step by step...";
    case "worked_answer":
      return "Locking in final answer...";
    case "mentor_callout":
      return "Adding mentor note...";
    case "emphasis_mark":
      return "Highlighting key idea...";
    case "point_at":
      return "Pointing to diagram...";
  }
}

// ---------------------------------------------------------------------------
// Main Full-Width Beat-Locked Step Scene Compiler (`compileBeatDrivenStep`)
// ---------------------------------------------------------------------------

export interface CompileBeatStepParams {
  step: ExcalidrawStepSpec;
  stepCode: string;
  stepHeading: string;
  topicNumber: number;
  stageLeft: number;
  stageRight: number;
  bandTopY: number;
  headingElements: CompiledExcalidrawElement[];
  contentStartY: number;
}

export interface CompileBeatStepResult {
  elements: CompiledExcalidrawElement[];
  compiledBeats: CompiledBeatSlice[];
  bandBottomY: number;
}

interface MeasuredCardInfo {
  beatIndex: number;
  refId: string;
  titleWrapped: string;
  detailWrapped: string;
  chips: string[];
  width: number;
  height: number;
  titleHeight: number;
  detailHeight: number;
  hasDoodle: boolean;
  zone?: "left" | "center" | "right" | "top" | "bottom";
  cardStyle: NonNullable<ExcalidrawStepBeatSpec["draw"]["cardStyle"]>;
  color: ExcalidrawNodeColor;
  doodle?: ExcalidrawDoodleKind;
}

export function compileBeatDrivenStep(
  params: CompileBeatStepParams
): CompileBeatStepResult {
  const {
    step,
    topicNumber,
    stageLeft,
    stageRight,
    headingElements,
    contentStartY,
  } = params;
  const beats = step.beats ?? [];
  const stageW = Math.max(720, stageRight - stageLeft);

  const allElements: CompiledExcalidrawElement[] = [...headingElements];
  const compiledBeats: CompiledBeatSlice[] = [];
  const refBounds = new Map<string, BoardBounds>();
  const occupied: BoardBounds[] = [];
  let lastDrawnBounds: BoardBounds | null = null;
  let sceneBottomY = contentStartY + 12;

  // -------------------------------------------------------------------------
  // PRE-SCAN PASS: Compute deterministic spatial slots for multi-beat scenes
  // so every beat lands in its exact collision-free home on the full stage!
  // -------------------------------------------------------------------------

  // 1. Pre-measure all component_card beats
  const cardInfos: MeasuredCardInfo[] = [];
  beats.forEach((b, bIdx) => {
    if (b.draw.kind !== "component_card") return;
    const titleRaw = sanitizeHandwrittenMath(
      b.draw.title || b.draw.label || `Concept ${cardInfos.length + 1}`
    );
    const detailRaw = b.draw.detail
      ? sanitizeHandwrittenMath(b.draw.detail)
      : b.draw.text
        ? sanitizeHandwrittenMath(b.draw.text)
        : "";
    const chips = (b.draw.chips ?? [])
      .map((c) => sanitizeHandwrittenMath(c))
      .filter(Boolean)
      .slice(0, 4);
    const cardStyle = b.draw.cardStyle ?? "component";
    const color =
      cardStyle === "formula_dark"
        ? "dark"
        : (b.draw.color ?? (cardInfos.length === 0 ? "coral" : cardInfos.length === 1 ? "mint" : "butter"));

    const targetW =
      cardStyle === "hero" ? 344 : cardStyle === "formula_dark" ? 376 : 336;
    const titleWrapped = wrapText(titleRaw, Math.floor((targetW - 36) / 9.2));
    const detailWrapped = detailRaw
      ? wrapText(detailRaw, Math.floor((targetW - 36) / 7.8))
      : "";
    const tM = measureTextBlock(
      titleWrapped,
      cardStyle === "hero" ? 17 : 15.5,
      EXCALIDRAW_FONT_FAMILY.NUNITO,
      1.22
    );
    const dM = detailWrapped
      ? measureTextBlock(
          detailWrapped,
          13.5,
          cardStyle === "formula_dark"
            ? EXCALIDRAW_FONT_FAMILY.CASCADIA
            : EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
          1.25
        )
      : { width: 0, height: 0, lineCount: 0 };

    // Estimate chip rows height (2 chips per row max inside card)
    const chipRows = chips.length > 0 ? Math.ceil(chips.length / 2) : 0;
    const chipsH = chipRows > 0 ? chipRows * 28 + (chipRows - 1) * 6 + 10 : 0;

    const cardH = Math.max(
      92,
      18 + tM.height + (dM.height > 0 ? dM.height + 6 : 0) + chipsH + 14
    );

    cardInfos.push({
      beatIndex: bIdx,
      refId: b.draw.id || `${step.stepId}_card_${cardInfos.length + 1}`,
      titleWrapped,
      detailWrapped,
      chips,
      width: targetW,
      height: cardH,
      titleHeight: tM.height,
      detailHeight: dM.height,
      hasDoodle: Boolean(b.draw.doodle),
      zone: b.draw.zone,
      cardStyle,
      color,
      doodle: b.draw.doodle,
    });
  });

  // Place component cards cleanly in rows of up to 3 across the full 1200px stage
  const cardBoundsByBeat = new Map<number, BoardBounds>();
  let cardsBottomY = contentStartY;
  const hasConnectArrows = beats.some((b) => b.draw.kind === "connect_arrow");
  if (cardInfos.length > 0) {
    const anyTopDoodle = cardInfos.some((c) => c.hasDoodle);
    const cardsStartY =
      contentStartY + Math.max(anyTopDoodle ? 36 : 8, hasConnectArrows ? 46 : 8);
    const hasExplicitZones = cardInfos.some(
      (c) => c.zone === "left" || c.zone === "center" || c.zone === "right"
    );

    if (hasExplicitZones && cardInfos.length <= 6) {
      const colBuckets: Record<"left" | "center" | "right", MeasuredCardInfo[]> = {
        left: [],
        center: [],
        right: [],
      };
      cardInfos.forEach((ci, idx) => {
        if (ci.zone === "left" || ci.zone === "center" || ci.zone === "right") {
          colBuckets[ci.zone].push(ci);
        } else {
          const fallbackZone = idx % 3 === 0 ? "left" : idx % 3 === 1 ? "center" : "right";
          colBuckets[fallbackZone].push(ci);
        }
      });
      const activeCols = (["left", "center", "right"] as const).filter(
        (z) => colBuckets[z].length > 0
      );
      const colCount = activeCols.length;
      const colW = Math.floor((stageW - (colCount - 1) * 76) / colCount);
      activeCols.forEach((z, cIdx) => {
        const colLeft = stageLeft + cIdx * (colW + 76);
        let cy = cardsStartY;
        for (const ci of colBuckets[z]) {
          const w = Math.min(ci.width, colW);
          const x = Math.round(colLeft + (colW - w) / 2);
          const b: BoardBounds = { x, y: cy, width: w, height: ci.height };
          cardBoundsByBeat.set(ci.beatIndex, b);
          cy += ci.height + 54;
          cardsBottomY = Math.max(cardsBottomY, b.y + b.height + 16);
        }
      });
    } else {
      // Balanced rows (max 3 per row) with generous horizontal gutters for labeled arrows
      const perRow = cardInfos.length === 4 ? 2 : 3;
      let curY = cardsStartY;
      for (let i = 0; i < cardInfos.length; i += perRow) {
        const row = cardInfos.slice(i, i + perRow);
        const totalW = row.reduce((s, c) => s + c.width, 0);
        const gap =
          row.length > 1
            ? Math.max(
                64,
                Math.min(110, Math.floor((stageW - totalW) / (row.length - 1)))
              )
            : 0;
        const usedW = totalW + gap * Math.max(0, row.length - 1);
        let curX = Math.round(stageLeft + Math.max(0, (stageW - usedW) / 2));
        let rowMaxH = 0;
        for (const ci of row) {
          const b: BoardBounds = {
            x: curX,
            y: curY,
            width: ci.width,
            height: ci.height,
          };
          cardBoundsByBeat.set(ci.beatIndex, b);
          curX += ci.width + gap;
          rowMaxH = Math.max(rowMaxH, ci.height);
          cardsBottomY = Math.max(cardsBottomY, b.y + b.height + 16);
        }
        curY += rowMaxH + 68;
      }
    }
    sceneBottomY = Math.max(sceneBottomY, cardsBottomY);
  }

  // 2. Pre-scan Equation Anatomy (formula_block + formula_callout)
  const formulaCalloutBeats = beats
    .map((b, idx) => ({ b, idx }))
    .filter(({ b }) => b.draw.kind === "formula_callout");
  let formulaHeroBounds: BoardBounds | null = null;
  let formulaCalloutIdx = 0;

  // 3. Pre-scan Comparison Matrix (table_setup + table_row)
  let tableHeaders: string[] = [];
  let tableCursorY = contentStartY + 10;
  let tableRowCount = 0;
  let tableColWidths: number[] = [];

  // 4. Pre-scan Sequence Timeline (timeline_setup + timeline_step)
  const timelineStepsTotal = beats.filter(
    (b) => b.draw.kind === "timeline_step"
  ).length;
  let timelineActorXs: number[] = [];
  let timelineFirstRowY = contentStartY + 96;
  let timelineRowIdx = 0;
  const timelineRowStepH = 74;

  // 5. Pre-scan Layered Stack (stack_layer)
  const stackLayerBeats = beats.filter((b) => b.draw.kind === "stack_layer");
  let stackCursorY = contentStartY + 10;
  let stackFirstY: number | null = null;
  let stackLayerCount = 0;
  const stackW = Math.min(1040, stageW - 96);
  const stackX = Math.round(stageLeft + 16);

  // 6. Pre-scan Graph Plot (graph_setup + graph_curve + graph_marker)
  const graphPlotX = stageLeft + 56;
  const graphPlotW = Math.min(750, Math.round(stageW * 0.63));
  const graphPlotTop = contentStartY + 60;
  const graphPlotH = 266;
  const graphPlotBottom = graphPlotTop + graphPlotH;
  const graphRailX = graphPlotX + graphPlotW + 30;
  const graphRailW = Math.max(220, stageRight - graphRailX - 28);
  let graphRailCursorY = graphPlotTop + 4;
  let graphCurveIndex = 0;
  let lastCurveKind: ExcalidrawGraphCurveKind = "u_curve";
  let graphMarkerBoxes: BoardBounds[] = [];

  // 7. Pre-scan Memory Trace (memory_strip + memory_pointer)
  let memCellCentersX: number[] = [];
  let memStripBottomY = contentStartY + 120;

  // 8. Pre-scan Tree Hierarchy (tree_root + tree_branch)
  const treeBranchBeats = beats
    .map((b, idx) => ({ b, idx }))
    .filter(({ b }) => b.draw.kind === "tree_branch");
  let treeRootBounds: BoardBounds | null = null;
  let treeBranchIdx = 0;

  // 9. Pre-scan Cycle Feedback (cycle_stage)
  const cycleStageBeats = beats
    .map((b, idx) => ({ b, idx }))
    .filter(({ b }) => b.draw.kind === "cycle_stage");
  const cycleStageBounds: BoardBounds[] = [];
  const cycleCenterX = Math.round(stageLeft + stageW / 2);
  const cycleCenterY = contentStartY + 188;
  const cycleRx = Math.min(390, Math.round(stageW * 0.34));
  const cycleRy = 128;
  let cycleSeenIdx = 0;

  // 10. Pre-scan Worked Example (worked_given + worked_step + worked_answer)
  let workedCursorY = contentStartY + 8;
  const workedLeft = stageLeft + 8;
  const workedW = stageW - 16;

  // -------------------------------------------------------------------------
  // BEAT-BY-BEAT EMISSION PASS (1-to-1 Speech <-> Elements Lock!)
  // -------------------------------------------------------------------------

  for (let bIdx = 0; bIdx < beats.length; bIdx++) {
    const beat = beats[bIdx];
    const draw = beat.draw;
    const beatEls: CompiledExcalidrawElement[] = [];
    const customData: ExcalidrawCustomData = {
      source: "ai_plan",
      topicNumber,
      stepId: step.stepId,
      beatIndex: bIdx,
    };
    const bp = `${step.stepId}_b${bIdx + 1}`;
    let pointTargetBounds: BoardBounds | undefined;

    // Beat 0 carries the step heading cleanly so the pen writes the heading then Beat 0's visual!
    const inheritedHeadingIds =
      bIdx === 0 ? headingElements.map((el) => el.id) : [];

    // Helper to record an element & register optional refId
    const pushEl = (el: CompiledExcalidrawElement) => {
      beatEls.push(el);
      allElements.push(el);
    };

    const registerRef = (refId: string | undefined, bounds: BoardBounds) => {
      if (refId) refBounds.set(refId, bounds);
      lastDrawnBounds = bounds;
      occupied.push(bounds);
      sceneBottomY = Math.max(sceneBottomY, bounds.y + bounds.height + 16);
    };

    if (draw.kind === "component_card") {
      const ci = cardInfos.find((c) => c.beatIndex === bIdx);
      const box = cardBoundsByBeat.get(bIdx) ?? {
        x: stageLeft + 24,
        y: sceneBottomY + 12,
        width: 340,
        height: 110,
      };
      const isHero = (ci?.cardStyle ?? "component") === "hero";
      const style = resolveColorStyle(ci?.color ?? draw.color, isHero);
      const cardData: ExcalidrawCustomData = {
        ...customData,
        nodeId: ci?.refId,
      };

      // Subtle tactile Neo-Brutalist offset shadow
      pushEl(makeShadowRect(`${bp}_sh`, box, cardData, 4));

      // Main card container
      const boxType = ci?.cardStyle === "decision" ? "diamond" : "rectangle";
      const mainRect = makeRect({
        id: `${bp}_card`,
        type: boxType,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        strokeColor: style.stroke,
        backgroundColor: style.bg,
        strokeWidth: isHero ? 2.4 : 2,
        strokeStyle: ci?.cardStyle === "callout" ? "dashed" : "solid",
        roughness: ci?.cardStyle === "formula_dark" ? 0.6 : 1.1,
        customData: cardData,
      });
      pushEl(mainRect);

      // Optional top accent bar for hero cards
      if (isHero && boxType === "rectangle") {
        pushEl(
          makeRect({
            id: `${bp}_accent`,
            x: box.x + 2,
            y: box.y + 2,
            width: box.width - 4,
            height: 6,
            strokeColor: "transparent",
            backgroundColor: style.accent,
            strokeWidth: 0,
            roughness: 0,
            roundness: null,
            customData: { ...cardData, role: "chip" },
          })
        );
      }

      // Title text
      const titleText =
        ci?.titleWrapped ||
        sanitizeHandwrittenMath(draw.title || draw.label || "Concept");
      const titleFontSize = isHero ? 17 : 15.5;
      const titleY = box.y + (isHero ? 14 : 12);
      const cardInnerTextData: ExcalidrawCustomData = {
        ...cardData,
        role: "chip",
      };
      pushEl(
        makeText({
          id: `${bp}_title`,
          x: box.x + 14,
          y: titleY,
          width: box.width - 28,
          height: ci?.titleHeight ?? 24,
          text: titleText,
          fontSize: titleFontSize,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: style.text,
          textAlign: "center",
          verticalAlign: "top",
          lineHeight: 1.22,
          customData: cardInnerTextData,
        })
      );

      let innerCursorY = titleY + (ci?.titleHeight ?? 24) + 5;

      // Mechanism / plain-English detail text
      if (ci?.detailWrapped) {
        pushEl(
          makeText({
            id: `${bp}_detail`,
            x: box.x + 14,
            y: innerCursorY,
            width: box.width - 28,
            height: ci.detailHeight,
            text: ci.detailWrapped,
            fontSize: 13.5,
            fontFamily:
              ci.cardStyle === "formula_dark"
                ? EXCALIDRAW_FONT_FAMILY.CASCADIA
                : EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
            strokeColor:
              ci.cardStyle === "formula_dark"
                ? EXCALIDRAW_PALETTE.chalkAccent
                : EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "center",
            verticalAlign: "top",
            lineHeight: 1.25,
            customData: cardInnerTextData,
          })
        );
        innerCursorY += ci.detailHeight + 8;
      }

      // Nested sub-component chips (2 per row inside the card!)
      const chips = ci?.chips ?? [];
      if (chips.length > 0 && boxType === "rectangle") {
        const chipGap = 8;
        const innerPad = 14;
        const chipRowW = box.width - innerPad * 2;
        for (let rowStart = 0; rowStart < chips.length; rowStart += 2) {
          const rowChips = chips.slice(rowStart, rowStart + 2);
          const chipW = Math.floor(
            (chipRowW - chipGap * (rowChips.length - 1)) / rowChips.length
          );
          rowChips.forEach((chipLabel, idx) => {
            const cx = box.x + innerPad + idx * (chipW + chipGap);
            const chipBoxId = `${bp}_ch_${rowStart + idx}`;
            const chipTxtId = `${bp}_cht_${rowStart + idx}`;
            const cleanChip =
              chipLabel.length > 22 ? `${chipLabel.slice(0, 20)}…` : chipLabel;
            pushEl(
              makeRect({
                id: chipBoxId,
                x: cx,
                y: innerCursorY,
                width: chipW,
                height: 25,
                strokeColor: style.stroke,
                backgroundColor: style.chipBg,
                strokeWidth: 1.2,
                roughness: 0.5,
                boundElements: [{ id: chipTxtId, type: "text" }],
                customData: { ...cardData, role: "chip" },
              })
            );
            pushEl(
              makeText({
                id: chipTxtId,
                x: cx + 4,
                y: innerCursorY + 4,
                width: chipW - 8,
                height: 17,
                text: cleanChip,
                fontSize: 11.5,
                fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
                strokeColor:
                  ci?.cardStyle === "formula_dark"
                    ? EXCALIDRAW_PALETTE.chalkText
                    : EXCALIDRAW_PALETTE.charcoal,
                textAlign: "center",
                verticalAlign: "middle",
                containerId: chipBoxId,
                customData: { ...cardData, role: "chip" },
              })
            );
          });
          innerCursorY += 31;
        }
      }

      // Optional hand-drawn doodle cleanly above the card
      if (ci?.doodle) {
        for (const dEl of emitMiniDoodle({
          idPrefix: `${bp}_dd`,
          doodle: ci.doodle,
          cx: box.x + box.width / 2,
          topY: box.y - 32,
          customData: cardData,
        })) {
          pushEl(dEl);
        }
      }

      registerRef(ci?.refId ?? draw.id, box);
    } else if (draw.kind === "connect_arrow") {
      const refEntries = Array.from(refBounds.entries());
      const fromBox =
        (draw.fromId ? refBounds.get(draw.fromId) : undefined) ??
        (refEntries.length >= 2 ? refEntries[refEntries.length - 2][1] : undefined);
      const toBox =
        (draw.toId ? refBounds.get(draw.toId) : undefined) ??
        (refEntries.length >= 1 ? refEntries[refEntries.length - 1][1] : undefined);

      if (fromBox && toBox && fromBox !== toBox) {
        const dx = toBox.x + toBox.width / 2 - (fromBox.x + fromBox.width / 2);
        const dy = toBox.y + toBox.height / 2 - (fromBox.y + fromBox.height / 2);
        const isHorizontalPair = Math.abs(dx) > Math.abs(dy) && Math.abs(dy) < 90;
        const leftBox = dx >= 0 ? fromBox : toBox;
        const rightBox = dx >= 0 ? toBox : fromBox;
        const horizontalGutter = Math.max(
          0,
          rightBox.x - (leftBox.x + leftBox.width)
        );

        const rawLbl = [draw.label, draw.payload]
          .filter(Boolean)
          .map((s) => sanitizeHandwrittenMath(s!))
          .join(" · ");

        const wrapped = rawLbl ? wrapText(rawLbl, 24) : "";
        const m = wrapped
          ? measureTextBlock(
              wrapped,
              12.5,
              EXCALIDRAW_FONT_FAMILY.VIRGIL,
              1.18
            )
          : { width: 0, height: 0, lineCount: 0 };
        const pillW = wrapped ? Math.min(220, Math.max(74, m.width + 14)) : 0;
        const pillH = wrapped ? Math.max(26, m.height + 6) : 0;

        const rectHitsOccupied = (cand: BoardBounds, pad = 6): boolean =>
          occupied.some(
            (o) =>
              cand.x - pad < o.x + o.width &&
              cand.x + cand.width + pad > o.x &&
              cand.y - pad < o.y + o.height &&
              cand.y + cand.height + pad > o.y
          );

        const clampPillX = (cx: number) =>
          Math.max(
            stageLeft + 4,
            Math.min(stageRight - pillW - 4, Math.round(cx - pillW / 2))
          );

        const gutterCenterX =
          leftBox.x + leftBox.width + horizontalGutter / 2;

        // When two side-by-side cards have a tight horizontal gutter (< pillW + 18px),
        // route an overhead (or underneath) arch arrow so the payload pill sits cleanly
        // in open breathing space and NEVER overlaps either card!
        const useArchRoute =
          isHorizontalPair &&
          Boolean(wrapped) &&
          horizontalGutter < pillW + 18;

        let startPt: { x: number; y: number };
        let endPt: { x: number; y: number };
        let pts: Array<[number, number]>;
        let pillBounds: BoardBounds | null = null;

        if (useArchRoute) {
          const topY = Math.min(fromBox.y, toBox.y);
          const botY = Math.max(
            fromBox.y + fromBox.height,
            toBox.y + toBox.height
          );
          const aboveCand: BoardBounds = {
            x: clampPillX(gutterCenterX),
            y: Math.round(topY - pillH - 14),
            width: pillW,
            height: pillH,
          };
          const belowCand: BoardBounds = {
            x: clampPillX(gutterCenterX),
            y: Math.round(botY + 14),
            width: pillW,
            height: pillH,
          };

          const goAbove =
            aboveCand.y >= contentStartY - 4 && !rectHitsOccupied(aboveCand, 4);
          if (goAbove) {
            const sx =
              dx >= 0
                ? fromBox.x + fromBox.width - 26
                : fromBox.x + 26;
            const ex =
              dx >= 0 ? toBox.x + 26 : toBox.x + toBox.width - 26;
            startPt = { x: Math.round(sx), y: Math.round(fromBox.y - 4) };
            endPt = { x: Math.round(ex), y: Math.round(toBox.y - 4) };
            pts = [
              [0, 0],
              [
                Math.round((endPt.x - startPt.x) / 2),
                Math.round(topY - 12 - startPt.y),
              ],
              [endPt.x - startPt.x, endPt.y - startPt.y],
            ];
            pillBounds = aboveCand;
          } else {
            const sx =
              dx >= 0
                ? fromBox.x + fromBox.width - 26
                : fromBox.x + 26;
            const ex =
              dx >= 0 ? toBox.x + 26 : toBox.x + toBox.width - 26;
            startPt = {
              x: Math.round(sx),
              y: Math.round(fromBox.y + fromBox.height + 4),
            };
            endPt = {
              x: Math.round(ex),
              y: Math.round(toBox.y + toBox.height + 4),
            };
            pts = [
              [0, 0],
              [
                Math.round((endPt.x - startPt.x) / 2),
                Math.round(botY + 14 - startPt.y),
              ],
              [endPt.x - startPt.x, endPt.y - startPt.y],
            ];
            const safeBelow = { ...belowCand };
            let guard = 0;
            while (rectHitsOccupied(safeBelow, 4) && guard < 6) {
              safeBelow.y += pillH + 10;
              guard++;
            }
            pillBounds = safeBelow;
          }
        } else {
          startPt = perimeterPoint(fromBox, dx, dy, 6);
          endPt = perimeterPoint(toBox, -dx, -dy, 6);
          const relX = endPt.x - startPt.x;
          const relY = endPt.y - startPt.y;
          const midX = relX / 2;
          const midY = relY / 2;
          const dist = Math.max(1, Math.hypot(relX, relY));
          const needsCurve = dist > 380 && Math.abs(dy) < 40;
          pts = needsCurve
            ? [
                [0, 0],
                [Math.round(midX), Math.round(midY - 36)],
                [relX, relY],
              ]
            : [
                [0, 0],
                [relX, relY],
              ];

          if (wrapped) {
            const absMidX = startPt.x + midX;
            const absMidY =
              startPt.y + (needsCurve ? midY - 40 : midY - pillH / 2 - 12);
            const primaryCand: BoardBounds = {
              x: clampPillX(absMidX),
              y: Math.round(absMidY),
              width: pillW,
              height: pillH,
            };
            if (!rectHitsOccupied(primaryCand, 4)) {
              pillBounds = primaryCand;
            } else {
              const topY = Math.min(fromBox.y, toBox.y);
              const botY = Math.max(
                fromBox.y + fromBox.height,
                toBox.y + toBox.height
              );
              const altAbove: BoardBounds = {
                x: clampPillX(absMidX),
                y: Math.round(topY - pillH - 12),
                width: pillW,
                height: pillH,
              };
              if (
                altAbove.y >= contentStartY - 4 &&
                !rectHitsOccupied(altAbove, 4)
              ) {
                pillBounds = altAbove;
              } else {
                pillBounds = {
                  x: clampPillX(absMidX),
                  y: Math.round(botY + 12),
                  width: pillW,
                  height: pillH,
                };
              }
            }
          }
        }

        pushEl(
          makeArrow({
            id: `${bp}_arr`,
            x: startPt.x,
            y: startPt.y,
            points: pts,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            strokeWidth: 2.4,
            strokeStyle: draw.lineStyle === "dashed" ? "dashed" : "solid",
            customData,
          })
        );

        if (wrapped && pillBounds) {
          const pillId = `${bp}_apill`;
          const pillTxtId = `${bp}_atxt`;
          pushEl(
            makeRect({
              id: pillId,
              x: pillBounds.x,
              y: pillBounds.y,
              width: pillBounds.width,
              height: pillBounds.height,
              strokeColor: EXCALIDRAW_PALETTE.coral,
              backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
              strokeWidth: 1.4,
              roughness: 0.6,
              boundElements: [{ id: pillTxtId, type: "text" }],
              customData: { ...customData, role: "edge_label" },
            })
          );
          pushEl(
            makeText({
              id: pillTxtId,
              x: pillBounds.x + 5,
              y: pillBounds.y + 3,
              width: pillBounds.width - 10,
              height: pillBounds.height - 6,
              text: wrapped,
              fontSize: 12.5,
              fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
              strokeColor: EXCALIDRAW_PALETTE.charcoal,
              textAlign: "center",
              verticalAlign: "middle",
              containerId: pillId,
              lineHeight: 1.18,
              customData: { ...customData, role: "edge_label" },
            })
          );
          occupied.push(pillBounds);
          lastDrawnBounds = pillBounds;
          sceneBottomY = Math.max(
            sceneBottomY,
            pillBounds.y + pillBounds.height + 16
          );
        }
      }
    } else if (draw.kind === "formula_block") {
      const titleStr = sanitizeHandwrittenMath(
        draw.title || draw.label || "Key Formula"
      );
      const eqStr = sanitizeHandwrittenMath(
        draw.formula || draw.text || draw.detail || titleStr
      );
      const wrappedEq = wrapText(eqStr, 46);
      const eqM = measureTextBlock(
        wrappedEq,
        21,
        EXCALIDRAW_FONT_FAMILY.CASCADIA,
        1.3
      );
      const boxW = Math.min(stageW - 80, Math.max(580, eqM.width + 72));
      const boxH = Math.max(96, eqM.height + 54);
      const boxX = Math.round(stageLeft + (stageW - boxW) / 2);
      const boxY = Math.max(contentStartY + 10, sceneBottomY);
      const box: BoardBounds = { x: boxX, y: boxY, width: boxW, height: boxH };

      pushEl(makeShadowRect(`${bp}_fsh`, box, customData, 5));
      pushEl(
        makeRect({
          id: `${bp}_fbox`,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          strokeColor: EXCALIDRAW_PALETTE.ochre,
          backgroundColor: EXCALIDRAW_PALETTE.chalkboard,
          strokeWidth: 2.4,
          roughness: 0.7,
          customData,
        })
      );
      pushEl(
        makeText({
          id: `${bp}_ftitle`,
          x: box.x + 20,
          y: box.y + 10,
          width: box.width - 40,
          height: 20,
          text: `★ ${titleStr.toUpperCase()}`,
          fontSize: 11.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.softSand,
          textAlign: "center",
          verticalAlign: "top",
          customData,
        })
      );
      pushEl(
        makeText({
          id: `${bp}_feq`,
          x: box.x + 24,
          y: box.y + 34,
          width: box.width - 48,
          height: eqM.height + 8,
          text: wrappedEq,
          fontSize: 21,
          fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
          strokeColor: EXCALIDRAW_PALETTE.chalkAccent,
          textAlign: "center",
          verticalAlign: "middle",
          lineHeight: 1.3,
          customData,
        })
      );

      formulaHeroBounds = box;
      registerRef(draw.id || "formula", box);
    } else if (draw.kind === "formula_callout") {
      const totalCallouts = Math.max(1, formulaCalloutBeats.length);
      const idx = formulaCalloutIdx++;
      const cols = Math.min(4, totalCallouts);
      const colIdx = idx % cols;
      const rowIdx = Math.floor(idx / cols);
      const gap = 22;
      const cardW = Math.floor((stageW - gap * (cols - 1)) / cols);
      const baseTopY = formulaHeroBounds
        ? formulaHeroBounds.y + formulaHeroBounds.height + 56 + rowIdx * 172
        : sceneBottomY + 24;
      const cx = stageLeft + colIdx * (cardW + gap);

      const sym = sanitizeHandwrittenMath(draw.symbol || draw.label || "Term");
      const meaning = wrapText(
        sanitizeHandwrittenMath(draw.meaning || draw.detail || draw.text || ""),
        Math.max(18, Math.floor((cardW - 24) / 7.8))
      );
      const example = draw.example
        ? wrapText(
            sanitizeHandwrittenMath(draw.example),
            Math.max(18, Math.floor((cardW - 24) / 7.6))
          )
        : "";
      const mM = measureTextBlock(
        meaning || sym,
        13.5,
        EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
        1.24
      );
      const eM = example
        ? measureTextBlock(example, 12.5, EXCALIDRAW_FONT_FAMILY.VIRGIL, 1.2)
        : { width: 0, height: 0, lineCount: 0 };
      const cardH = Math.max(108, 48 + mM.height + (eM.height > 0 ? eM.height + 10 : 0) + 14);
      const cardBounds: BoardBounds = {
        x: cx,
        y: baseTopY,
        width: cardW,
        height: cardH,
      };
      const cycleColors: ExcalidrawNodeColor[] = [
        "coral",
        "mint",
        "butter",
        "lavender",
      ];
      const style = resolveColorStyle(
        draw.color ?? cycleColors[idx % cycleColors.length],
        false
      );

      // Arrow connecting formula hero down to this symbol card
      if (formulaHeroBounds && rowIdx === 0) {
        const anchorFrac = (colIdx + 0.5) / cols;
        const startX = Math.round(
          formulaHeroBounds.x + 48 + anchorFrac * (formulaHeroBounds.width - 96)
        );
        const startY = formulaHeroBounds.y + formulaHeroBounds.height + 4;
        const endX = Math.round(cx + cardW / 2);
        const endY = baseTopY - 6;
        pushEl(
          makeArrow({
            id: `${bp}_fcarr`,
            x: startX,
            y: startY,
            points: [
              [0, 0],
              [endX - startX, endY - startY],
            ],
            strokeColor: style.stroke,
            strokeWidth: 2.2,
            customData,
          })
        );
      }

      pushEl(makeShadowRect(`${bp}_fcsh`, cardBounds, customData, 3));
      pushEl(
        makeRect({
          id: `${bp}_fccard`,
          x: cardBounds.x,
          y: cardBounds.y,
          width: cardBounds.width,
          height: cardBounds.height,
          strokeColor: style.stroke,
          backgroundColor: style.bg,
          strokeWidth: 2,
          customData,
        })
      );

      // Symbol dark pill at top of card
      const symPillW = Math.min(cardW - 24, Math.max(66, sym.length * 11 + 26));
      const symPillId = `${bp}_fcsym`;
      const symTxtId = `${bp}_fcsym_t`;
      pushEl(
        makeRect({
          id: symPillId,
          x: cardBounds.x + Math.round((cardW - symPillW) / 2),
          y: cardBounds.y + 10,
          width: symPillW,
          height: 28,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.chalkboard,
          strokeWidth: 1.5,
          roughness: 0.4,
          boundElements: [{ id: symTxtId, type: "text" }],
          customData,
        })
      );
      pushEl(
        makeText({
          id: symTxtId,
          x: cardBounds.x + Math.round((cardW - symPillW) / 2) + 6,
          y: cardBounds.y + 14,
          width: symPillW - 12,
          height: 20,
          text: sym,
          fontSize: 14,
          fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
          strokeColor: EXCALIDRAW_PALETTE.chalkAccent,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: symPillId,
          customData,
        })
      );

      if (meaning) {
        pushEl(
          makeText({
            id: `${bp}_fcmean`,
            x: cardBounds.x + 12,
            y: cardBounds.y + 46,
            width: cardW - 24,
            height: mM.height,
            text: meaning,
            fontSize: 13.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: "center",
            verticalAlign: "top",
            lineHeight: 1.24,
            customData,
          })
        );
      }

      if (example) {
        pushEl(
          makeText({
            id: `${bp}_fcex`,
            x: cardBounds.x + 12,
            y: cardBounds.y + 46 + mM.height + 6,
            width: cardW - 24,
            height: eM.height,
            text: example,
            fontSize: 12.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: "#2E6F40",
            textAlign: "center",
            verticalAlign: "top",
            lineHeight: 1.2,
            customData,
          })
        );
      }

      registerRef(draw.id, cardBounds);
    } else if (draw.kind === "table_setup") {
      const headers =
        draw.headers && draw.headers.length >= 2
          ? draw.headers.slice(0, 4)
          : ["Dimension", "Option A", "Option B"];
      tableHeaders = headers;
      tableRowCount = 0;
      tableCursorY = Math.max(contentStartY + 8, sceneBottomY);

      const titleStr = sanitizeHandwrittenMath(
        draw.title || "Side-by-Side Comparison"
      );
      pushEl(
        makeText({
          id: `${bp}_ttitle`,
          x: stageLeft + 8,
          y: tableCursorY,
          width: stageW - 16,
          height: 24,
          text: `✎ ${titleStr}`,
          fontSize: 15,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.coral,
          textAlign: "left",
          verticalAlign: "top",
          customData: { ...customData, role: "sketch" },
        })
      );
      tableCursorY += 28;

      // Smart column widths: col 0 slightly narrower (24%), value columns split remainder
      const totalW = stageW - 16;
      if (headers.length === 2) {
        tableColWidths = [Math.round(totalW * 0.34), totalW - Math.round(totalW * 0.34)];
      } else {
        const firstW = Math.round(totalW * 0.22);
        const restW = Math.floor((totalW - firstW) / (headers.length - 1));
        tableColWidths = [
          firstW,
          ...Array.from({ length: headers.length - 1 }, () => restW),
        ];
      }

      const hdrColors = [
        EXCALIDRAW_PALETTE.warmPaper,
        EXCALIDRAW_PALETTE.coralSoft,
        EXCALIDRAW_PALETTE.mintSoft,
        EXCALIDRAW_PALETTE.lavenderSoft,
      ];
      const wrappedHdrs = headers.map((h, i) =>
        wrapText(
          sanitizeHandwrittenMath(h),
          Math.max(12, Math.floor((tableColWidths[i] - 20) / 8.4))
        )
      );
      const hdrH = Math.max(
        42,
        ...wrappedHdrs.map(
          (wh) =>
            measureTextBlock(wh, 14.5, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.2)
              .height + 14
        )
      );

      let cx = stageLeft + 8;
      wrappedHdrs.forEach((wh, cIdx) => {
        const cw = tableColWidths[cIdx];
        const cellId = `${bp}_th_${cIdx}`;
        const txtId = `${bp}_tht_${cIdx}`;
        pushEl(
          makeRect({
            id: cellId,
            x: cx,
            y: tableCursorY,
            width: cw,
            height: hdrH,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            backgroundColor: hdrColors[cIdx % hdrColors.length],
            strokeWidth: 1.8,
            roughness: 0.6,
            roundness: null,
            boundElements: [{ id: txtId, type: "text" }],
            customData: { ...customData, role: "sketch" },
          })
        );
        pushEl(
          makeText({
            id: txtId,
            x: cx + 10,
            y: tableCursorY + 6,
            width: cw - 20,
            height: hdrH - 12,
            text: wh,
            fontSize: 14.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: cIdx === 0 ? "left" : "center",
            verticalAlign: "middle",
            containerId: cellId,
            customData: { ...customData, role: "sketch" },
          })
        );
        cx += cw;
      });

      const hdrBounds: BoardBounds = {
        x: stageLeft + 8,
        y: tableCursorY - 28,
        width: totalW,
        height: hdrH + 28,
      };
      tableCursorY += hdrH;
      registerRef(draw.id || "table", hdrBounds);
    } else if (draw.kind === "table_row") {
      if (tableHeaders.length === 0) {
        const colCnt = Math.max(2, (draw.cells ?? []).length);
        tableHeaders = Array.from({ length: colCnt }, (_, i) => `Col ${i + 1}`);
        const totalW = stageW - 16;
        const w = Math.floor(totalW / colCnt);
        tableColWidths = Array.from({ length: colCnt }, () => w);
        tableCursorY = Math.max(contentStartY + 12, sceneBottomY);
      }
      const rIdx = tableRowCount++;
      const colCnt = tableColWidths.length;
      const rawCells = draw.cells ?? [];
      const wrappedCells = Array.from({ length: colCnt }, (_, cIdx) =>
        wrapText(
          sanitizeHandwrittenMath(rawCells[cIdx] ?? ""),
          Math.max(12, Math.floor((tableColWidths[cIdx] - 20) / 8.0))
        )
      );
      const rowH = Math.max(
        46,
        ...wrappedCells.map(
          (txt) =>
            measureTextBlock(txt || " ", 14, EXCALIDRAW_FONT_FAMILY.EXCALIFONT, 1.24)
              .height + 16
        )
      );
      const rowBg =
        rIdx % 2 === 0 ? EXCALIDRAW_PALETTE.cream : EXCALIDRAW_PALETTE.warmPaper;

      let cx = stageLeft + 8;
      wrappedCells.forEach((txt, cIdx) => {
        const cw = tableColWidths[cIdx];
        const isHl = draw.highlightCol === cIdx;
        const cellId = `${bp}_td_${cIdx}`;
        const txtId = `${bp}_tdt_${cIdx}`;
        pushEl(
          makeRect({
            id: cellId,
            x: cx,
            y: tableCursorY,
            width: cw,
            height: rowH,
            strokeColor: isHl ? EXCALIDRAW_PALETTE.coral : EXCALIDRAW_PALETTE.softSand,
            backgroundColor: isHl ? EXCALIDRAW_PALETTE.butterSoft : rowBg,
            strokeWidth: isHl ? 1.8 : 1.3,
            roughness: 0.4,
            roundness: null,
            boundElements: [{ id: txtId, type: "text" }],
            customData: { ...customData, role: "sketch" },
          })
        );
        pushEl(
          makeText({
            id: txtId,
            x: cx + 10,
            y: tableCursorY + 6,
            width: cw - 20,
            height: rowH - 12,
            text: txt,
            fontSize: 14,
            fontFamily:
              cIdx === 0
                ? EXCALIDRAW_FONT_FAMILY.NUNITO
                : EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: cIdx === 0 ? "left" : "center",
            verticalAlign: "middle",
            containerId: cellId,
            lineHeight: 1.24,
            customData: { ...customData, role: "sketch" },
          })
        );
        cx += cw;
      });

      const rowBounds: BoardBounds = {
        x: stageLeft + 8,
        y: tableCursorY,
        width: tableColWidths.reduce((a, b) => a + b, 0),
        height: rowH,
      };
      tableCursorY += rowH;
      registerRef(draw.id, rowBounds);
    } else if (draw.kind === "timeline_setup") {
      const actors =
        draw.actors && draw.actors.length >= 2
          ? draw.actors.slice(0, 3)
          : ["Sender", "Receiver"];
      const actorCount = actors.length;
      const startY = Math.max(contentStartY + 10, sceneBottomY);
      const actorW = actorCount === 3 ? 210 : 250;
      const actorH = 44;
      const laneW = stageW - 260; // leave right side for step note callouts
      const actorStartX = stageLeft + 24;
      const actorStepX =
        actorCount === 2
          ? laneW - actorW
          : Math.floor((laneW - actorW) / (actorCount - 1));

      const lifelineH = Math.max(150, timelineStepsTotal * timelineRowStepH + 46);
      const actorColors: ExcalidrawNodeColor[] = ["coral", "mint", "lavender"];
      timelineActorXs = [];
      timelineFirstRowY = startY + actorH + 46;
      timelineRowIdx = 0;

      actors.forEach((actorName, idx) => {
        const ax = actorStartX + idx * actorStepX;
        const centerX = Math.round(ax + actorW / 2);
        timelineActorXs.push(centerX);
        const st = resolveColorStyle(actorColors[idx % actorColors.length], true);
        const boxId = `${bp}_act_${idx}`;
        const txtId = `${bp}_actt_${idx}`;
        pushEl(
          makeShadowRect(
            `${bp}_actsh_${idx}`,
            { x: ax, y: startY, width: actorW, height: actorH },
            customData,
            3
          )
        );
        pushEl(
          makeRect({
            id: boxId,
            x: ax,
            y: startY,
            width: actorW,
            height: actorH,
            strokeColor: st.stroke,
            backgroundColor: st.bg,
            strokeWidth: 2,
            boundElements: [{ id: txtId, type: "text" }],
            customData: { ...customData, role: "sketch" },
          })
        );
        pushEl(
          makeText({
            id: txtId,
            x: ax + 8,
            y: startY + 8,
            width: actorW - 16,
            height: actorH - 16,
            text: sanitizeHandwrittenMath(actorName),
            fontSize: 14.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: "center",
            verticalAlign: "middle",
            containerId: boxId,
            customData: { ...customData, role: "sketch" },
          })
        );
        pushEl(
          makeLine({
            id: `${bp}_life_${idx}`,
            x: centerX,
            y: startY + actorH + 4,
            points: [
              [0, 0],
              [0, lifelineH],
            ],
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            strokeWidth: 1.8,
            strokeStyle: "dashed",
            opacity: 70,
            customData: { ...customData, role: "sketch" },
          })
        );
      });

      registerRef(draw.id || "timeline", {
        x: actorStartX,
        y: startY,
        width: laneW,
        height: actorH + lifelineH + 10,
      });
    } else if (draw.kind === "timeline_step") {
      if (timelineActorXs.length < 2) {
        timelineActorXs = [stageLeft + 150, stageLeft + stageW - 380];
        timelineFirstRowY = Math.max(contentStartY + 60, sceneBottomY);
      }
      const fromI = Math.max(
        0,
        Math.min(timelineActorXs.length - 1, draw.fromIndex ?? 0)
      );
      const toI = Math.max(
        0,
        Math.min(
          timelineActorXs.length - 1,
          draw.toIndex ?? (fromI === 0 ? 1 : 0)
        )
      );
      const rowY = timelineFirstRowY + timelineRowIdx * timelineRowStepH;
      timelineRowIdx++;

      const x1 = timelineActorXs[fromI];
      const x2 = timelineActorXs[toI];
      const dir = x2 >= x1 ? 1 : -1;
      const strokeColor =
        draw.color === "mint"
          ? "#3E7B32"
          : draw.color === "lavender"
            ? EXCALIDRAW_PALETTE.lavenderStroke
            : dir > 0
              ? EXCALIDRAW_PALETTE.coral
              : "#3E7B32";

      pushEl(
        makeArrow({
          id: `${bp}_tarr`,
          x: x1 + dir * 8,
          y: rowY,
          points: [
            [0, 0],
            [x2 - x1 - dir * 16, 0],
          ],
          strokeColor,
          strokeWidth: 2.5,
          customData: { ...customData, role: "sketch" },
        })
      );

      const lbl = sanitizeHandwrittenMath(
        draw.label || draw.title || `Step ${timelineRowIdx}`
      );
      const minX = Math.min(x1, x2) + 14;
      const spanW = Math.max(120, Math.abs(x2 - x1) - 28);
      pushEl(
        makeText({
          id: `${bp}_tlbl`,
          x: minX,
          y: rowY - 26,
          width: spanW,
          height: 22,
          text: lbl,
          fontSize: 14,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "bottom",
          customData: { ...customData, role: "sketch" },
        })
      );

      // Plain-English note pill cleanly on the right of the timeline
      const noteRaw = draw.note || draw.detail;
      const noteX = timelineActorXs[timelineActorXs.length - 1] + 54;
      const noteW = Math.max(180, stageRight - noteX - 8);
      if (noteRaw) {
        const noteWrap = wrapText(
          sanitizeHandwrittenMath(noteRaw),
          Math.max(18, Math.floor((noteW - 18) / 7.5))
        );
        const nm = measureTextBlock(
          noteWrap,
          12.5,
          EXCALIDRAW_FONT_FAMILY.VIRGIL,
          1.2
        );
        const noteH = Math.max(36, nm.height + 12);
        const nBoxId = `${bp}_tnote`;
        const nTxtId = `${bp}_tnotet`;
        pushEl(
          makeRect({
            id: nBoxId,
            x: noteX,
            y: rowY - Math.round(noteH / 2),
            width: noteW,
            height: noteH,
            strokeColor: EXCALIDRAW_PALETTE.softSand,
            backgroundColor: EXCALIDRAW_PALETTE.cream,
            strokeWidth: 1.4,
            strokeStyle: "dashed",
            boundElements: [{ id: nTxtId, type: "text" }],
            customData: { ...customData, role: "handwritten_note" },
          })
        );
        pushEl(
          makeText({
            id: nTxtId,
            x: noteX + 8,
            y: rowY - Math.round(noteH / 2) + 5,
            width: noteW - 16,
            height: noteH - 10,
            text: noteWrap,
            fontSize: 12.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: "left",
            verticalAlign: "middle",
            containerId: nBoxId,
            lineHeight: 1.2,
            customData: { ...customData, role: "handwritten_note" },
          })
        );
      }

      registerRef(draw.id, {
        x: Math.min(x1, x2),
        y: rowY - 28,
        width: stageRight - Math.min(x1, x2) - 8,
        height: 60,
      });
    } else if (draw.kind === "stack_layer") {
      if (stackFirstY === null) {
        stackCursorY = Math.max(contentStartY + 10, sceneBottomY);
        stackFirstY = stackCursorY;
      }
      const idx = stackLayerCount++;
      const cycleColors: ExcalidrawNodeColor[] = [
        "coral",
        "butter",
        "mint",
        "lavender",
        "ochre",
      ];
      const st = resolveColorStyle(
        draw.color ?? cycleColors[idx % cycleColors.length],
        false
      );
      const layerNum = draw.layerNumber ?? idx + 1;
      const nameStr = sanitizeHandwrittenMath(
        draw.title || draw.label || `Layer ${layerNum}`
      );
      const detailStr = draw.detail ? sanitizeHandwrittenMath(draw.detail) : "";
      const chips = (draw.chips ?? [])
        .map((c) => sanitizeHandwrittenMath(c))
        .filter(Boolean)
        .slice(0, 3);

      const leftTextW = chips.length > 0 ? Math.round(stackW * 0.56) : stackW - 90;
      const nameWrap = wrapText(nameStr, Math.floor(leftTextW / 9.4));
      const detailWrap = detailStr ? wrapText(detailStr, Math.floor(leftTextW / 8)) : "";
      const nm = measureTextBlock(nameWrap, 16, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.2);
      const dm = detailWrap
        ? measureTextBlock(detailWrap, 13.5, EXCALIDRAW_FONT_FAMILY.EXCALIFONT, 1.24)
        : { width: 0, height: 0, lineCount: 0 };
      const layerH = Math.max(66, 16 + nm.height + (dm.height > 0 ? dm.height + 4 : 0) + 14);
      const box: BoardBounds = { x: stackX, y: stackCursorY, width: stackW, height: layerH };

      pushEl(makeShadowRect(`${bp}_lsh`, box, customData, 4));
      pushEl(
        makeRect({
          id: `${bp}_lbox`,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          strokeColor: st.stroke,
          backgroundColor: st.bg,
          strokeWidth: 2,
          customData: { ...customData, role: "sketch" },
        })
      );

      // Left layer number badge
      const badgeId = `${bp}_lnum`;
      const badgeTxtId = `${bp}_lnumt`;
      pushEl(
        makeRect({
          id: badgeId,
          x: box.x + 14,
          y: box.y + Math.round((layerH - 34) / 2),
          width: 40,
          height: 34,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.chalkboard,
          strokeWidth: 1.5,
          roughness: 0.4,
          boundElements: [{ id: badgeTxtId, type: "text" }],
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: badgeTxtId,
          x: box.x + 18,
          y: box.y + Math.round((layerH - 22) / 2),
          width: 32,
          height: 22,
          text: String(layerNum).padStart(2, "0"),
          fontSize: 13.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
          strokeColor: EXCALIDRAW_PALETTE.chalkAccent,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: badgeId,
          customData: { ...customData, role: "sketch" },
        })
      );

      // Layer name + detail
      pushEl(
        makeText({
          id: `${bp}_lname`,
          x: box.x + 68,
          y: box.y + 12,
          width: leftTextW,
          height: nm.height,
          text: nameWrap,
          fontSize: 16,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "left",
          verticalAlign: "top",
          customData: { ...customData, role: "sketch" },
        })
      );
      if (detailWrap) {
        pushEl(
          makeText({
            id: `${bp}_ldet`,
            x: box.x + 68,
            y: box.y + 14 + nm.height,
            width: leftTextW,
            height: dm.height,
            text: detailWrap,
            fontSize: 13.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "left",
            verticalAlign: "top",
            customData: { ...customData, role: "sketch" },
          })
        );
      }

      // Right-hand nested sub-chips inside the layer
      if (chips.length > 0) {
        const chipsAreaX = box.x + 68 + leftTextW + 14;
        const chipsAreaW = box.x + box.width - 14 - chipsAreaX;
        const cW = Math.min(138, Math.floor((chipsAreaW - 8 * (chips.length - 1)) / chips.length));
        const chipY = box.y + Math.round((layerH - 28) / 2);
        chips.forEach((ch, cIdx) => {
          const cx = chipsAreaX + cIdx * (cW + 8);
          const cid = `${bp}_lch_${cIdx}`;
          const ctid = `${bp}_lcht_${cIdx}`;
          pushEl(
            makeRect({
              id: cid,
              x: cx,
              y: chipY,
              width: cW,
              height: 28,
              strokeColor: st.stroke,
              backgroundColor: EXCALIDRAW_PALETTE.cream,
              strokeWidth: 1.2,
              roughness: 0.4,
              boundElements: [{ id: ctid, type: "text" }],
              customData: { ...customData, role: "chip" },
            })
          );
          pushEl(
            makeText({
              id: ctid,
              x: cx + 4,
              y: chipY + 5,
              width: cW - 8,
              height: 18,
              text: ch.length > 18 ? `${ch.slice(0, 16)}…` : ch,
              fontSize: 11.5,
              fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
              strokeColor: EXCALIDRAW_PALETTE.charcoal,
              textAlign: "center",
              verticalAlign: "middle",
              containerId: cid,
              customData: { ...customData, role: "chip" },
            })
          );
        });
      }

      stackCursorY += layerH + 12;

      // On the last stack layer, emit the tall directional data-flow arrow on the right
      if (stackLayerCount === stackLayerBeats.length && stackFirstY !== null) {
        const flowArrowX = stackX + stackW + 38;
        const flowH = Math.max(60, stackCursorY - 12 - stackFirstY - 16);
        const dir = draw.flowDir ?? "up";
        pushEl(
          makeArrow({
            id: `${bp}_flowdir`,
            x: flowArrowX,
            y: dir === "up" ? stackCursorY - 20 : stackFirstY + 8,
            points: [
              [0, 0],
              [0, dir === "up" ? -flowH : flowH],
            ],
            strokeColor: EXCALIDRAW_PALETTE.coral,
            strokeWidth: 2.8,
            startArrowhead: dir === "both" ? "arrow" : null,
            endArrowhead: "arrow",
            customData: { ...customData, role: "sketch" },
          })
        );
      }

      registerRef(draw.id, box);
    } else if (draw.kind === "graph_setup") {
      graphCurveIndex = 0;
      graphMarkerBoxes = [];
      graphRailCursorY = graphPlotTop + 6;
      const gTitle = sanitizeHandwrittenMath(draw.title || "Concept Plot");
      const frameBounds: BoardBounds = {
        x: stageLeft + 8,
        y: contentStartY + 6,
        width: stageW - 16,
        height: graphPlotH + 116,
      };
      pushEl(
        makeRect({
          id: `${bp}_gframe`,
          x: frameBounds.x,
          y: frameBounds.y,
          width: frameBounds.width,
          height: frameBounds.height,
          strokeColor: EXCALIDRAW_PALETTE.softSand,
          backgroundColor: EXCALIDRAW_PALETTE.warmPaper,
          strokeWidth: 1.6,
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_gtitle`,
          x: frameBounds.x + 20,
          y: frameBounds.y + 12,
          width: graphPlotW,
          height: 22,
          text: `✎ ${gTitle}`,
          fontSize: 15,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.coral,
          customData: { ...customData, role: "sketch" },
        })
      );

      // Subtle dashed gridlines
      for (const frac of [0.25, 0.5, 0.75]) {
        const gy = Math.round(graphPlotBottom - graphPlotH * frac);
        pushEl(
          makeLine({
            id: `${bp}_grid_${Math.round(frac * 100)}`,
            x: graphPlotX,
            y: gy,
            points: [
              [0, 0],
              [graphPlotW, 0],
            ],
            strokeColor: EXCALIDRAW_PALETTE.softSand,
            strokeWidth: 1.2,
            strokeStyle: "dashed",
            opacity: 65,
            customData: { ...customData, role: "sketch" },
          })
        );
      }

      // Crisp Y and X axes
      pushEl(
        makeArrow({
          id: `${bp}_yaxis`,
          x: graphPlotX,
          y: graphPlotBottom,
          points: [
            [0, 0],
            [0, -(graphPlotH + 14)],
          ],
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          strokeWidth: 2.4,
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeArrow({
          id: `${bp}_xaxis`,
          x: graphPlotX,
          y: graphPlotBottom,
          points: [
            [0, 0],
            [graphPlotW + 14, 0],
          ],
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          strokeWidth: 2.4,
          customData: { ...customData, role: "sketch" },
        })
      );

      // Axis labels
      pushEl(
        makeText({
          id: `${bp}_ylbl`,
          x: graphPlotX + 12,
          y: graphPlotTop - 10,
          width: 240,
          height: 20,
          text: sanitizeHandwrittenMath(draw.yLabel || "Output (y)"),
          fontSize: 13.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.mutedInk,
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_xlbl`,
          x: graphPlotX + graphPlotW - 240,
          y: graphPlotBottom + 12,
          width: 248,
          height: 20,
          text: sanitizeHandwrittenMath(draw.xLabel || "Input (x)"),
          fontSize: 13.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.mutedInk,
          textAlign: "right",
          customData: { ...customData, role: "sketch" },
        })
      );

      registerRef(draw.id || "graph", frameBounds);
    } else if (draw.kind === "graph_curve") {
      const curveKind = draw.curve ?? "u_curve";
      lastCurveKind = curveKind;
      const cIdx = graphCurveIndex++;
      const curveColor = resolvePencilColor(
        draw.color === "mint"
          ? "mint"
          : draw.color === "lavender"
            ? "lavender"
            : draw.color === "butter"
              ? "butter"
              : cIdx === 0
                ? "coral"
                : "lavender"
      );

      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 32; i++) {
        const t = i / 32;
        const yn = evaluateCurveYNorm(curveKind, t);
        pts.push([
          Math.round(graphPlotX + 14 + t * (graphPlotW - 28)),
          Math.round(graphPlotBottom - yn * (graphPlotH - 18)),
        ]);
      }

      if (draw.dashed) {
        pushEl(
          makeLine({
            id: `${bp}_curve`,
            x: pts[0][0],
            y: pts[0][1],
            points: pts.map(([px, py]) => [px - pts[0][0], py - pts[0][1]]),
            strokeColor: curveColor,
            strokeWidth: 3.2,
            strokeStyle: "dashed",
            customData: { ...customData, role: "sketch" },
          })
        );
      } else {
        pushEl(
          makeFreedraw({
            id: `${bp}_curve`,
            x: 0,
            y: 0,
            points: pts,
            strokeColor: curveColor,
            strokeWidth: 3.4,
            customData: { ...customData, role: "sketch" },
          })
        );
      }

      // Legend pill in the clean right rail
      const legendLbl = sanitizeHandwrittenMath(
        draw.label || draw.title || `Curve ${cIdx + 1}`
      );
      const legBounds: BoardBounds = {
        x: graphRailX,
        y: graphRailCursorY,
        width: graphRailW,
        height: 36,
      };
      pushEl(
        makeRect({
          id: `${bp}_leg`,
          x: legBounds.x,
          y: legBounds.y,
          width: legBounds.width,
          height: legBounds.height,
          strokeColor: curveColor,
          backgroundColor: EXCALIDRAW_PALETTE.cream,
          strokeWidth: 1.8,
          strokeStyle: draw.dashed ? "dashed" : "solid",
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_legt`,
          x: legBounds.x + 12,
          y: legBounds.y + 8,
          width: legBounds.width - 24,
          height: 20,
          text: `— ${legendLbl}`,
          fontSize: 13.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: curveColor,
          customData: { ...customData, role: "sketch" },
        })
      );
      graphRailCursorY += 46;
      registerRef(draw.id, {
        x: graphPlotX,
        y: graphPlotTop,
        width: graphPlotW,
        height: graphPlotH,
      });
    } else if (draw.kind === "graph_marker") {
      const curveKind = draw.curve ?? lastCurveKind;
      const pos = Math.max(0.08, Math.min(0.92, draw.pos ?? 0.5));
      const yn = evaluateCurveYNorm(curveKind, pos);
      const mx = Math.round(graphPlotX + 14 + pos * (graphPlotW - 28));
      const my = Math.round(graphPlotBottom - yn * (graphPlotH - 18));
      const color = resolvePencilColor(draw.markColor ?? "coral");

      // Crisp marker dot on curve
      pushEl(
        makeRect({
          id: `${bp}_mdot`,
          type: "ellipse",
          x: mx - 7,
          y: my - 7,
          width: 14,
          height: 14,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.butter,
          strokeWidth: 2,
          roundness: { type: 2 },
          customData: { ...customData, role: "sketch" },
        })
      );

      // Marker pill near dot (avoiding overlaps)
      const mLbl = sanitizeHandwrittenMath(draw.label || "Key Point");
      const mWrap = wrapText(mLbl, 20);
      const mM = measureTextBlock(mWrap, 12.5, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.18);
      const pillW = Math.min(180, Math.max(88, mM.width + 14));
      const pillH = Math.max(28, mM.height + 8);
      let pillX = Math.max(
        graphPlotX + 10,
        Math.min(graphPlotX + graphPlotW - pillW - 10, Math.round(mx - pillW / 2))
      );
      let pillY = yn < 0.55 ? my - pillH - 22 : my + 22;
      for (const dyOff of [0, -34, 34, -64, 64]) {
        const cand: BoardBounds = {
          x: pillX,
          y: Math.max(graphPlotTop + 8, Math.min(graphPlotBottom - pillH - 8, pillY + dyOff)),
          width: pillW,
          height: pillH,
        };
        if (!graphMarkerBoxes.some((b) => rectsOverlap(cand, b, 6))) {
          pillY = cand.y;
          break;
        }
      }
      const pBounds: BoardBounds = { x: pillX, y: pillY, width: pillW, height: pillH };
      graphMarkerBoxes.push(pBounds);

      const pillId = `${bp}_mpill`;
      const pillTxtId = `${bp}_mpillt`;
      pushEl(
        makeRect({
          id: pillId,
          x: pBounds.x,
          y: pBounds.y,
          width: pBounds.width,
          height: pBounds.height,
          strokeColor: color,
          backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
          strokeWidth: 1.6,
          boundElements: [{ id: pillTxtId, type: "text" }],
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: pillTxtId,
          x: pBounds.x + 6,
          y: pBounds.y + 4,
          width: pBounds.width - 12,
          height: pBounds.height - 8,
          text: mWrap,
          fontSize: 12.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: pillId,
          customData: { ...customData, role: "sketch" },
        })
      );

      // Detailed note in the right insight rail if provided
      if (draw.detail) {
        const detWrap = wrapText(
          `★ ${mLbl}: ${sanitizeHandwrittenMath(draw.detail)}`,
          Math.max(20, Math.floor((graphRailW - 20) / 7.8))
        );
        const dm = measureTextBlock(detWrap, 13, EXCALIDRAW_FONT_FAMILY.VIRGIL, 1.24);
        const cardH = Math.max(48, dm.height + 16);
        const railCard: BoardBounds = {
          x: graphRailX,
          y: graphRailCursorY,
          width: graphRailW,
          height: cardH,
        };
        pushEl(
          makeRect({
            id: `${bp}_gdet`,
            x: railCard.x,
            y: railCard.y,
            width: railCard.width,
            height: railCard.height,
            strokeColor: EXCALIDRAW_PALETTE.softSand,
            backgroundColor: EXCALIDRAW_PALETTE.cream,
            strokeWidth: 1.4,
            customData: { ...customData, role: "handwritten_note" },
          })
        );
        pushEl(
          makeText({
            id: `${bp}_gdett`,
            x: railCard.x + 10,
            y: railCard.y + 8,
            width: railCard.width - 20,
            height: dm.height,
            text: detWrap,
            fontSize: 13,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            customData: { ...customData, role: "handwritten_note" },
          })
        );
        graphRailCursorY += cardH + 10;
        sceneBottomY = Math.max(sceneBottomY, graphRailCursorY + 12);
      }

      registerRef(draw.id, pBounds);
    } else if (draw.kind === "memory_strip") {
      const cells =
        draw.memoryCells && draw.memoryCells.length > 0
          ? draw.memoryCells.slice(0, 6)
          : [
              { address: "0x100", value: "42", tag: "x", highlight: true },
              { address: "0x104", value: "0x100", tag: "p" },
            ];
      const topY = Math.max(contentStartY + 10, sceneBottomY);
      if (draw.title) {
        pushEl(
          makeText({
            id: `${bp}_mtitle`,
            x: stageLeft + 16,
            y: topY,
            width: stageW - 32,
            height: 24,
            text: `✎ ${sanitizeHandwrittenMath(draw.title)}`,
            fontSize: 15,
            fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
            strokeColor: EXCALIDRAW_PALETTE.coral,
            customData: { ...customData, role: "sketch" },
          })
        );
      }
      const addrY = topY + 34;
      const cellY = addrY + 24;
      const cellGap = 14;
      const maxStripW = Math.min(1080, stageW - 32);
      const cellW = Math.min(
        180,
        Math.floor((maxStripW - cellGap * (cells.length - 1)) / cells.length)
      );
      const cellH = 72;
      const usedW = cellW * cells.length + cellGap * (cells.length - 1);
      const startX = Math.round(stageLeft + (stageW - usedW) / 2);

      memCellCentersX = [];
      cells.forEach((cell, idx) => {
        const cx = startX + idx * (cellW + cellGap);
        memCellCentersX.push(Math.round(cx + cellW / 2));
        pushEl(
          makeText({
            id: `${bp}_maddr_${idx}`,
            x: cx,
            y: addrY,
            width: cellW,
            height: 18,
            text: sanitizeHandwrittenMath(cell.address),
            fontSize: 12.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
            strokeColor: cell.highlight
              ? EXCALIDRAW_PALETTE.coral
              : EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "center",
            customData: { ...customData, role: "sketch" },
          })
        );
        const boxId = `${bp}_mcell_${idx}`;
        const txtId = `${bp}_mval_${idx}`;
        pushEl(
          makeShadowRect(
            `${bp}_msh_${idx}`,
            { x: cx, y: cellY, width: cellW, height: cellH },
            customData,
            3
          )
        );
        pushEl(
          makeRect({
            id: boxId,
            x: cx,
            y: cellY,
            width: cellW,
            height: cellH,
            strokeColor: cell.highlight
              ? EXCALIDRAW_PALETTE.coral
              : EXCALIDRAW_PALETTE.charcoal,
            backgroundColor: cell.highlight
              ? EXCALIDRAW_PALETTE.butterSoft
              : EXCALIDRAW_PALETTE.cream,
            strokeWidth: cell.highlight ? 2.6 : 2,
            boundElements: [{ id: txtId, type: "text" }],
            customData: { ...customData, role: "sketch" },
          })
        );
        pushEl(
          makeText({
            id: txtId,
            x: cx + 6,
            y: cellY + 10,
            width: cellW - 12,
            height: cellH - 20,
            text: sanitizeHandwrittenMath(cell.value),
            fontSize: 16,
            fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: "center",
            verticalAlign: "middle",
            containerId: boxId,
            customData: { ...customData, role: "sketch" },
          })
        );
        if (cell.tag) {
          const tagId = `${bp}_mtag_${idx}`;
          const tagTxtId = `${bp}_mtagt_${idx}`;
          const tagW = Math.min(cellW - 12, Math.max(58, cell.tag.length * 9 + 18));
          const tagX = Math.round(cx + (cellW - tagW) / 2);
          const tagY = cellY + cellH + 8;
          pushEl(
            makeRect({
              id: tagId,
              x: tagX,
              y: tagY,
              width: tagW,
              height: 24,
              strokeColor: EXCALIDRAW_PALETTE.charcoal,
              backgroundColor: EXCALIDRAW_PALETTE.chalkboard,
              strokeWidth: 1.2,
              roughness: 0.4,
              boundElements: [{ id: tagTxtId, type: "text" }],
              customData: { ...customData, role: "chip" },
            })
          );
          pushEl(
            makeText({
              id: tagTxtId,
              x: tagX + 4,
              y: tagY + 3,
              width: tagW - 8,
              height: 18,
              text: sanitizeHandwrittenMath(cell.tag),
              fontSize: 12,
              fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
              strokeColor: EXCALIDRAW_PALETTE.chalkAccent,
              textAlign: "center",
              verticalAlign: "middle",
              containerId: tagId,
              customData: { ...customData, role: "chip" },
            })
          );
        }
      });

      memStripBottomY = cellY + cellH + 38;
      registerRef(draw.id || "memory", {
        x: startX,
        y: topY,
        width: usedW,
        height: memStripBottomY - topY,
      });
    } else if (draw.kind === "memory_pointer") {
      if (memCellCentersX.length >= 2) {
        const fromIdx = Math.max(
          0,
          Math.min(memCellCentersX.length - 1, draw.fromIndex ?? 1)
        );
        const toIdx = Math.max(
          0,
          Math.min(memCellCentersX.length - 1, draw.toIndex ?? 0)
        );
        const x1 = memCellCentersX[fromIdx];
        const x2 = memCellCentersX[toIdx];
        const y0 = memStripBottomY + 4;
        const arcY = y0 + 52;
        const midX = (x1 + x2) / 2;

        pushEl(
          makeArrow({
            id: `${bp}_mptr`,
            x: x1,
            y: y0,
            points: [
              [0, 0],
              [midX - x1, arcY - y0],
              [x2 - x1, 0],
            ],
            strokeColor: EXCALIDRAW_PALETTE.coral,
            strokeWidth: 2.8,
            customData: { ...customData, role: "sketch" },
          })
        );

        const pLbl = sanitizeHandwrittenMath(
          draw.label || draw.detail || "points to"
        );
        const pm = measureTextBlock(pLbl, 14, EXCALIDRAW_FONT_FAMILY.VIRGIL, 1.2);
        const pw = Math.min(stageW - 60, Math.max(140, pm.width + 20));
        pushEl(
          makeText({
            id: `${bp}_mptrt`,
            x: Math.round(midX - pw / 2),
            y: arcY + 8,
            width: pw,
            height: pm.height + 4,
            text: pLbl,
            fontSize: 14,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.coral,
            textAlign: "center",
            customData: { ...customData, role: "sketch" },
          })
        );
        registerRef(draw.id, {
          x: Math.min(x1, x2),
          y: y0,
          width: Math.max(pw, Math.abs(x2 - x1)),
          height: 88,
        });
      }
    } else if (draw.kind === "tree_root") {
      const rootW = 390;
      const titleStr = wrapText(
        sanitizeHandwrittenMath(draw.title || draw.label || "Core Concept"),
        34
      );
      const detStr = draw.detail
        ? wrapText(sanitizeHandwrittenMath(draw.detail), 42)
        : "";
      const tm = measureTextBlock(titleStr, 17, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.2);
      const dm = detStr
        ? measureTextBlock(detStr, 13.5, EXCALIDRAW_FONT_FAMILY.EXCALIFONT, 1.24)
        : { width: 0, height: 0, lineCount: 0 };
      const rootH = Math.max(66, 20 + tm.height + (dm.height > 0 ? dm.height + 6 : 0) + 12);
      const rx = Math.round(stageLeft + (stageW - rootW) / 2);
      const ry = Math.max(contentStartY + 10, sceneBottomY);
      const box: BoardBounds = { x: rx, y: ry, width: rootW, height: rootH };

      pushEl(makeShadowRect(`${bp}_trsh`, box, customData, 4));
      pushEl(
        makeRect({
          id: `${bp}_trbox`,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
          strokeWidth: 2.4,
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_trt`,
          x: box.x + 14,
          y: box.y + 12,
          width: box.width - 28,
          height: tm.height,
          text: titleStr,
          fontSize: 17,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          customData: { ...customData, role: "sketch" },
        })
      );
      if (detStr) {
        pushEl(
          makeText({
            id: `${bp}_trd`,
            x: box.x + 14,
            y: box.y + 16 + tm.height,
            width: box.width - 28,
            height: dm.height,
            text: detStr,
            fontSize: 13.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "center",
            customData: { ...customData, role: "sketch" },
          })
        );
      }

      treeRootBounds = box;
      treeBranchIdx = 0;
      registerRef(draw.id || "tree_root", box);
    } else if (draw.kind === "tree_branch") {
      const totalB = Math.max(1, treeBranchBeats.length);
      const idx = treeBranchIdx++;
      const cols = Math.min(4, totalB);
      const colIdx = idx % cols;
      const rowIdx = Math.floor(idx / cols);
      const gap = 22;
      const bW = Math.floor((stageW - gap * (cols - 1)) / cols);
      const bx = stageLeft + colIdx * (bW + gap);
      const by = treeRootBounds
        ? treeRootBounds.y + treeRootBounds.height + 58 + rowIdx * 210
        : sceneBottomY + 20;

      const cycleColors: ExcalidrawNodeColor[] = [
        "coral",
        "mint",
        "lavender",
        "ochre",
      ];
      const st = resolveColorStyle(
        draw.color ?? cycleColors[idx % cycleColors.length],
        false
      );
      const bLabel = wrapText(
        sanitizeHandwrittenMath(draw.label || draw.title || `Branch ${idx + 1}`),
        Math.max(14, Math.floor((bW - 24) / 8.8))
      );
      const leafStr = draw.leaf || draw.detail || "";
      const leafWrap = leafStr
        ? wrapText(
            sanitizeHandwrittenMath(leafStr),
            Math.max(16, Math.floor((bW - 24) / 7.8))
          )
        : "";
      const bm = measureTextBlock(bLabel, 15, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.2);
      const lm = leafWrap
        ? measureTextBlock(leafWrap, 13.5, EXCALIDRAW_FONT_FAMILY.EXCALIFONT, 1.24)
        : { width: 0, height: 0, lineCount: 0 };
      const subs = (draw.subItems ?? draw.chips ?? [])
        .map((s) => sanitizeHandwrittenMath(s))
        .filter(Boolean)
        .slice(0, 3);
      const subsH = subs.length > 0 ? subs.length * 26 + 8 : 0;
      const bH = Math.max(
        82,
        16 + bm.height + (lm.height > 0 ? lm.height + 6 : 0) + subsH + 14
      );
      const box: BoardBounds = { x: bx, y: by, width: bW, height: bH };

      if (treeRootBounds && rowIdx === 0) {
        const startX = Math.round(treeRootBounds.x + treeRootBounds.width / 2);
        const startY = treeRootBounds.y + treeRootBounds.height + 4;
        const endX = Math.round(bx + bW / 2);
        const endY = by - 6;
        pushEl(
          makeArrow({
            id: `${bp}_tbarr`,
            x: startX,
            y: startY,
            points: [
              [0, 0],
              [endX - startX, endY - startY],
            ],
            strokeColor: st.stroke,
            strokeWidth: 2.2,
            customData: { ...customData, role: "sketch" },
          })
        );
      }

      pushEl(makeShadowRect(`${bp}_tbsh`, box, customData, 3));
      pushEl(
        makeRect({
          id: `${bp}_tbbox`,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          strokeColor: st.stroke,
          backgroundColor: st.bg,
          strokeWidth: 2,
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_tbl`,
          x: box.x + 12,
          y: box.y + 12,
          width: box.width - 24,
          height: bm.height,
          text: bLabel,
          fontSize: 15,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          customData: { ...customData, role: "sketch" },
        })
      );
      let cy = box.y + 14 + bm.height;
      if (leafWrap) {
        pushEl(
          makeText({
            id: `${bp}_tbleaf`,
            x: box.x + 12,
            y: cy,
            width: box.width - 24,
            height: lm.height,
            text: leafWrap,
            fontSize: 13.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "center",
            customData: { ...customData, role: "sketch" },
          })
        );
        cy += lm.height + 8;
      }
      subs.forEach((s, sIdx) => {
        const sid = `${bp}_tbs_${sIdx}`;
        const stid = `${bp}_tbst_${sIdx}`;
        pushEl(
          makeRect({
            id: sid,
            x: box.x + 12,
            y: cy,
            width: box.width - 24,
            height: 22,
            strokeColor: st.stroke,
            backgroundColor: EXCALIDRAW_PALETTE.cream,
            strokeWidth: 1.1,
            roughness: 0.4,
            boundElements: [{ id: stid, type: "text" }],
            customData: { ...customData, role: "chip" },
          })
        );
        pushEl(
          makeText({
            id: stid,
            x: box.x + 16,
            y: cy + 3,
            width: box.width - 32,
            height: 16,
            text: `• ${s}`,
            fontSize: 11.5,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: "left",
            verticalAlign: "middle",
            containerId: sid,
            customData: { ...customData, role: "chip" },
          })
        );
        cy += 26;
      });

      registerRef(draw.id, box);
    } else if (draw.kind === "cycle_stage") {
      const totalN = Math.max(2, cycleStageBeats.length);
      const idx = cycleSeenIdx++;
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / totalN;
      const boxW = 248;
      const boxH = 88;
      const cx = cycleCenterX + cycleRx * Math.cos(angle);
      const cy = cycleCenterY + cycleRy * Math.sin(angle);
      const box: BoardBounds = {
        x: Math.round(cx - boxW / 2),
        y: Math.round(cy - boxH / 2),
        width: boxW,
        height: boxH,
      };
      cycleStageBounds.push(box);

      const cycleColors: ExcalidrawNodeColor[] = [
        "coral",
        "butter",
        "mint",
        "lavender",
        "ochre",
      ];
      const st = resolveColorStyle(
        draw.color ?? cycleColors[idx % cycleColors.length],
        false
      );
      const stageNum = draw.stageNumber ?? idx + 1;
      const lbl = `${stageNum}. ${sanitizeHandwrittenMath(draw.label || draw.title || `Stage ${stageNum}`)}`;
      const det = draw.detail ? sanitizeHandwrittenMath(draw.detail) : "";

      pushEl(makeShadowRect(`${bp}_cysh`, box, customData, 3));
      pushEl(
        makeRect({
          id: `${bp}_cybox`,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          strokeColor: st.stroke,
          backgroundColor: st.bg,
          strokeWidth: 2,
          customData: { ...customData, role: "sketch" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_cyl`,
          x: box.x + 12,
          y: box.y + 10,
          width: box.width - 24,
          height: 22,
          text: wrapText(lbl, 24),
          fontSize: 14.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          customData: { ...customData, role: "sketch" },
        })
      );
      if (det) {
        pushEl(
          makeText({
            id: `${bp}_cyd`,
            x: box.x + 12,
            y: box.y + 38,
            width: box.width - 24,
            height: 40,
            text: wrapText(det, 28),
            fontSize: 13,
            fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "center",
            customData: { ...customData, role: "sketch" },
          })
        );
      }

      const emitCycleArc = (fromB: BoardBounds, toB: BoardBounds, suffix: string, aLbl?: string) => {
        const dx = toB.x + toB.width / 2 - (fromB.x + fromB.width / 2);
        const dy = toB.y + toB.height / 2 - (fromB.y + fromB.height / 2);
        const p0 = perimeterPoint(fromB, dx, dy, 6);
        const p2 = perimeterPoint(toB, -dx, -dy, 6);
        const midX = (p0.x + p2.x) / 2;
        const midY = (p0.y + p2.y) / 2;
        const outDx = midX - cycleCenterX;
        const outDy = midY - cycleCenterY;
        const outLen = Math.max(1, Math.hypot(outDx, outDy));
        const ctrlX = midX + (outDx / outLen) * 24;
        const ctrlY = midY + (outDy / outLen) * 24;
        pushEl(
          makeArrow({
            id: `${bp}_cyarr_${suffix}`,
            x: p0.x,
            y: p0.y,
            points: [
              [0, 0],
              [ctrlX - p0.x, ctrlY - p0.y],
              [p2.x - p0.x, p2.y - p0.y],
            ],
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            strokeWidth: 2.2,
            customData: { ...customData, role: "sketch" },
          })
        );
        if (aLbl) {
          pushEl(
            makeText({
              id: `${bp}_cyal_${suffix}`,
              x: Math.round(ctrlX - 56),
              y: Math.round(ctrlY - 12),
              width: 112,
              height: 20,
              text: sanitizeHandwrittenMath(aLbl),
              fontSize: 12,
              fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
              strokeColor: EXCALIDRAW_PALETTE.coral,
              textAlign: "center",
              customData: { ...customData, role: "edge_label" },
            })
          );
        }
      };

      if (idx > 0) {
        const prevB = cycleStageBounds[idx - 1];
        const prevArrowLbl = cycleStageBeats[idx - 1]?.b.draw.arrowLabel;
        if (prevB) emitCycleArc(prevB, box, `in`, prevArrowLbl);
      }
      if (idx === totalN - 1 && cycleStageBounds[0]) {
        emitCycleArc(box, cycleStageBounds[0], `close`, draw.arrowLabel);
      }

      registerRef(draw.id, box);
    } else if (draw.kind === "worked_given") {
      workedCursorY = Math.max(contentStartY + 8, sceneBottomY);
      const topY = workedCursorY;
      const badgeW = 166;
      const badgeH = 28;
      const badgeId = `${bp}_wbadge`;
      const badgeTxtId = `${bp}_wbadget`;
      const probTitle = sanitizeHandwrittenMath(
        draw.title || draw.label || "Worked Example"
      );

      pushEl(
        makeRect({
          id: badgeId,
          x: workedLeft,
          y: workedCursorY,
          width: badgeW,
          height: badgeH,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 1.6,
          boundElements: [{ id: badgeTxtId, type: "text" }],
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: badgeTxtId,
          x: workedLeft + 6,
          y: workedCursorY + 4,
          width: badgeW - 12,
          height: 20,
          text: "✎ WORKED EXAMPLE",
          fontSize: 12,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.cream,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: badgeId,
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_wtitle`,
          x: workedLeft + badgeW + 14,
          y: workedCursorY + 2,
          width: workedW - badgeW - 14,
          height: 26,
          text: probTitle,
          fontSize: 17,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          customData: { ...customData, role: "worked_example" },
        })
      );
      workedCursorY += 38;

      const givenStr = wrapText(
        `Given: ${sanitizeHandwrittenMath(draw.given || draw.detail || draw.text || "")}`,
        94
      );
      const gm = measureTextBlock(givenStr, 15, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.28);
      const givenH = Math.max(46, gm.height + 18);
      const givenId = `${bp}_wgiven`;
      const givenTxtId = `${bp}_wgiven_t`;
      pushEl(
        makeShadowRect(
          `${bp}_wgsh`,
          { x: workedLeft, y: workedCursorY, width: workedW, height: givenH },
          customData,
          3
        )
      );
      pushEl(
        makeRect({
          id: givenId,
          x: workedLeft,
          y: workedCursorY,
          width: workedW,
          height: givenH,
          strokeColor: "#C08B1F",
          backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
          strokeWidth: 1.8,
          boundElements: [{ id: givenTxtId, type: "text" }],
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: givenTxtId,
          x: workedLeft + 16,
          y: workedCursorY + Math.max(6, (givenH - gm.height) / 2),
          width: workedW - 32,
          height: gm.height,
          text: givenStr,
          fontSize: 15,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          verticalAlign: "middle",
          containerId: givenId,
          lineHeight: 1.28,
          customData: { ...customData, role: "worked_example" },
        })
      );
      workedCursorY += givenH + 18;

      // Column headers
      const leftColW = Math.round(workedW * 0.52);
      const rightColX = workedLeft + leftColW + 46;
      pushEl(
        makeText({
          id: `${bp}_wcol1`,
          x: workedLeft + 40,
          y: workedCursorY,
          width: leftColW - 40,
          height: 18,
          text: "STEP-BY-STEP CALCULATION / TRACE",
          fontSize: 11,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.mutedInk,
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_wcol2`,
          x: rightColX,
          y: workedCursorY,
          width: workedW - leftColW - 46,
          height: 18,
          text: "WHY WE DO THIS (PLAIN ENGLISH)",
          fontSize: 11,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.coral,
          customData: { ...customData, role: "worked_example" },
        })
      );
      workedCursorY += 24;

      registerRef(draw.id || "worked_given", {
        x: workedLeft,
        y: topY,
        width: workedW,
        height: workedCursorY - topY,
      });
    } else if (draw.kind === "worked_step") {
      if (workedCursorY < sceneBottomY - 12 && workedCursorY === contentStartY + 8) {
        workedCursorY = sceneBottomY;
      }
      const rowTopY = workedCursorY;
      const stepNum = draw.stepNumber ?? bIdx + 1;
      const leftColW = Math.round(workedW * 0.52);
      const rightColX = workedLeft + leftColW + 46;
      const rightColW = workedW - leftColW - 46;

      const lblStr = sanitizeHandwrittenMath(
        draw.stepLabel || draw.title || `Step ${stepNum}`
      );
      const workStr = wrapText(
        sanitizeHandwrittenMath(draw.work || draw.detail || ""),
        48
      );
      const whyStr = wrapText(
        sanitizeHandwrittenMath(draw.why || draw.text || ""),
        46
      );
      const wm = measureTextBlock(workStr || " ", 14.5, EXCALIDRAW_FONT_FAMILY.CASCADIA, 1.3);
      const ym = measureTextBlock(whyStr || " ", 14.5, EXCALIDRAW_FONT_FAMILY.VIRGIL, 1.3);
      const workH = Math.max(46, wm.height + 18);

      // Step badge circle + label
      const chipId = `${bp}_wchip`;
      const chipTxtId = `${bp}_wchipt`;
      pushEl(
        makeRect({
          id: chipId,
          type: "ellipse",
          x: workedLeft,
          y: rowTopY,
          width: 28,
          height: 28,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.coralSoft,
          strokeWidth: 1.8,
          roundness: { type: 2 },
          boundElements: [{ id: chipTxtId, type: "text" }],
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: chipTxtId,
          x: workedLeft + 4,
          y: rowTopY + 4,
          width: 20,
          height: 20,
          text: String(stepNum),
          fontSize: 13,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.coral,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: chipId,
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: `${bp}_wlbl`,
          x: workedLeft + 38,
          y: rowTopY + 3,
          width: leftColW - 38,
          height: 22,
          text: lblStr,
          fontSize: 14.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          customData: { ...customData, role: "worked_example" },
        })
      );

      const boxY = rowTopY + 32;
      const workBoxId = `${bp}_wwork`;
      const workTxtId = `${bp}_wworkt`;
      pushEl(
        makeRect({
          id: workBoxId,
          x: workedLeft + 38,
          y: boxY,
          width: leftColW - 38,
          height: workH,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.chalkboard,
          strokeWidth: 1.6,
          roughness: 0.7,
          boundElements: [{ id: workTxtId, type: "text" }],
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: workTxtId,
          x: workedLeft + 52,
          y: boxY + Math.max(6, (workH - wm.height) / 2),
          width: leftColW - 66,
          height: wm.height,
          text: workStr,
          fontSize: 14.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
          strokeColor: EXCALIDRAW_PALETTE.chalkText,
          verticalAlign: "middle",
          containerId: workBoxId,
          lineHeight: 1.3,
          customData: { ...customData, role: "worked_example" },
        })
      );

      // Coral bridge arrow from calculation box to plain-English Why
      pushEl(
        makeArrow({
          id: `${bp}_warr`,
          x: workedLeft + leftColW + 6,
          y: boxY + Math.round(workH / 2),
          points: [
            [0, 0],
            [32, 0],
          ],
          strokeColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 2,
          customData: { ...customData, role: "worked_example" },
        })
      );

      pushEl(
        makeText({
          id: `${bp}_wwhy`,
          x: rightColX,
          y: boxY + 4,
          width: rightColW,
          height: ym.height + 4,
          text: whyStr,
          fontSize: 14.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          lineHeight: 1.3,
          customData: { ...customData, role: "worked_example" },
        })
      );

      const rowBottom = Math.max(boxY + workH, boxY + 4 + ym.height) + 16;
      workedCursorY = rowBottom;
      registerRef(draw.id, {
        x: workedLeft,
        y: rowTopY,
        width: workedW,
        height: rowBottom - rowTopY,
      });
    } else if (draw.kind === "worked_answer") {
      const ansTopY = Math.max(workedCursorY + 4, sceneBottomY);
      const ansText = wrapText(
        `✓ Final Answer: ${sanitizeHandwrittenMath(draw.finalAnswer || draw.text || draw.detail || "")}`,
        88
      );
      const am = measureTextBlock(ansText, 16, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.28);
      const ansH = Math.max(50, am.height + 20);
      const ansBoxId = `${bp}_wans`;
      const ansTxtId = `${bp}_wanst`;

      pushEl(
        makeShadowRect(
          `${bp}_wash`,
          { x: workedLeft, y: ansTopY, width: workedW, height: ansH },
          customData,
          4
        )
      );
      pushEl(
        makeRect({
          id: ansBoxId,
          x: workedLeft,
          y: ansTopY,
          width: workedW,
          height: ansH,
          strokeColor: "#3E7B32",
          backgroundColor: EXCALIDRAW_PALETTE.mintSoft,
          strokeWidth: 2.2,
          boundElements: [{ id: ansTxtId, type: "text" }],
          customData: { ...customData, role: "worked_example" },
        })
      );
      pushEl(
        makeText({
          id: ansTxtId,
          x: workedLeft + 18,
          y: ansTopY + Math.max(6, (ansH - am.height) / 2),
          width: workedW - 36,
          height: am.height,
          text: ansText,
          fontSize: 16,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          verticalAlign: "middle",
          containerId: ansBoxId,
          lineHeight: 1.28,
          customData: { ...customData, role: "worked_example" },
        })
      );

      // Expressive hand-drawn coral underline flourish beneath final answer
      const span = Math.min(workedW - 60, Math.max(180, am.width + 24));
      pushEl(
        makeFreedraw({
          id: `${bp}_wpen`,
          x: workedLeft + 18,
          y: ansTopY + ansH + 6,
          points: [
            [0, 1.5],
            [span * 0.25, -2],
            [span * 0.5, 2],
            [span * 0.75, -1.5],
            [span, 1],
          ],
          strokeColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 2.8,
          opacity: 90,
          customData: { ...customData, role: "worked_example" },
        })
      );
      workedCursorY = ansTopY + ansH + 22;
      registerRef(draw.id || "worked_answer", {
        x: workedLeft,
        y: ansTopY,
        width: workedW,
        height: ansH + 18,
      });
    } else if (draw.kind === "mentor_callout") {
      const badge: ExcalidrawMentorCalloutBadge = draw.badge ?? "KEY RULE";
      const badgeColor: ExcalidrawNodeColor =
        draw.color ??
        (badge === "EXAM TRAP"
          ? "rose"
          : badge === "EXAMPLE"
            ? "mint"
            : badge === "VERDICT"
              ? "butter"
              : badge === "WHY"
                ? "lavender"
                : "butter");
      const st = resolveColorStyle(badgeColor, false);
      const calloutText = wrapText(
        sanitizeHandwrittenMath(draw.text || draw.detail || draw.label || ""),
        82
      );
      const cm = measureTextBlock(calloutText, 14.5, EXCALIDRAW_FONT_FAMILY.VIRGIL, 1.28);
      const badgeW = Math.max(96, badge.length * 8.6 + 22);
      const cardW = stageW - 16;
      const cardH = Math.max(48, cm.height + 20);
      const cardX = stageLeft + 8;
      const cardY = Math.max(contentStartY + 10, sceneBottomY + 6);
      const cardBounds: BoardBounds = { x: cardX, y: cardY, width: cardW, height: cardH };

      pushEl(
        makeRect({
          id: `${bp}_mcbox`,
          x: cardBounds.x,
          y: cardBounds.y,
          width: cardBounds.width,
          height: cardBounds.height,
          strokeColor: st.stroke,
          backgroundColor: st.bg,
          strokeWidth: 1.8,
          strokeStyle: badge === "EXAM TRAP" ? "solid" : "dashed",
          customData: { ...customData, role: "handwritten_note" },
        })
      );

      const mbId = `${bp}_mcb`;
      const mbtId = `${bp}_mcbt`;
      pushEl(
        makeRect({
          id: mbId,
          x: cardBounds.x + 14,
          y: cardBounds.y + Math.round((cardH - 26) / 2),
          width: badgeW,
          height: 26,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor:
            badge === "EXAM TRAP"
              ? EXCALIDRAW_PALETTE.coral
              : EXCALIDRAW_PALETTE.chalkboard,
          strokeWidth: 1.4,
          roughness: 0.4,
          boundElements: [{ id: mbtId, type: "text" }],
          customData: { ...customData, role: "handwritten_note" },
        })
      );
      pushEl(
        makeText({
          id: mbtId,
          x: cardBounds.x + 18,
          y: cardBounds.y + Math.round((cardH - 18) / 2),
          width: badgeW - 8,
          height: 18,
          text: badge,
          fontSize: 11,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor:
            badge === "EXAM TRAP"
              ? EXCALIDRAW_PALETTE.cream
              : EXCALIDRAW_PALETTE.chalkAccent,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: mbId,
          customData: { ...customData, role: "handwritten_note" },
        })
      );

      pushEl(
        makeText({
          id: `${bp}_mctxt`,
          x: cardBounds.x + badgeW + 26,
          y: cardBounds.y + Math.max(6, (cardH - cm.height) / 2),
          width: cardW - badgeW - 42,
          height: cm.height,
          text: calloutText,
          fontSize: 14.5,
          fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          lineHeight: 1.28,
          customData: { ...customData, role: "handwritten_note" },
        })
      );

      // Optional target pointer dot for laser emphasis
      if (draw.targetId && refBounds.has(draw.targetId)) {
        pointTargetBounds = refBounds.get(draw.targetId);
      }

      registerRef(draw.id, cardBounds);
    } else if (draw.kind === "emphasis_mark") {
      const target =
        (draw.targetId ? refBounds.get(draw.targetId) : undefined) ??
        lastDrawnBounds;
      if (target) {
        const marks = emitEmphasisMarkOnBounds({
          idPrefix: `${bp}_em`,
          kind: draw.markKind ?? "circle",
          color: draw.markColor ?? "coral",
          target,
          customData,
        });
        for (const m of marks) pushEl(m);
        pointTargetBounds = target;
      }
    } else if (draw.kind === "point_at") {
      const target =
        (draw.targetId ? refBounds.get(draw.targetId) : undefined) ??
        lastDrawnBounds;
      if (target) {
        pointTargetBounds = target;
      }
    }

    // Optional inline simultaneous pencil mark (`beat.alsoMark`)
    if (beat.alsoMark) {
      const target =
        refBounds.get(beat.alsoMark.targetId) ?? lastDrawnBounds;
      if (target) {
        const marks = emitEmphasisMarkOnBounds({
          idPrefix: `${bp}_am`,
          kind: beat.alsoMark.markKind,
          color: beat.alsoMark.color ?? "coral",
          target,
          customData,
        });
        for (const m of marks) pushEl(m);
      }
    }

    const beatElementIds = [
      ...inheritedHeadingIds,
      ...beatEls.map((el) => el.id),
    ];
    const focusBounds =
      computeUnionBounds(beatEls, 36) ??
      pointTargetBounds ??
      lastDrawnBounds ?? {
        x: stageLeft,
        y: contentStartY,
        width: stageW,
        height: 220,
      };

    compiledBeats.push({
      beatId: beat.beatId || `${step.stepId}_b${bIdx + 1}`,
      beatIndex: bIdx,
      say: beat.say,
      caption:
        beat.caption?.trim() ||
        deriveShortBeatCaption(beat.say, beat.draw.title || beat.draw.label),
      mood: mapPlanStepMoodToStageMood(beat.mood ?? step.almyMood),
      elementIds: beatElementIds,
      focusBounds,
      ...(pointTargetBounds ? { pointTargetBounds } : {}),
      penPhaseLabel: phaseLabelForDrawKind(draw.kind),
    });
  }

  return {
    elements: allElements,
    compiledBeats,
    bandBottomY: Math.max(contentStartY + 120, sceneBottomY + 12),
  };
}
