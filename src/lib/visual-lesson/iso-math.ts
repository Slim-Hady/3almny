import type {
  VisualArrowStyle,
  VisualNode,
  VisualNodeStyle,
  VisualPacketColor,
} from "@/lib/visual-lesson/types";

export const ISO_VIEWBOX_WIDTH = 960;
export const ISO_VIEWBOX_HEIGHT = 600;
export const DEFAULT_TILE_W = 216;
export const DEFAULT_TILE_H = 108;
export const DEFAULT_Z_STEP = 48;

export interface IsoPoint {
  sx: number;
  sy: number;
}

export interface IsoViewportConfig {
  originX: number;
  originY: number;
  tileW: number;
  tileH: number;
  zStep: number;
  scale: number;
}

export interface IsoStylePalette {
  top: string;
  left: string;
  right: string;
  text: string;
  sublabel: string;
  pillBg: string;
  pillText: string;
  stroke: string;
  useHatch: boolean;
}

export const ISO_NODE_PALETTE: Record<VisualNodeStyle, IsoStylePalette> = {
  coral_hatch: {
    top: "#F7A691",
    left: "#E86F51",
    right: "#C85538",
    text: "#18181B",
    sublabel: "#18181B",
    pillBg: "#232326",
    pillText: "#FAF6EE",
    stroke: "#18181B",
    useHatch: true,
  },
  cream: {
    top: "#FFFDF8",
    left: "#F3EBDC",
    right: "#E2D6C1",
    text: "#18181B",
    sublabel: "#57534E",
    pillBg: "#232326",
    pillText: "#FAF6EE",
    stroke: "#18181B",
    useHatch: false,
  },
  mint: {
    top: "#D4F0C9",
    left: "#B8E0A8",
    right: "#91C37D",
    text: "#18181B",
    sublabel: "#27431D",
    pillBg: "#18181B",
    pillText: "#FAF6EE",
    stroke: "#18181B",
    useHatch: false,
  },
  butter: {
    top: "#FCE5A6",
    left: "#F4D37B",
    right: "#D7B454",
    text: "#18181B",
    sublabel: "#4D3D12",
    pillBg: "#18181B",
    pillText: "#FAF6EE",
    stroke: "#18181B",
    useHatch: false,
  },
  lavender: {
    top: "#ECE7FF",
    left: "#DDD6FE",
    right: "#BDB2EB",
    text: "#18181B",
    sublabel: "#3D3170",
    pillBg: "#18181B",
    pillText: "#FAF6EE",
    stroke: "#18181B",
    useHatch: false,
  },
  ochre: {
    top: "#F1BC82",
    left: "#E09A52",
    right: "#BE7933",
    text: "#18181B",
    sublabel: "#4B2D0B",
    pillBg: "#18181B",
    pillText: "#FAF6EE",
    stroke: "#18181B",
    useHatch: false,
  },
  rose: {
    top: "#F9BDC1",
    left: "#F09AA0",
    right: "#D37980",
    text: "#18181B",
    sublabel: "#5B1F24",
    pillBg: "#18181B",
    pillText: "#FAF6EE",
    stroke: "#18181B",
    useHatch: false,
  },
  dark: {
    top: "#3B3B42",
    left: "#26262B",
    right: "#18181B",
    text: "#FAF6EE",
    sublabel: "#D8CFC0",
    pillBg: "#F4D37B",
    pillText: "#18181B",
    stroke: "#18181B",
    useHatch: false,
  },
};

export const ISO_ARROW_COLORS: Record<VisualArrowStyle, string> = {
  coral: "#E86F51",
  ink: "#18181B",
  mint: "#3B873A",
  lavender: "#7C3AED",
};

export const ISO_PACKET_COLORS: Record<
  VisualPacketColor,
  { fill: string; text: string; ring: string }
> = {
  coral: { fill: "#E86F51", text: "#FFFDF8", ring: "#F7A691" },
  butter: { fill: "#F4D37B", text: "#18181B", ring: "#FCE5A6" },
  mint: { fill: "#B8E0A8", text: "#18181B", ring: "#D4F0C9" },
  lavender: { fill: "#DDD6FE", text: "#18181B", ring: "#ECE7FF" },
};

