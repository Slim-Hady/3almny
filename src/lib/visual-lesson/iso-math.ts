import type {
  VisualArrowStyle,
  VisualNode,
  VisualNodeStyle,
  VisualPacketColor,
} from "@/lib/visual-lesson/types";

export const ISO_VIEWBOX_WIDTH = 760;
export const ISO_VIEWBOX_HEIGHT = 440;
export const DEFAULT_TILE_W = 112;
export const DEFAULT_TILE_H = 56;
export const DEFAULT_Z_STEP = 34;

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

  const scale = Math.min(1, availW / rawW, availH / rawH);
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

/**
 * Computes an elevated isometric SVG path connecting `from` to `to`.
 * Supports curved pointer/feedback arcs and clean self-loops.
 */
export function buildIsoArrowPath(
  from: IsoPoint,
  to: IsoPoint,
  options?: {
    curved?: boolean;
    lift?: number;
    trimStart?: number;
    trimEnd?: number;
    isSelfLoop?: boolean;
  }
): IsoArrowGeometry {
  const isSelfLoop =
    options?.isSelfLoop ||
    (Math.hypot(to.sx - from.sx, to.sy - from.sy) < 8);

  if (isSelfLoop) {
    const startX = from.sx - 18;
    const startY = from.sy - 12;
    const endX = from.sx + 20;
    const endY = from.sy - 10;
    const cp1X = from.sx - 56;
    const cp1Y = from.sy - 72;
    const cp2X = from.sx + 56;
    const cp2Y = from.sy - 72;
    return {
      d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${cp1X.toFixed(1)} ${cp1Y.toFixed(1)}, ${cp2X.toFixed(1)} ${cp2Y.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      labelPoint: { x: from.sx, y: from.sy - 62 },
    };
  }

  const dx = to.sx - from.sx;
  const dy = to.sy - from.sy;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / dist;
  const uy = dy / dist;

  const trimStart = Math.min(options?.trimStart ?? 24, dist * 0.25);
  const trimEnd = Math.min(options?.trimEnd ?? 28, dist * 0.28);

  const startX = from.sx + ux * trimStart;
  const startY = from.sy + uy * trimStart;
  const endX = to.sx - ux * trimEnd;
  const endY = to.sy - uy * trimEnd;

  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2;

  const curved = options?.curved ?? false;
  if (curved) {
    const lift = options?.lift ?? Math.min(72, Math.max(36, dist * 0.28));
    // Slight perpendicular nudge when nearly vertical so curved arrows stay crisp
    const horizontalBias = Math.abs(dx) < 28 ? 34 : 0;
    const ctrlX = midX + horizontalBias;
    const ctrlY = midY - lift;

    // Quadratic Bezier point at t = 0.5
    const labelX = 0.25 * startX + 0.5 * ctrlX + 0.25 * endX;
    const labelY = 0.25 * startY + 0.5 * ctrlY + 0.25 * endY;

    return {
      d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      labelPoint: { x: labelX, y: labelY - 10 },
    };
  }

  // Gentle slight lift even on straight connectors so they float cleanly above top faces
  const gentleLift = Math.min(14, dist * 0.05);
  const ctrlX = midX;
  const ctrlY = midY - gentleLift;
  const labelX = 0.25 * startX + 0.5 * ctrlX + 0.25 * endX;
  const labelY = 0.25 * startY + 0.5 * ctrlY + 0.25 * endY;

  return {
    d: `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
    labelPoint: { x: labelX, y: labelY - 10 },
  };
}

export function truncateIsoText(text: string, maxLen: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}