/**
 * Crisp 2:1 isometric projection from logical grid coordinates (x, y, z)
 * into 2D SVG stage coordinates.
 */
export function projectIso(
  x: number,
  y: number,
  z = 0,
  originX = 380,
  originY = 140,
  tileW = DEFAULT_TILE_W,
  tileH = DEFAULT_TILE_H,
  zStep = DEFAULT_Z_STEP
): IsoPoint {
  return {
    sx: originX + (x - y) * (tileW / 2),
    sy: originY + (x + y) * (tileH / 2) - z * zStep,
  };
}

/**
 * Painter's Algorithm depth key so nearer and higher 3D blocks always occlude
 * back blocks cleanly without Z-fighting.
 */
export function getNodeDepthKey(
  node: Pick<VisualNode, "gridX" | "gridY" | "gridZ">
): number {
  return (node.gridX + node.gridY) * 10 + (node.gridZ ?? 0);
}

/**
 * Sorts visual nodes back-to-front using Painter's Algorithm.
 */
export function sortNodesBackToFront<
  T extends Pick<VisualNode, "gridX" | "gridY" | "gridZ">,
>(nodes: readonly T[]): T[] {
  return [...nodes].sort((a, b) => {
    const diff = getNodeDepthKey(a) - getNodeDepthKey(b);
    if (diff !== 0) return diff;
    const zDiff = (a.gridZ ?? 0) - (b.gridZ ?? 0);
    if (zDiff !== 0) return zDiff;
    if (a.gridX !== b.gridX) return a.gridX - b.gridX;
    return a.gridY - b.gridY;
  });
}

/**
 * Computes a stable, auto-centered isometric origin and tile sizing for a
 * collection of nodes (typically all nodes across an entire module's steps)
 * inside the responsive 760x440 SVG viewBox so nothing ever clips.
 */
export function computeIsoOrigin(
  nodes: readonly Pick<VisualNode, "gridX" | "gridY" | "gridZ">[],
  options?: {
    viewWidth?: number;
    viewHeight?: number;
    baseTileW?: number;
    baseTileH?: number;
    baseZStep?: number;
    padX?: number;
    padTop?: number;
    padBottom?: number;
    maxScale?: number;
  }
): IsoViewportConfig {
  const viewWidth = options?.viewWidth ?? ISO_VIEWBOX_WIDTH;
  const viewHeight = options?.viewHeight ?? ISO_VIEWBOX_HEIGHT;
  const baseTileW = options?.baseTileW ?? DEFAULT_TILE_W;
  const baseTileH = options?.baseTileH ?? DEFAULT_TILE_H;
  const baseZStep = options?.baseZStep ?? DEFAULT_Z_STEP;
  const padX = options?.padX ?? 96;
  const padTop = options?.padTop ?? 92;
  const padBottom = options?.padBottom ?? 92;
  const maxScale = options?.maxScale ?? 1;

  if (nodes.length === 0) {
    return {
      originX: viewWidth / 2,
      originY: viewHeight * 0.44,
      tileW: baseTileW,
      tileH: baseTileH,
      zStep: baseZStep,
      scale: 1,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const node of nodes) {
    const pt = projectIso(
      node.gridX,
      node.gridY,
      node.gridZ ?? 0,
      0,
      0,
      baseTileW,
      baseTileH,
      baseZStep
    );
    if (pt.sx < minX) minX = pt.sx;
    if (pt.sx > maxX) maxX = pt.sx;
    if (pt.sy < minY) minY = pt.sy;
    if (pt.sy > maxY) maxY = pt.sy;
  }

  const rawW = Math.max(1, maxX - minX);
  const rawH = Math.max(1, maxY - minY);
  const availW = Math.max(200, viewWidth - padX * 2);
  const availH = Math.max(150, viewHeight - padTop - padBottom);

  const scale = Math.min(maxScale, availW / rawW, availH / rawH);
  const tileW = baseTileW * scale;
  const tileH = baseTileH * scale;
  const zStep = baseZStep * scale;

  const scaledMinX = minX * scale;
  const scaledMaxX = maxX * scale;
  const scaledMinY = minY * scale;
  const scaledMaxY = maxY * scale;

  const centerX = (scaledMinX + scaledMaxX) / 2;
  const centerY = (scaledMinY + scaledMaxY) / 2;

  const usableCenterY = padTop + (viewHeight - padTop - padBottom) / 2;

  return {
    originX: viewWidth / 2 - centerX,
    originY: usableCenterY - centerY,
    tileW,
    tileH,
    zStep,
    scale,
  };
}

export interface CubeFacePolygons {
  top: string;
  left: string;
  right: string;
  shadow: string;
  topRing: string;
}

/**
 * Generates exact SVG polygon strings for a 2.5D isometric prism centered at
 * `(cx, cy)` (where `(cx, cy)` is the center of the top diamond face).
 */
export function getCubeFacePolygons(
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  depth: number
): CubeFacePolygons {
  const n = `${cx},${cy - halfH}`;
  const e = `${cx + halfW},${cy}`;
  const s = `${cx},${cy + halfH}`;
  const w = `${cx - halfW},${cy}`;

  const sb = `${cx},${cy + halfH + depth}`;
  const eb = `${cx + halfW},${cy + depth}`;
  const wb = `${cx - halfW},${cy + depth}`;

  const sxOff = 4;
  const syOff = 5;
  const shN = `${cx + sxOff},${cy - halfH + depth + syOff}`;
  const shE = `${cx + halfW + sxOff},${cy + depth + syOff}`;
  const shS = `${cx + sxOff},${cy + halfH + depth + syOff}`;
  const shW = `${cx - halfW + sxOff},${cy + depth + syOff}`;

  const pad = 5;
  const rN = `${cx},${cy - halfH - pad * 0.65}`;
  const rE = `${cx + halfW + pad},${cy}`;
  const rS = `${cx},${cy + halfH + pad * 0.65}`;
  const rW = `${cx - halfW - pad},${cy}`;

  return {
    top: `${n} ${e} ${s} ${w}`,
    left: `${w} ${s} ${sb} ${wb}`,
    right: `${e} ${s} ${sb} ${eb}`,
    shadow: `${shN} ${shE} ${shS} ${shW}`,
    topRing: `${rN} ${rE} ${rS} ${rW}`,
  };
}

export interface IsoArrowGeometry {
  d: string;
  labelPoint: { x: number; y: number };
}

export interface IsoDiamondBounds {
  halfW: number;
  halfH: number;
}

/**
 * Exact distance from an isometric diamond center `(0, 0)` to its outer edge
 * along unit direction `(ux, uy)`, padded by `margin` px so arrows never stab
 * into top-face labels like "Sample" or "R, S'".
 */
function getDiamondEdgeDistance(
  ux: number,
  uy: number,
  diamond: IsoDiamondBounds,
  margin = 10
): number {
  const rx = diamond.halfW + margin;
  const ry = diamond.halfH + margin * 0.7;
  const denom = Math.abs(ux) / Math.max(1, rx) + Math.abs(uy) / Math.max(1, ry);
  if (denom <= 1e-6) return rx;
  return 1 / denom;
}

/**
 * Computes an elevated isometric SVG path connecting `from` to `to`.
 * Supports diamond-perimeter trimming, curved pointer/feedback arcs with
 * bidirectional separation (`curveDirection`), and clean self-loops.
 */
export function buildIsoArrowPath(
  from: IsoPoint,
  to: IsoPoint,
  options?: {
    curved?: boolean;
    lift?: number;
    curveDirection?: 1 | -1;
    trimStart?: number;
    trimEnd?: number;
    fromDiamond?: IsoDiamondBounds;
    toDiamond?: IsoDiamondBounds;
    isSelfLoop?: boolean;
  }
): IsoArrowGeometry {
  const isSelfLoop =
    options?.isSelfLoop ||
    Math.hypot(to.sx - from.sx, to.sy - from.sy) < 8;

  if (isSelfLoop) {
    const startX = from.sx - 20;
    const startY = from.sy - 14;
    const endX = from.sx + 22;
    const endY = from.sy - 12;
    const cp1X = from.sx - 64;
    const cp1Y = from.sy - 80;
    const cp2X = from.sx + 64;
    const cp2Y = from.sy - 80;
    return {
      d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${cp1X.toFixed(1)} ${cp1Y.toFixed(1)}, ${cp2X.toFixed(1)} ${cp2Y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      labelPoint: { x: from.sx, y: from.sy - 72 },
    };
  }

  const dx = to.sx - from.sx;
  const dy = to.sy - from.sy;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / dist;
  const uy = dy / dist;

  const autoStart = options?.fromDiamond
    ? getDiamondEdgeDistance(ux, uy, options.fromDiamond, 10)
    : 24;
  const autoEnd = options?.toDiamond
    ? getDiamondEdgeDistance(ux, uy, options.toDiamond, 13)
    : 28;

  const trimStart = Math.min(options?.trimStart ?? autoStart, dist * 0.34);
  const trimEnd = Math.min(options?.trimEnd ?? autoEnd, dist * 0.36);

  const startX = from.sx + ux * trimStart;
  const startY = from.sy + uy * trimStart;
  const endX = to.sx - ux * trimEnd;
  const endY = to.sy - uy * trimEnd;

  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;
  const dir: 1 | -1 = options?.curveDirection ?? 1;

  const curved = options?.curved ?? false;
  if (curved) {
    const lift = options?.lift ?? Math.min(82, Math.max(44, dist * 0.3));
    // Perpendicular normal (rotated 90° from direction) so nearly-vertical and
    // diagonal curved arcs stay crisp and bidirectional pairs separate cleanly.
    const horizontalBias = Math.abs(dx) < 36 ? 40 * dir : 0;
    const ctrlX = midX + horizontalBias;
    const ctrlY = midY - lift * dir;

    // Quadratic Bezier point at t = 0.5
    const labelX = 0.25 * startX + 0.5 * ctrlX + 0.25 * endX;
    const labelY = 0.25 * startY + 0.5 * ctrlY + 0.25 * endY;

    return {
      d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      labelPoint: {
        x: labelX,
        y: labelY + (dir > 0 ? -12 : 14),
      },
    };
  }

  // Gentle slight lift even on straight connectors so they float cleanly above top faces
  const gentleLift = Math.min(14, dist * 0.05) * dir;
  const ctrlX = midX;
  const ctrlY = midY - gentleLift;
  const labelX = 0.25 * startX + 0.5 * ctrlX + 0.25 * endX;
  const labelY = 0.25 * startY + 0.5 * ctrlY + 0.25 * endY;

  return {
    d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
    labelPoint: { x: labelX, y: labelY - 12 },
  };
}

/**
 * Detects reciprocal arrow pairs (`A -> B` and `B -> A`) and assigns opposing
 * curve directions (`+1` arching up, `-1` arching down) so bidirectional
 * feedback loops never overlap each other or their label pills.
 */
export function getBidirectionalArrowCurveMap(
  arrows: ReadonlyArray<{ id: string; from: string; to: string; curved?: boolean }>
): Map<string, { curved: boolean; curveDirection: 1 | -1 }> {
  const result = new Map<string, { curved: boolean; curveDirection: 1 | -1 }>();
  const pairIndex = new Map<string, string[]>();

  for (const arrow of arrows) {
    if (arrow.from === arrow.to) {
      result.set(arrow.id, { curved: true, curveDirection: 1 });
      continue;
    }
    const key =
      arrow.from < arrow.to
        ? `${arrow.from}::${arrow.to}`
        : `${arrow.to}::${arrow.from}`;
    const bucket = pairIndex.get(key) ?? [];
    bucket.push(arrow.id);
    pairIndex.set(key, bucket);
  }

  for (const arrow of arrows) {
    if (result.has(arrow.id)) continue;
    const key =
      arrow.from < arrow.to
        ? `${arrow.from}::${arrow.to}`
        : `${arrow.to}::${arrow.from}`;
    const siblings = pairIndex.get(key) ?? [];
    if (siblings.length >= 2) {
      const idx = siblings.indexOf(arrow.id);
      result.set(arrow.id, {
        curved: true,
        curveDirection: idx % 2 === 0 ? 1 : -1,
      });
    } else {
      result.set(arrow.id, {
        curved: Boolean(arrow.curved),
        curveDirection: 1,
      });
    }
  }

  return result;
}

const SUBSCRIPT_MAP: Record<string, string> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  h: "ₕ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  l: "ₗ",
  m: "ₘ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ",
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  i: "ⁱ",
  k: "ᵏ",
  n: "ⁿ",
  t: "ᵗ",
  "*": "*",
};

function toUnicodeSubscript(raw: string): string {
  const lower = raw.replace(/\s+/g, "");
  let out = "";
  for (const ch of lower) {
    const mapped = SUBSCRIPT_MAP[ch];
    if (!mapped) return `_${raw}`;
    out += mapped;
  }
  return out;
}

function toUnicodeSuperscript(raw: string): string {
  const clean = raw.replace(/\s+/g, "");
  let out = "";
  for (const ch of clean) {
    const mapped = SUPERSCRIPT_MAP[ch];
    if (!mapped) return `^${raw}`;
    out += mapped;
  }
  return out;
}

/**
 * Converts raw LaTeX/ASCII math tokens (`S_t`, `S_{t+1}`, `R_{t+1}`, `A_{t-1}`,
 * `gamma^k`, `pi(a|s)`, `v_pi(s)`, `->`) into crisp Unicode mathematical notation
 * so SVG `<text>` labels read cleanly like textbook diagrams.
 */
export function formatIsoMathText(text: string): string {
  let s = text.trim();
  if (!s) return s;

  // Strip accidental surrounding $ delimiters
  s = s.replace(/\$([^$]+)\$/g, "$1");

  // Backslash LaTeX symbols
  s = s
    .replace(/\\pi\b/g, "π")
    .replace(/\\gamma\b/g, "γ")
    .replace(/\\alpha\b/g, "α")
    .replace(/\\beta\b/g, "β")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\lambda\b/g, "λ")
    .replace(/\\sigma\b/g, "σ")
    .replace(/\\mu\b/g, "μ")
    .replace(/\\delta\b/g, "δ")
    .replace(/\\epsilon\b/g, "ε")
    .replace(/\\sum\b/g, "∑")
    .replace(/\\in\b/g, "∈")
    .replace(/\\le\b/g, "≤")
    .replace(/\\ge\b/g, "≥")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\neq\b/g, "≠")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\rightarrow\b|\\to\b/g, "→")
    .replace(/\\leftarrow\b/g, "←")
    .replace(/\\infty\b/g, "∞");

  // Common ASCII math words inside RL/ML diagrams
  s = s
    .replace(/\bpi\s*\(/g, "π(")
    .replace(/([vVqQE])_pi\b/g, "$1π")
    .replace(/\bPolicy pi\b/g, "Policy π")
    .replace(/\bFollow pi\b/g, "Follow π")
    .replace(/\bunder pi\b/g, "under π")
    .replace(/\bgamma\b/g, "γ")
    .replace(/\balpha\b/g, "α")
    .replace(/\btheta\b/g, "θ")
    .replace(/\bSum\s+(?=[γa-zA-Z])/g, "∑ ")
    .replace(/->/g, "→")
    .replace(/<=/g, "≤")
    .replace(/>=/g, "≥");

  // Braced subscripts & superscripts: S_{t+1} -> Sₜ₊₁, x^{2} -> x²
  s = s.replace(/_\{([^{}]+)\}/g, (_m, inner: string) =>
    toUnicodeSubscript(inner)
  );
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) =>
    toUnicodeSuperscript(inner)
  );

  // Parenthesized superscripts like G^(1) -> G⁽¹⁾
  s = s.replace(/\^\(([0-9a-zA-Z+-]+)\)/g, (_m, inner: string) =>
    toUnicodeSuperscript(`(${inner})`)
  );

  // Single-character subscripts & superscripts: S_t -> Sₜ, γ^k -> γᵏ
  s = s.replace(/([A-Za-zπγ])_([0-9a-z])/g, (_m, base: string, sub: string) => {
    const mapped = SUBSCRIPT_MAP[sub];
    return mapped ? `${base}${mapped}` : `${base}_${sub}`;
  });
  s = s.replace(/([A-Za-zπγ])\^([0-9iknt])/g, (_m, base: string, sup: string) => {
    const mapped = SUPERSCRIPT_MAP[sup];
    return mapped ? `${base}${mapped}` : `${base}^${sup}`;
  });

  return s;
}

export function truncateIsoText(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export interface IsoRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Computes the true screen-space bounding box of an `IsoCube` including its
 * active lift, floating top title pill, and optional sublabel below.
 */
export function computeIsoNodeBounds(
  node: Pick<VisualNode, "label" | "value" | "sublabel" | "emphasis">,
  pt: IsoPoint,
  halfW: number,
  halfH: number,
  depth: number,
  options?: { showPillBelow?: boolean; hasSublabel?: boolean }
): IsoRect {
  const formattedLabel = truncateIsoText(formatIsoMathText(node.label), 22);
  const hasValue = Boolean(node.value && node.value.trim().length > 0);
  const showPillBelow = Boolean(options?.showPillBelow);
  const hasTopPill = !showPillBelow && (hasValue || formattedLabel.length > 12);
  const hasSublabel =
    options?.hasSublabel ??
    Boolean(!showPillBelow && node.sublabel && node.sublabel.trim().length > 0);
  const activeLift = node.emphasis === "active" ? 10 : 0;

  const pillWidth =
    hasTopPill || showPillBelow
      ? Math.max(76, Math.min(204, formattedLabel.length * 8.4 + 26))
      : 0;
  const sublabelWidth = hasSublabel
    ? Math.max(
        64,
        Math.min(
          212,
          truncateIsoText(formatIsoMathText(node.sublabel ?? ""), 22).length *
            7.4 +
            22
        )
      )
    : 0;

  const halfSpanX = Math.max(
    halfW + 10,
    pillWidth / 2 + 6,
    sublabelWidth / 2 + 6
  );
  const topExtent = activeLift + halfH + (hasTopPill ? 44 : 10);
  const bottomExtent =
    halfH + depth + (showPillBelow ? 38 : hasSublabel ? 36 : 12) - activeLift;

  return {
    left: pt.sx - halfSpanX,
    right: pt.sx + halfSpanX,
    top: pt.sy - topExtent,
    bottom: pt.sy + Math.max(halfH + depth + 8, bottomExtent),
  };
}

/**
 * Deterministic pairwise separation pass so adjacent isometric grid cells
 * never cause cubes, title pills, or sublabel badges to collide. Clamps
 * gently inside stage bounds during iteration so nodes spread cleanly to use
 * the whole stage without compressing back into overlaps.
 */
export function relaxIsoPositions(
  nodes: ReadonlyArray<Pick<VisualNode, "id" | "gridX" | "gridY" | "gridZ">>,
  initialPositions: ReadonlyMap<string, IsoPoint>,
  options: {
    minDx: number;
    minDy: number;
    boundsLeft: number;
    boundsRight: number;
    boundsTop: number;
    boundsBottom: number;
    iterations?: number;
  }
): Map<string, IsoPoint> {
  const uniqueMap = new Map<
    string,
    { id: string; gridZ: number; sx: number; sy: number }
  >();
  for (const node of nodes) {
    if (uniqueMap.has(node.id)) continue;
    const pt = initialPositions.get(node.id);
    if (!pt) continue;
    uniqueMap.set(node.id, {
      id: node.id,
      gridZ: node.gridZ ?? 0,
      sx: pt.sx,
      sy: pt.sy,
    });
  }

  const items = Array.from(uniqueMap.values());
  if (items.length <= 1) {
    const out = new Map<string, IsoPoint>();
    for (const item of items) out.set(item.id, { sx: item.sx, sy: item.sy });
    return out;
  }

  const { minDx, minDy, boundsLeft, boundsRight, boundsTop, boundsBottom } =
    options;
  const iterations = options.iterations ?? 36;

  for (let iter = 0; iter < iterations; iter++) {
    let moved = false;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        // Vertically stacked cubes intentionally share (x, y) across different gridZ
        if (a.gridZ !== b.gridZ) continue;

        const dx = b.sx - a.sx;
        const dy = b.sy - a.sy;
        const overlapX = minDx - Math.abs(dx);
        const overlapY = minDy - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          const signX = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
          const signY = dy === 0 ? 1 : Math.sign(dy);

          if (overlapX / minDx <= overlapY / minDy) {
            const pushX = overlapX * 0.54;
            const pushY = overlapY * 0.12;
            a.sx -= signX * pushX;
            b.sx += signX * pushX;
            a.sy -= signY * pushY;
            b.sy += signY * pushY;
          } else {
            const pushY = overlapY * 0.54;
            const pushX = overlapX * 0.12;
            a.sy -= signY * pushY;
            b.sy += signY * pushY;
            a.sx -= signX * pushX;
            b.sx += signX * pushX;
          }
        }
      }
    }

    // Softly keep items inside the safe canvas during relaxation so pairs
    // slide orthogonally into open room instead of shrinking back together
    for (const item of items) {
      if (item.sx < boundsLeft) item.sx = boundsLeft;
      if (item.sx > boundsRight) item.sx = boundsRight;
      if (item.sy < boundsTop) item.sy = boundsTop;
      if (item.sy > boundsBottom) item.sy = boundsBottom;
    }

    if (!moved) break;
  }

  // Re-center cleanly inside the safe stage bounds without shrinking separation
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const item of items) {
    if (item.sx < minX) minX = item.sx;
    if (item.sx > maxX) maxX = item.sx;
    if (item.sy < minY) minY = item.sy;
    if (item.sy > maxY) maxY = item.sy;
  }

  const availW = Math.max(80, boundsRight - boundsLeft);
  const availH = Math.max(80, boundsBottom - boundsTop);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const fitScale = Math.min(1, availW / spanX, availH / spanY);

  const curCenterX = (minX + maxX) / 2;
  const curCenterY = (minY + maxY) / 2;
  const targetCenterX = (boundsLeft + boundsRight) / 2;
  const targetCenterY = (boundsTop + boundsBottom) / 2;

  const out = new Map<string, IsoPoint>();
  for (const item of items) {
    out.set(item.id, {
      sx: targetCenterX + (item.sx - curCenterX) * fitScale,
      sy: targetCenterY + (item.sy - curCenterY) * fitScale,
    });
  }
  return out;
}

export type CalloutTailDirection = "down" | "up" | "left" | "right";

export interface ResolvedCalloutPlacement {
  x: number;
  y: number;
  tail: CalloutTailDirection;
  pillW: number;
  text: string;
}

function rectOverlapArea(a: IsoRect, b: IsoRect): number {
  const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return ox * oy;
}

/**
 * Collision-aware placement solver for floating `IsoCalloutPill` annotations.
 * Evaluates 12 cardinal & offset placements against ALL cube bounds, arrow
 * label bounds, other callouts, and stage borders so callout bubbles NEVER
 * cover node titles, sublabels, or neighbor cubes.
 */
export function resolveCalloutPlacements(
  callouts: ReadonlyArray<{ targetNodeId: string; text: string }>,
  nodeBoxes: ReadonlyMap<string, IsoRect>,
  nodeAnchors: ReadonlyMap<string, IsoPoint>,
  options?: {
    arrowLabelBoxes?: ReadonlyArray<IsoRect>;
    viewWidth?: number;
    viewHeight?: number;
    preferredTail?: CalloutTailDirection;
  }
): ResolvedCalloutPlacement[] {
  const viewWidth = options?.viewWidth ?? ISO_VIEWBOX_WIDTH;
  const viewHeight = options?.viewHeight ?? ISO_VIEWBOX_HEIGHT;
  const arrowBoxes = options?.arrowLabelBoxes ?? [];
  const allNodeBoxes = Array.from(nodeBoxes.values());
  const placedBoxes: IsoRect[] = [];

  const pillH = 32;
  const halfH = pillH / 2;
  const tailGap = 18;
  const padMargin = 14;

  return callouts.map((callout) => {
    const formatted = truncateIsoText(formatIsoMathText(callout.text), 36);
    const pillW = Math.max(96, Math.min(312, formatted.length * 8.2 + 30));
    const halfW = pillW / 2;

    const anchor = nodeAnchors.get(callout.targetNodeId) ?? {
      sx: viewWidth / 2,
      sy: viewHeight / 2,
    };
    const targetBox = nodeBoxes.get(callout.targetNodeId) ?? {
      left: anchor.sx - 60,
      right: anchor.sx + 60,
      top: anchor.sy - 60,
      bottom: anchor.sy + 60,
    };

    const clampX = (x: number) =>
      Math.max(halfW + padMargin, Math.min(viewWidth - halfW - padMargin, x));
    const clampY = (y: number) =>
      Math.max(halfH + padMargin, Math.min(viewHeight - halfH - padMargin, y));

    const candidates: Array<{
      x: number;
      y: number;
      tail: CalloutTailDirection;
      bias: number;
    }> = [
      // 1. Cleanly ABOVE the node's title pill
      {
        x: clampX(anchor.sx),
        y: clampY(targetBox.top - halfH - tailGap),
        tail: "down",
        bias: options?.preferredTail === "down" ? 0 : 1,
      },
      // 2. Cleanly BELOW the node's sublabel badge
      {
        x: clampX(anchor.sx),
        y: clampY(targetBox.bottom + halfH + tailGap),
        tail: "up",
        bias: options?.preferredTail === "up" ? 0 : 4,
      },
      // 3. Cleanly to the RIGHT
      {
        x: clampX(targetBox.right + halfW + tailGap),
        y: clampY(anchor.sy),
        tail: "left",
        bias: options?.preferredTail === "left" ? 0 : 8,
      },
      // 4. Cleanly to the LEFT
      {
        x: clampX(targetBox.left - halfW - tailGap),
        y: clampY(anchor.sy),
        tail: "right",
        bias: options?.preferredTail === "right" ? 0 : 10,
      },
      // 5. Shifted Top-Right
      {
        x: clampX(anchor.sx + 92),
        y: clampY(targetBox.top - halfH - tailGap - 6),
        tail: "down",
        bias: 15,
      },
      // 6. Shifted Top-Left
      {
        x: clampX(anchor.sx - 92),
        y: clampY(targetBox.top - halfH - tailGap - 6),
        tail: "down",
        bias: 17,
      },
      // 7. Shifted Bottom-Right
      {
        x: clampX(anchor.sx + 92),
        y: clampY(targetBox.bottom + halfH + tailGap + 6),
        tail: "up",
        bias: 20,
      },
      // 8. Shifted Bottom-Left
      {
        x: clampX(anchor.sx - 92),
        y: clampY(targetBox.bottom + halfH + tailGap + 6),
        tail: "up",
        bias: 22,
      },
      // 9. Right-Upper flank
      {
        x: clampX(targetBox.right + halfW + tailGap),
        y: clampY(targetBox.top + 8),
        tail: "left",
        bias: 26,
      },
      // 10. Left-Upper flank
      {
        x: clampX(targetBox.left - halfW - tailGap),
        y: clampY(targetBox.top + 8),
        tail: "right",
        bias: 28,
      },
      // 11. Right-Lower flank
      {
        x: clampX(targetBox.right + halfW + tailGap),
        y: clampY(targetBox.bottom - 8),
        tail: "left",
        bias: 30,
      },
      // 12. Left-Lower flank
      {
        x: clampX(targetBox.left - halfW - tailGap),
        y: clampY(targetBox.bottom - 8),
        tail: "right",
        bias: 32,
      },
    ];

    let best = candidates[0];
    let bestScore = Infinity;

    for (const c of candidates) {
      const box: IsoRect = {
        left: c.x - halfW - 6,
        right: c.x + halfW + 6,
        top: c.y - halfH - 6,
        bottom: c.y + halfH + 6,
      };

      let penalty = c.bias;

      for (const nb of allNodeBoxes) {
        penalty += rectOverlapArea(box, nb) * 140;
      }
      for (const ab of arrowBoxes) {
        penalty += rectOverlapArea(box, ab) * 50;
      }
      for (const pb of placedBoxes) {
        penalty += rectOverlapArea(box, pb) * 160;
      }

      const desiredOverlap = rectOverlapArea(box, targetBox);
      penalty += desiredOverlap * 240;

      if (penalty < bestScore) {
        bestScore = penalty;
        best = c;
      }
    }

    placedBoxes.push({
      left: best.x - halfW - 6,
      right: best.x + halfW + 6,
      top: best.y - halfH - 6,
      bottom: best.y + halfH + 6,
    });

    return {
      x: best.x,
      y: best.y,
      tail: best.tail,
      pillW,
      text: formatted,
    };
  });
}

