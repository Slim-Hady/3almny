import { compileBeatDrivenStep } from "@/lib/excalidraw/beat-compiler";
import { sanitizeHandwrittenMath } from "@/lib/excalidraw/guards";
import type { ExcalidrawQaMiniNode } from "@/lib/excalidraw/schema";
import {
  BOARD_GRID,
  EXCALIDRAW_FONT_FAMILY,
  EXCALIDRAW_LAYOUT_VERSION,
  EXCALIDRAW_PALETTE,
  mapPlanStepMoodToStageMood,
  type BoardBounds,
  type CompiledBeatSlice,
  type CompiledExcalidrawBundle,
  type CompiledExcalidrawElement,
  type CompiledStepSlice,
  type CompiledTopicLayout,
  type ExcalidrawBoardNoteKind,
  type ExcalidrawBoardNoteSpec,
  type ExcalidrawBoundElementRef,
  type ExcalidrawCustomData,
  type ExcalidrawDoodleKind,
  type ExcalidrawEdgeSpec,
  type ExcalidrawGradeResult,
  type ExcalidrawGraphCurveKind,
  type ExcalidrawHandwrittenNoteSpec,
  type ExcalidrawNodeColor,
  type ExcalidrawNodeKind,
  type ExcalidrawNodeSpec,
  type ExcalidrawPencilMarkColor,
  type ExcalidrawPencilMarkSpec,
  type ExcalidrawSketchSpec,
  type ExcalidrawStepSpec,
  type ExcalidrawTeachingPlan,
  type ExcalidrawTopicSpec,
  type ExcalidrawWorkedExampleSpec,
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
  // Conservative width factors matching Excalidraw's Virgil/Excalifont/Nunito/Cascadia canvas metrics
  const charWidthFactor =
    fontFamily === EXCALIDRAW_FONT_FAMILY.CASCADIA
      ? 0.68
      : fontFamily === EXCALIDRAW_FONT_FAMILY.NUNITO
        ? 0.63
        : 0.67;

  const width = Math.ceil(maxChars * fontSize * charWidthFactor) + 14;
  const height = Math.ceil(lines.length * fontSize * lineHeight) + 8;
  return { width, height, lineCount: lines.length };
}

// ---------------------------------------------------------------------------
// Exact Collision & Geometry Helpers (Zero-Overlap Guarantee)
// ---------------------------------------------------------------------------

interface ArrowPolyline {
  edgeId: string;
  points: Array<[number, number]>;
}

function rectsOverlap(a: BoardBounds, b: BoardBounds, pad = 0): boolean {
  return !(
    a.x + a.width + pad <= b.x ||
    a.x >= b.x + b.width + pad ||
    a.y + a.height + pad <= b.y ||
    a.y >= b.y + b.height + pad
  );
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: BoardBounds,
  pad = 0
): boolean {
  const minX = rect.x - pad;
  const maxX = rect.x + rect.width + pad;
  const minY = rect.y - pad;
  const maxY = rect.y + rect.height + pad;

  // Quick AABB reject
  if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX) return false;
  if (Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) return false;

  // Liang-Barsky exact segment-box intersection
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dy, y1 - minY],
    [dy, maxY - y1],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function sampleArrowPolyline(
  originX: number,
  originY: number,
  relPoints: Array<[number, number]>
): Array<[number, number]> {
  if (relPoints.length === 3) {
    // Excalidraw curves 3-point arrows smoothly through p1 (quadratic-like spline)
    const [p0, p1, p2] = relPoints;
    const sampled: Array<[number, number]> = [];
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      // Approximate Catmull/quadratic curve passing near p1
      const qx = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
      const qy = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
      sampled.push([originX + qx, originY + qy]);
    }
    return sampled;
  }
  return relPoints.map(([px, py]) => [originX + px, originY + py]);
}

function polylineIntersectsRect(
  pts: Array<[number, number]>,
  rect: BoardBounds,
  pad = 0
): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    if (segmentIntersectsRect(x1, y1, x2, y2, rect, pad)) {
      return true;
    }
  }
  return false;
}

function samplePointOnPolyline(
  pts: Array<[number, number]>,
  tFrac: number
): { x: number; y: number; tx: number; ty: number } {
  if (pts.length < 2) {
    return { x: pts[0]?.[0] ?? 0, y: pts[0]?.[1] ?? 0, tx: 1, ty: 0 };
  }
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLens.push(len);
    total += len;
  }
  const target = Math.max(0, Math.min(1, tFrac)) * Math.max(1, total);
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (acc + len >= target || i === segLens.length - 1) {
      const localT = len > 0.001 ? (target - acc) / len : 0;
      const dx = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const norm = Math.max(1, len);
      return {
        x: pts[i][0] + dx * localT,
        y: pts[i][1] + dy * localT,
        tx: dx / norm,
        ty: dy / norm,
      };
    }
    acc += len;
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: last[1], tx: 1, ty: 0 };
}

/**
 * Places a detached warm-paper pill label beside an arrow with strict collision avoidance
 * against ALL nodes, doodles, other arrow labels, and crossing arrow shafts.
 */
function placeEdgeLabelPill(params: {
  edgeId: string;
  labelText: string;
  polyline: Array<[number, number]>;
  allPolylines: ArrowPolyline[];
  occupiedBoxes: BoardBounds[];
  minX: number;
  maxX: number;
  minY: number;
}): {
  bounds: BoardBounds;
  wrappedText: string;
  textWidth: number;
  textHeight: number;
} {
  const {
    edgeId,
    labelText,
    polyline,
    allPolylines,
    occupiedBoxes,
    minX,
    maxX,
    minY,
  } = params;

  const wrappedText = wrapText(sanitizeHandwrittenMath(labelText), 14);
  const measured = measureTextBlock(
    wrappedText,
    12,
    EXCALIDRAW_FONT_FAMILY.VIRGIL,
    1.16
  );
  const pillW = Math.max(48, measured.width + 10);
  const pillH = Math.max(24, measured.height + 6);

  const otherPolylines = allPolylines.filter((p) => p.edgeId !== edgeId);

  const isHardClear = (rect: BoardBounds, pad = 8): boolean => {
    if (rect.x < minX || rect.x + rect.width > maxX || rect.y < minY) {
      return false;
    }
    return !occupiedBoxes.some((box) => rectsOverlap(rect, box, pad));
  };

  const evaluateCandidate = (rect: BoardBounds, distPenalty: number): number => {
    let score = distPenalty;
    if (rect.x < minX || rect.x + rect.width > maxX || rect.y < minY) {
      score += 50000;
    }
    for (const box of occupiedBoxes) {
      if (rectsOverlap(rect, box, 8)) {
        score += 20000;
      }
    }
    for (const other of otherPolylines) {
      if (polylineIntersectsRect(other.points, rect, 6)) {
        score += 800;
      }
    }
    if (polylineIntersectsRect(polyline, rect, 3)) {
      score += 180;
    }
    return score;
  };

  const tSteps = [0.5, 0.36, 0.64, 0.24, 0.76];
  const perpSteps = [-26, 26, -42, 42, -58, 58, -76, 76, -96, 96, 0];

  let bestBounds: BoardBounds | null = null;
  let bestScore = Infinity;

  for (const t of tSteps) {
    const pt = samplePointOnPolyline(polyline, t);
    const nx = -pt.ty;
    const ny = pt.tx;
    for (const perp of perpSteps) {
      const cx = pt.x + nx * perp;
      const cy = pt.y + ny * perp;
      const rect: BoardBounds = {
        x: Math.round(cx - pillW / 2),
        y: Math.round(cy - pillH / 2),
        width: Math.round(pillW),
        height: Math.round(pillH),
      };
      const score = evaluateCandidate(
        rect,
        Math.abs(perp) * 0.55 + Math.abs(t - 0.5) * 65
      );
      if (score < bestScore) {
        bestScore = score;
        bestBounds = rect;
      }
    }
  }

  // Stage 2: Guaranteed zero-collision radial spiral search around arrow midpoint
  // if all close perpendicular slots touched a node or sibling arrow label!
  if (!bestBounds || bestScore >= 20000) {
    const mid = samplePointOnPolyline(polyline, 0.5);
    for (let radius = 32; radius <= 280; radius += 18) {
      for (let a = 0; a < 16; a++) {
        const angle = (a * Math.PI * 2) / 16;
        const rect: BoardBounds = {
          x: Math.round(mid.x + Math.cos(angle) * radius - pillW / 2),
          y: Math.round(mid.y + Math.sin(angle) * radius - pillH / 2),
          width: Math.round(pillW),
          height: Math.round(pillH),
        };
        if (!isHardClear(rect, 6)) continue;
        const score = evaluateCandidate(rect, radius * 0.7);
        if (score < bestScore) {
          bestScore = score;
          bestBounds = rect;
        }
      }
      if (bestBounds && bestScore < 20000) break;
    }
  }

  const finalBounds = bestBounds ?? {
    x: Math.round(samplePointOnPolyline(polyline, 0.5).x - pillW / 2),
    y: Math.round(samplePointOnPolyline(polyline, 0.5).y - pillH / 2),
    width: Math.round(pillW),
    height: Math.round(pillH),
  };

  return {
    bounds: finalBounds,
    wrappedText,
    textWidth: measured.width,
    textHeight: measured.height,
  };
}

/**
 * Derives clear, study-ready handwritten Tutor's Notes lines when a step
 * (e.g., from a legacy cached plan or demo plan) does not explicitly carry `boardNotes`.
 */
function resolveStepBoardNotes(
  step: ExcalidrawStepSpec,
  promotedHandwritten: ExcalidrawHandwrittenNoteSpec[]
): { heading: string; notes: ExcalidrawBoardNoteSpec[] } {
  const mapHandwrittenKind = (
    k: ExcalidrawHandwrittenNoteSpec["kind"]
  ): ExcalidrawBoardNoteKind => {
    if (k === "exam_trap") return "warning";
    if (k === "example") return "example";
    if (k === "analogy") return "example";
    return "definition";
  };

  const primaryNodeLabel = step.nodes[0]?.label
    ? sanitizeHandwrittenMath(step.nodes[0].label)
    : "";
  const firstBeatTitle = (() => {
    const beats = step.beats ?? [];
    if (beats.length === 0) return "";
    const worked = beats.find((b) => b.draw.kind === "worked_given");
    if (worked?.draw.title) {
      return `Worked Example · ${sanitizeHandwrittenMath(worked.draw.title)}`;
    }
    const named = beats.find((b) => b.draw.title || b.draw.label);
    if (named) {
      return sanitizeHandwrittenMath(named.draw.title || named.draw.label || "");
    }
    if (step.sceneType) {
      return step.sceneType
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
    return "";
  })();
  const heading =
    (step.title && sanitizeHandwrittenMath(step.title).trim()) ||
    firstBeatTitle ||
    (primaryNodeLabel ? primaryNodeLabel : "Step Walkthrough");

  const notes: ExcalidrawBoardNoteSpec[] = [];
  const seen = new Set<string>();
  const pushNote = (kind: ExcalidrawBoardNoteKind, raw: string) => {
    const clean = sanitizeHandwrittenMath(raw)
      .replace(/^\s*def\s*[:.]\s*/i, "")
      .replace(/^\s*att\s*[:.]\s*/i, "Attitudinal: ")
      .replace(/^\s*behav\s*[:.]\s*/i, "Behavioral: ")
      .replace(/\bw\/o\b/gi, "without")
      .replace(/\bw\/\b/gi, "with")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean || clean.length < 8) return;
    const key = clean.toLowerCase().slice(0, 48);
    if (seen.has(key)) return;
    seen.add(key);
    notes.push({ kind, text: clean.length > 165 ? `${clean.slice(0, 162)}...` : clean });
  };

  // 1. Authoritative AI boardNotes first
  for (const bn of step.boardNotes ?? []) {
    pushNote(bn.kind, bn.text);
  }

  // 2. Promoted diagram handwrittenNotes that didn't fit cleanly without crossing arrows
  for (const hn of promotedHandwritten) {
    pushNote(mapHandwrittenKind(hn.kind), hn.text);
  }

  // 3. Fallback synthesis from spokenLine + nodes so legacy/demo plans are equally crystal clear
  if (notes.length === 0) {
    const rawSentences = sanitizeHandwrittenMath(step.spokenLine)
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 16);

    for (const sentence of rawSentences.slice(0, 3)) {
      const lower = sentence.toLowerCase();
      let kind: ExcalidrawBoardNoteKind = "point";
      if (lower.includes("imagine") || lower.includes("for example") || lower.includes("like a ")) {
        kind = "example";
      } else if (lower.includes("because") || lower.includes("why ") || lower.includes("so that")) {
        kind = "why";
      } else if (lower.includes("watch out") || lower.includes("never ") || lower.includes("trap") || lower.includes("don't confuse")) {
        kind = "warning";
      } else if (lower.includes(" = ") || lower.includes("means ") || lower.includes(" is a ") || lower.includes(" is the ")) {
        kind = "definition";
      }
      pushNote(kind, sentence);
    }

    if (notes.length === 0) {
      for (const n of step.nodes.slice(0, 2)) {
        const line = n.sublabel ? `${n.label}: ${n.sublabel}` : n.label;
        pushNote(n.kind === "formula_dark" ? "formula" : "point", line);
      }
    }
  }

  return { heading, notes: notes.slice(0, 6) };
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
 * Generates an unboxed Virgil handwritten TA margin callout + short hand-drawn curved
 * pointer squiggle ONLY when a strictly collision-free adjacent spot exists (clear of
 * ALL nodes, doodles, arrow labels, and arrow shafts). Otherwise returns `placed: false`
 * so the note is cleanly promoted into the ruled Tutor's Notes section with zero overlap!
 */
function emitHandwrittenNoteElements(params: {
  idPrefix: string;
  note: ExcalidrawHandwrittenNoteSpec;
  target: PlacedNode;
  occupiedBoxes: BoardBounds[];
  arrowPolylines: ArrowPolyline[];
  innerLeft: number;
  innerRight: number;
  minY: number;
  topicNumber: number;
  stepId: string;
}): { placed: boolean; elements: CompiledExcalidrawElement[]; bounds: BoardBounds | null } {
  const {
    idPrefix,
    note,
    target,
    occupiedBoxes,
    arrowPolylines,
    innerLeft,
    innerRight,
    minY,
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

  const rawPrefixed =
    note.text.toLowerCase().startsWith("e.g.") ||
    note.text.toLowerCase().startsWith("think of") ||
    note.text.toLowerCase().startsWith("like ") ||
    note.text.toLowerCase().startsWith("watch out")
      ? note.text
      : `${prefixByKind[note.kind]}${note.text}`;
  const wrapped = wrapText(sanitizeHandwrittenMath(rawPrefixed), 28);
  const measured = measureTextBlock(
    wrapped,
    14,
    EXCALIDRAW_FONT_FAMILY.VIRGIL,
    1.28
  );
  const noteW = Math.min(276, Math.max(156, measured.width + 10));
  const noteH = Math.max(36, measured.height + 6);

  const isClear = (cand: BoardBounds) => {
    if (cand.x < innerLeft - 10 || cand.x + cand.width > innerRight + 10 || cand.y < minY) {
      return false;
    }
    if (occupiedBoxes.some((b) => rectsOverlap(cand, b, 16))) {
      return false;
    }
    if (arrowPolylines.some((ap) => polylineIntersectsRect(ap.points, cand, 12))) {
      return false;
    }
    return true;
  };

  // Strict adjacent candidate slots (below, right, left, above) — never shoots across distant boxes
  const candidates: Array<{ x: number; y: number; side: "below" | "right" | "left" | "above" }> = [
    {
      x: Math.min(innerRight - noteW, Math.max(innerLeft, target.x + 8)),
      y: target.y + target.height + 28,
      side: "below",
    },
    {
      x: target.x + target.width + 28,
      y: target.y + Math.max(0, (target.height - noteH) / 2),
      side: "right",
    },
    {
      x: target.x - noteW - 28,
      y: target.y + Math.max(0, (target.height - noteH) / 2),
      side: "left",
    },
    {
      x: Math.min(innerRight - noteW, Math.max(innerLeft, target.x + (target.spec.doodle ? 52 : 8))),
      y: target.y - noteH - (target.spec.doodle ? 42 : 24),
      side: "above",
    },
  ];

  const chosen = candidates.find((c) =>
    isClear({ x: c.x, y: c.y, width: noteW, height: noteH })
  );

  if (!chosen) {
    // Gracefully promote to the ruled Tutor's Notes section instead of overlapping!
    return { placed: false, elements: [], bounds: null };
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

  const pointerPts: Array<[number, number]> =
    chosen.side === "right"
      ? [
          [bounds.x - 4, bounds.y + Math.min(18, bounds.height / 2)],
          [target.x + target.width + 14, bounds.y + 10],
          [target.x + target.width + 4, target.y + target.height / 2],
        ]
      : chosen.side === "left"
        ? [
            [bounds.x + bounds.width + 4, bounds.y + Math.min(18, bounds.height / 2)],
            [target.x - 14, bounds.y + 10],
            [target.x - 4, target.y + target.height / 2],
          ]
        : chosen.side === "above"
          ? [
              [bounds.x + 22, bounds.y + bounds.height + 3],
              [bounds.x + 14, target.y - 10],
              [target.x + Math.min(target.width / 2, 48), target.y - 4],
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

  return { placed: true, elements, bounds };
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

function makeSimpleArrowElement(params: {
  id: string;
  x: number;
  y: number;
  points: Array<[number, number]>;
  strokeColor: string;
  strokeWidth?: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  roughness?: number;
  startArrowhead?: "arrow" | null;
  endArrowhead?: "arrow" | null;
  customData: ExcalidrawCustomData;
}): CompiledExcalidrawElement {
  const safePts: Array<[number, number]> =
    params.points.length >= 2
      ? params.points
      : [
          [0, 0],
          [20, 0],
        ];
  const xs = safePts.map((p) => p[0]);
  const ys = safePts.map((p) => p[1]);
  return {
    ...makeBaseElement({
      id: params.id,
      type: "arrow",
      x: params.x,
      y: params.y,
      width: Math.max(2, Math.max(...xs) - Math.min(...xs)),
      height: Math.max(2, Math.max(...ys) - Math.min(...ys)),
      strokeColor: params.strokeColor,
      backgroundColor: "transparent",
      strokeWidth: params.strokeWidth ?? 2,
      strokeStyle: params.strokeStyle ?? "solid",
      roughness: params.roughness ?? 1.1,
      roundness: { type: 2 },
      boundElements: null,
      customData: params.customData,
    }),
    points: safePts.map(([px, py]) => [Math.round(px), Math.round(py)]),
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: params.startArrowhead ?? null,
    endArrowhead: params.endArrowhead === undefined ? "arrow" : params.endArrowhead,
  };
}

function evaluateGraphCurveYNorm(
  curve: ExcalidrawGraphCurveKind | undefined,
  t: number
): number {
  const clamped = Math.max(0, Math.min(1, t));
  switch (curve) {
    case "descending":
      return 0.88 - 0.74 * Math.pow(clamped, 0.85);
    case "bell":
      return 0.12 + 0.78 * Math.exp(-Math.pow((clamped - 0.5) / 0.21, 2));
    case "u_curve":
      return 0.14 + 0.74 * Math.pow((clamped - 0.5) * 2, 2);
    case "s_curve":
      return 0.12 + 0.76 / (1 + Math.exp(-10 * (clamped - 0.5)));
    case "sine":
      return 0.5 + 0.34 * Math.sin(clamped * Math.PI * 2.2);
    case "step":
      return clamped < 0.33 ? 0.18 : clamped < 0.66 ? 0.52 : 0.86;
    case "ascending":
    default:
      return 0.14 + 0.74 * Math.pow(clamped, 1.3);
  }
}

/**
 * Renders any of the 8 real-lecture hand-drawn visual sketches
 * (`graph_plot`, `memory_cells`, `layered_stack`, `mini_table`, `cycle_loop`,
 * `tree_diagram`, `signal_timeline`, `custom_drawing`) cleanly inside the
 * Left Sketch Lane with zero internal text overlap.
 */
function emitVisualSketchElements(params: {
  idPrefix: string;
  sketch: ExcalidrawSketchSpec;
  x: number;
  y: number;
  width: number;
  topicNumber: number;
  stepId: string;
}): { elements: CompiledExcalidrawElement[]; bounds: BoardBounds } {
  const { idPrefix, sketch, x, y, width, topicNumber, stepId } = params;
  const customData: ExcalidrawCustomData = {
    source: "ai_plan",
    topicNumber,
    stepId,
    role: "sketch",
  };

  const padX = 18;
  const innerX = x + padX;
  const innerW = Math.max(260, width - padX * 2);
  const titleText = `✎ ${sanitizeHandwrittenMath(sketch.title || "Lecture Sketch")}`;
  const titleWrapped = wrapText(titleText, 52);
  const titleMeasured = measureTextBlock(
    titleWrapped,
    13,
    EXCALIDRAW_FONT_FAMILY.NUNITO,
    1.22
  );
  const contentY = y + 14 + Math.max(20, titleMeasured.height) + 10;

  const bodyEls: CompiledExcalidrawElement[] = [];
  let contentBottomY = contentY + 140;

  if (sketch.type === "graph_plot") {
    const plotLeft = innerX + 46;
    const plotRight = innerX + innerW - 18;
    const plotTop = contentY + 26;
    const plotBottom = contentY + 186;
    const plotW = Math.max(180, plotRight - plotLeft);
    const plotH = plotBottom - plotTop;

    // Subtle dashed guide grid lines
    for (const frac of [0.33, 0.66]) {
      const gy = Math.round(plotBottom - plotH * frac);
      const gl = makeLineElement({
        id: `${idPrefix}_grid_${Math.round(frac * 100)}`,
        x: plotLeft,
        y: gy,
        points: [
          [0, 0],
          [plotW, 0],
        ],
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 1,
        strokeStyle: "dashed",
        customData,
      });
      gl.opacity = 55;
      bodyEls.push(gl);
    }

    // Y and X hand-drawn axes with arrowheads
    bodyEls.push(
      makeSimpleArrowElement({
        id: `${idPrefix}_yaxis`,
        x: plotLeft,
        y: plotBottom,
        points: [
          [0, 0],
          [0, -(plotH + 12)],
        ],
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        strokeWidth: 2,
        customData,
      }),
      makeSimpleArrowElement({
        id: `${idPrefix}_xaxis`,
        x: plotLeft,
        y: plotBottom,
        points: [
          [0, 0],
          [plotW + 10, 0],
        ],
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        strokeWidth: 2,
        customData,
      })
    );

    // Axis labels
    const yLblText = sanitizeHandwrittenMath(sketch.yLabel || "Output (y)");
    const xLblText = sanitizeHandwrittenMath(sketch.xLabel || "Input (x)");
    bodyEls.push(
      makeTextElement({
        id: `${idPrefix}_ylabel`,
        x: innerX,
        y: contentY,
        width: 190,
        height: 18,
        text: yLblText,
        fontSize: 12,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        strokeColor: EXCALIDRAW_PALETTE.mutedInk,
        textAlign: "left",
        verticalAlign: "top",
        customData,
      }),
      makeTextElement({
        id: `${idPrefix}_xlabel`,
        x: plotRight - 190,
        y: plotBottom + 8,
        width: 196,
        height: 18,
        text: xLblText,
        fontSize: 12,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        strokeColor: EXCALIDRAW_PALETTE.mutedInk,
        textAlign: "right",
        verticalAlign: "top",
        customData,
      })
    );

    // Hand-drawn freedraw curve
    const sampleCount = 24;
    const curvePts: Array<[number, number]> = [];
    for (let i = 0; i <= sampleCount; i++) {
      const t = i / sampleCount;
      const yn = evaluateGraphCurveYNorm(sketch.curve, t);
      const px = Math.round(plotLeft + 10 + t * (plotW - 22));
      const py = Math.round(plotBottom - yn * (plotH - 12));
      curvePts.push([px, py]);
    }
    bodyEls.push(
      makeFreedrawElement({
        id: `${idPrefix}_curve`,
        x: 0,
        y: 0,
        points: curvePts,
        strokeColor: EXCALIDRAW_PALETTE.coral,
        strokeWidth: 3,
        customData,
      })
    );

    // Annotated markers along curve (collision-avoided labels)
    const markers = [...(sketch.markers ?? [])]
      .slice(0, 4)
      .sort((a, b) => a.pos - b.pos);
    const placedMarkerBoxes: BoardBounds[] = [];
    markers.forEach((m, idx) => {
      const t = Math.max(0.06, Math.min(0.94, m.pos));
      const yn = evaluateGraphCurveYNorm(sketch.curve, t);
      const mx = Math.round(plotLeft + 10 + t * (plotW - 22));
      const my = Math.round(plotBottom - yn * (plotH - 12));

      bodyEls.push(
        makeDotElement({
          id: `${idPrefix}_mdot_${idx}`,
          cx: mx,
          cy: my,
          size: 10,
          color: EXCALIDRAW_PALETTE.charcoal,
          customData,
        })
      );

      const mWrapped = wrapText(sanitizeHandwrittenMath(m.label), 18);
      const mMeasured = measureTextBlock(
        mWrapped,
        11,
        EXCALIDRAW_FONT_FAMILY.VIRGIL,
        1.18
      );
      const lblW = Math.min(136, Math.max(64, mMeasured.width + 6));
      const lblH = Math.max(18, mMeasured.height + 4);

      const preferAbove = yn < 0.62;
      const candidateYs = preferAbove
        ? [my - lblH - 12, my + 12, my - lblH - 30, my + 30]
        : [my + 12, my - lblH - 12, my + 30, my - lblH - 30];

      let chosenX = Math.max(
        plotLeft + 6,
        Math.min(plotRight - lblW, Math.round(mx - lblW / 2))
      );
      let chosenY = Math.max(
        plotTop - 4,
        Math.min(plotBottom - lblH - 4, candidateYs[0])
      );

      for (const cy of candidateYs) {
        const clampedY = Math.max(
          plotTop - 4,
          Math.min(plotBottom - lblH - 4, cy)
        );
        const cand: BoardBounds = {
          x: chosenX,
          y: clampedY,
          width: lblW,
          height: lblH,
        };
        if (!placedMarkerBoxes.some((b) => rectsOverlap(cand, b, 4))) {
          chosenY = clampedY;
          break;
        }
      }

      // If still overlapping horizontally, shift slightly right/left
      for (const dxShift of [0, 32, -32, 56, -56]) {
        const cx = Math.max(
          plotLeft + 6,
          Math.min(plotRight - lblW, chosenX + dxShift)
        );
        const cand: BoardBounds = {
          x: cx,
          y: chosenY,
          width: lblW,
          height: lblH,
        };
        if (!placedMarkerBoxes.some((b) => rectsOverlap(cand, b, 4))) {
          chosenX = cx;
          break;
        }
      }

      placedMarkerBoxes.push({
        x: chosenX,
        y: chosenY,
        width: lblW,
        height: lblH,
      });

      const pillId = `${idPrefix}_mpill_${idx}`;
      const pillTxtId = `${idPrefix}_mlbl_${idx}`;
      bodyEls.push(
        makeBaseElement({
          id: pillId,
          type: "rectangle",
          x: chosenX,
          y: chosenY,
          width: lblW,
          height: lblH,
          strokeColor: EXCALIDRAW_PALETTE.softSand,
          backgroundColor: EXCALIDRAW_PALETTE.warmPaper,
          strokeWidth: 1,
          roundness: { type: 3 },
          boundElements: [{ id: pillTxtId, type: "text" }],
          customData,
        }),
        makeTextElement({
          id: pillTxtId,
          x: chosenX + 3,
          y: chosenY + 2,
          width: lblW - 6,
          height: lblH - 4,
          text: mWrapped,
          fontSize: 11,
          fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: pillId,
          lineHeight: 1.18,
          customData,
        })
      );
    });

    contentBottomY = plotBottom + 32;
  } else if (sketch.type === "memory_cells") {
    const rawCells =
      sketch.cells && sketch.cells.length > 0
        ? sketch.cells.slice(0, 6)
        : [
            { address: "0x100", value: "10" },
            { address: "0x104", value: "20", highlight: true },
            { address: "0x108", value: "30" },
          ];
    const count = rawCells.length;
    const cellGap = 6;
    const cellW = Math.floor((innerW - cellGap * (count - 1)) / count);
    const cellH = 56;
    const addrY = contentY + 2;
    const cellY = contentY + 22;

    const cellCentersX: number[] = [];
    rawCells.forEach((cell, idx) => {
      const cx = innerX + idx * (cellW + cellGap);
      cellCentersX.push(cx + cellW / 2);

      // Address header
      bodyEls.push(
        makeTextElement({
          id: `${idPrefix}_addr_${idx}`,
          x: cx,
          y: addrY,
          width: cellW,
          height: 16,
          text: sanitizeHandwrittenMath(cell.address).slice(0, 14),
          fontSize: 11,
          fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
          strokeColor: cell.highlight
            ? EXCALIDRAW_PALETTE.coral
            : EXCALIDRAW_PALETTE.mutedInk,
          textAlign: "center",
          verticalAlign: "top",
          customData,
        })
      );

      // Cell box + value
      const boxId = `${idPrefix}_cell_${idx}`;
      const txtId = `${idPrefix}_val_${idx}`;
      const valText = wrapText(
        sanitizeHandwrittenMath(cell.value),
        Math.max(6, Math.floor((cellW - 10) / 8.5))
      );
      bodyEls.push(
        makeBaseElement({
          id: boxId,
          type: "rectangle",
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
          strokeWidth: cell.highlight ? 2.4 : 1.8,
          roughness: 1.1,
          roundness: { type: 3 },
          boundElements: [{ id: txtId, type: "text" }],
          customData,
        }),
        makeTextElement({
          id: txtId,
          x: cx + 4,
          y: cellY + 10,
          width: cellW - 8,
          height: cellH - 20,
          text: valText,
          fontSize: 13,
          fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: boxId,
          customData,
        })
      );
    });

    contentBottomY = cellY + cellH + 14;

    // Optional curved pointer arc between cells
    if (sketch.pointer) {
      const fromIdx = Math.max(
        0,
        Math.min(count - 1, Math.round(sketch.pointer.fromIndex))
      );
      const toIdx = Math.max(
        0,
        Math.min(count - 1, Math.round(sketch.pointer.toIndex))
      );
      const startX = cellCentersX[fromIdx];
      const endX = cellCentersX[toIdx];
      const arcStartY = cellY + cellH + 4;
      const arcDepthY = arcStartY + 38;
      const midX = (startX + endX) / 2;

      bodyEls.push(
        makeSimpleArrowElement({
          id: `${idPrefix}_ptr_arc`,
          x: startX,
          y: arcStartY,
          points:
            fromIdx === toIdx
              ? [
                  [0, 0],
                  [24, 34],
                  [4, 4],
                ]
              : [
                  [0, 0],
                  [midX - startX, arcDepthY - arcStartY],
                  [endX - startX, 2],
                ],
          strokeColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 2.3,
          customData,
        })
      );

      if (sketch.pointer.label) {
        const pLbl = sanitizeHandwrittenMath(sketch.pointer.label);
        const pMeasured = measureTextBlock(
          pLbl,
          12,
          EXCALIDRAW_FONT_FAMILY.VIRGIL,
          1.2
        );
        const pW = Math.min(innerW - 20, Math.max(96, pMeasured.width + 12));
        const pX = Math.max(
          innerX + 4,
          Math.min(innerX + innerW - pW - 4, Math.round(midX - pW / 2))
        );
        bodyEls.push(
          makeTextElement({
            id: `${idPrefix}_ptr_lbl`,
            x: pX,
            y: arcDepthY + 4,
            width: pW,
            height: Math.max(18, pMeasured.height),
            text: pLbl,
            fontSize: 12,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.coral,
            textAlign: "center",
            verticalAlign: "top",
            customData,
          })
        );
        contentBottomY = arcDepthY + Math.max(18, pMeasured.height) + 10;
      } else {
        contentBottomY = arcDepthY + 14;
      }
    }
  } else if (sketch.type === "layered_stack") {
    const colorCycle: ExcalidrawNodeColor[] = [
      "coral",
      "butter",
      "mint",
      "lavender",
      "ochre",
      "rose",
    ];
    const layers =
      sketch.layers && sketch.layers.length > 0
        ? sketch.layers.slice(0, 6)
        : [
            { name: "Top Layer", detail: "User-facing interface" },
            { name: "Middle Layer", detail: "Core processing logic" },
            { name: "Bottom Layer", detail: "Hardware / foundation" },
          ];
    const hasDirArrow = Boolean(sketch.direction);
    const layerW = hasDirArrow ? innerW - 46 : innerW;
    let curY = contentY + 2;
    const firstLayerY = curY;

    layers.forEach((layer, idx) => {
      const style = resolveNodeStyle(
        "step",
        layer.color ?? colorCycle[idx % colorCycle.length]
      );
      const nameClean = sanitizeHandwrittenMath(layer.name);
      const detailClean = layer.detail
        ? sanitizeHandwrittenMath(layer.detail)
        : "";
      const fullTxt = detailClean
        ? `${wrapText(nameClean, 44)}\n${wrapText(detailClean, 54)}`
        : wrapText(nameClean, 46);
      const measured = measureTextBlock(
        fullTxt,
        13,
        EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
        1.22
      );
      const layerH = Math.max(38, measured.height + 14);
      const boxId = `${idPrefix}_layer_${idx}`;
      const txtId = `${idPrefix}_layer_txt_${idx}`;

      bodyEls.push(
        makeBaseElement({
          id: boxId,
          type: "rectangle",
          x: innerX,
          y: curY,
          width: layerW,
          height: layerH,
          strokeColor: style.stroke,
          backgroundColor: style.bg,
          strokeWidth: 1.8,
          roughness: 1.1,
          roundness: { type: 3 },
          boundElements: [{ id: txtId, type: "text" }],
          customData,
        }),
        makeTextElement({
          id: txtId,
          x: innerX + 12,
          y: curY + Math.max(4, (layerH - measured.height) / 2),
          width: layerW - 24,
          height: measured.height,
          text: fullTxt,
          fontSize: 13,
          fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: boxId,
          lineHeight: 1.22,
          customData,
        })
      );

      curY += layerH + 8;
    });

    const lastLayerBottom = curY - 8;
    if (hasDirArrow && lastLayerBottom > firstLayerY + 24) {
      const arrowX = innerX + layerW + 24;
      const isUp = sketch.direction === "up";
      const isBoth = sketch.direction === "both";
      bodyEls.push(
        makeSimpleArrowElement({
          id: `${idPrefix}_stack_dir`,
          x: arrowX,
          y: isUp ? lastLayerBottom - 6 : firstLayerY + 6,
          points: [
            [0, 0],
            [0, isUp ? -(lastLayerBottom - firstLayerY - 12) : lastLayerBottom - firstLayerY - 12],
          ],
          strokeColor: EXCALIDRAW_PALETTE.coral,
          strokeWidth: 2.2,
          startArrowhead: isBoth ? "arrow" : null,
          endArrowhead: "arrow",
          customData,
        })
      );
    }

    contentBottomY = lastLayerBottom + 10;
  } else if (sketch.type === "mini_table") {
    const headers =
      sketch.headers && sketch.headers.length > 0
        ? sketch.headers.slice(0, 4)
        : ["Concept", "How It Works"];
    const colCount = headers.length;
    const rawRows =
      sketch.rows && sketch.rows.length > 0 ? sketch.rows.slice(0, 5) : [];
    // Blank out placeholder junk from legacy plans ("Item A", "Key behavior",
    // lone dashes) instead of inking it — a headers-only table beats a lying one.
    const rows = rawRows.map((row) =>
      row.map((cell) => {
        const clean = sanitizeHandwrittenMath(cell ?? "").trim();
        if (!clean) return "";
        if (/^(item [a-z0-9]|key (behavior|behaviour|concept|point|idea)|lorem.*|tbd|todo|[—–-]|\.\.\.)$/i.test(clean)) return "";
        return cell;
      })
    );
    const colW = Math.floor(innerW / colCount);
    const maxCellChars = Math.max(9, Math.floor((colW - 14) / 7.8));

    let curY = contentY + 2;

    // Header row
    const wrappedHeaders = headers.map((h) =>
      wrapText(sanitizeHandwrittenMath(h), maxCellChars)
    );
    const hdrH = Math.max(
      30,
      ...wrappedHeaders.map(
        (wh) => measureTextBlock(wh, 12, EXCALIDRAW_FONT_FAMILY.NUNITO, 1.2).height + 10
      )
    );
    wrappedHeaders.forEach((wh, cIdx) => {
      const cx = innerX + cIdx * colW;
      const boxId = `${idPrefix}_th_${cIdx}`;
      const txtId = `${idPrefix}_th_txt_${cIdx}`;
      bodyEls.push(
        makeBaseElement({
          id: boxId,
          type: "rectangle",
          x: cx,
          y: curY,
          width: colW,
          height: hdrH,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
          strokeWidth: 1.5,
          roughness: 0.7,
          boundElements: [{ id: txtId, type: "text" }],
          customData,
        }),
        makeTextElement({
          id: txtId,
          x: cx + 5,
          y: curY + 4,
          width: colW - 10,
          height: hdrH - 8,
          text: wh,
          fontSize: 12,
          fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: boxId,
          lineHeight: 1.2,
          customData,
        })
      );
    });
    curY += hdrH;

    // Data rows
    rows.forEach((row, rIdx) => {
      const paddedCells = Array.from({ length: colCount }, (_, cIdx) =>
        wrapText(sanitizeHandwrittenMath(row[cIdx] ?? ""), maxCellChars)
      );
      const rowH = Math.max(
        28,
        ...paddedCells.map(
          (txt) =>
            measureTextBlock(txt, 12, EXCALIDRAW_FONT_FAMILY.VIRGIL, 1.22)
              .height + 10
        )
      );
      const rowBg =
        rIdx % 2 === 0 ? EXCALIDRAW_PALETTE.cream : EXCALIDRAW_PALETTE.warmPaper;

      paddedCells.forEach((txt, cIdx) => {
        const cx = innerX + cIdx * colW;
        const boxId = `${idPrefix}_td_${rIdx}_${cIdx}`;
        const txtId = `${idPrefix}_td_txt_${rIdx}_${cIdx}`;
        bodyEls.push(
          makeBaseElement({
            id: boxId,
            type: "rectangle",
            x: cx,
            y: curY,
            width: colW,
            height: rowH,
            strokeColor: EXCALIDRAW_PALETTE.softSand,
            backgroundColor: rowBg,
            strokeWidth: 1.2,
            roughness: 0.5,
            boundElements: [{ id: txtId, type: "text" }],
            customData,
          }),
          makeTextElement({
            id: txtId,
            x: cx + 5,
            y: curY + 4,
            width: colW - 10,
            height: rowH - 8,
            text: txt,
            fontSize: 12,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            textAlign: cIdx === 0 ? "left" : "center",
            verticalAlign: "middle",
            containerId: boxId,
            lineHeight: 1.22,
            customData,
          })
        );
      });

      curY += rowH;
    });

    contentBottomY = curY + 10;
  } else if (sketch.type === "cycle_loop") {
    const stages =
      sketch.stages && sketch.stages.length >= 2
        ? sketch.stages.slice(0, 5)
        : [
            { label: "1. Input" },
            { label: "2. Process" },
            { label: "3. Output" },
            { label: "4. Feedback" },
          ];
    const n = stages.length;
    const colorCycle: ExcalidrawNodeColor[] = [
      "coral",
      "butter",
      "mint",
      "lavender",
      "ochre",
    ];
    const boxW = 132;
    const boxH = 44;
    const centerX = innerX + innerW / 2;
    const centerY = contentY + 114;
    const rx = Math.min(170, innerW / 2 - boxW / 2 - 10);
    const ry = 76;

    const placedStages = stages.map((st, idx) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / n;
      const cx = centerX + rx * Math.cos(angle);
      const cy = centerY + ry * Math.sin(angle);
      return {
        st,
        idx,
        x: Math.round(cx - boxW / 2),
        y: Math.round(cy - boxH / 2),
        cx,
        cy,
        angle,
      };
    });

    for (const ps of placedStages) {
      const style = resolveNodeStyle(
        "step",
        colorCycle[ps.idx % colorCycle.length]
      );
      const boxId = `${idPrefix}_cyc_${ps.idx}`;
      const txtId = `${idPrefix}_cyc_txt_${ps.idx}`;
      const wrapped = wrapText(sanitizeHandwrittenMath(ps.st.label), 16);
      bodyEls.push(
        makeBaseElement({
          id: boxId,
          type: "rectangle",
          x: ps.x,
          y: ps.y,
          width: boxW,
          height: boxH,
          strokeColor: style.stroke,
          backgroundColor: style.bg,
          strokeWidth: 1.8,
          roughness: 1.1,
          roundness: { type: 3 },
          boundElements: [{ id: txtId, type: "text" }],
          customData,
        }),
        makeTextElement({
          id: txtId,
          x: ps.x + 6,
          y: ps.y + 5,
          width: boxW - 12,
          height: boxH - 10,
          text: wrapped,
          fontSize: 12,
          fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: boxId,
          lineHeight: 1.18,
          customData,
        })
      );
    }

    // Clockwise curved arrows between adjacent stages
    for (let i = 0; i < n; i++) {
      const a = placedStages[i];
      const b = placedStages[(i + 1) % n];
      const dx = b.cx - a.cx;
      const dy = b.cy - a.cy;
      const startPt = perimeterPoint(
        { x: a.x, y: a.y, width: boxW, height: boxH },
        "rectangle",
        dx,
        dy,
        5
      );
      const endPt = perimeterPoint(
        { x: b.x, y: b.y, width: boxW, height: boxH },
        "rectangle",
        -dx,
        -dy,
        5
      );
      const midX = (startPt.x + endPt.x) / 2;
      const midY = (startPt.y + endPt.y) / 2;
      // Bow gently outward away from cycle center
      const outDx = midX - centerX;
      const outDy = midY - centerY;
      const outLen = Math.max(1, Math.hypot(outDx, outDy));
      const ctrlX = midX + (outDx / outLen) * 18;
      const ctrlY = midY + (outDy / outLen) * 18;

      bodyEls.push(
        makeSimpleArrowElement({
          id: `${idPrefix}_cyc_arr_${i}`,
          x: startPt.x,
          y: startPt.y,
          points: [
            [0, 0],
            [ctrlX - startPt.x, ctrlY - startPt.y],
            [endPt.x - startPt.x, endPt.y - startPt.y],
          ],
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          strokeWidth: 1.9,
          customData,
        })
      );

      if (a.st.arrowLabel) {
        const lbl = sanitizeHandwrittenMath(a.st.arrowLabel).slice(0, 14);
        const lW = 74;
        const lX = Math.max(
          innerX,
          Math.min(innerX + innerW - lW, Math.round(ctrlX - lW / 2))
        );
        const lY = Math.round(ctrlY - 9);
        bodyEls.push(
          makeTextElement({
            id: `${idPrefix}_cyc_albl_${i}`,
            x: lX,
            y: lY,
            width: lW,
            height: 16,
            text: lbl,
            fontSize: 10,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.coral,
            textAlign: "center",
            verticalAlign: "middle",
            customData,
          })
        );
      }
    }

    contentBottomY = centerY + ry + boxH / 2 + 16;
  } else if (sketch.type === "tree_diagram") {
    const rootText = wrapText(
      sanitizeHandwrittenMath(sketch.root || sketch.title || "Root"),
      26
    );
    const branches =
      sketch.branches && sketch.branches.length > 0
        ? sketch.branches.slice(0, 4)
        : [
            { label: "Branch A", leaf: "Detail A" },
            { label: "Branch B", leaf: "Detail B" },
          ];
    const rootW = 228;
    const rootH = 44;
    const rootX = Math.round(innerX + (innerW - rootW) / 2);
    const rootY = contentY + 4;
    const rootBoxId = `${idPrefix}_root`;
    const rootTxtId = `${idPrefix}_root_txt`;

    bodyEls.push(
      makeBaseElement({
        id: rootBoxId,
        type: "rectangle",
        x: rootX,
        y: rootY,
        width: rootW,
        height: rootH,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
        strokeWidth: 2,
        roughness: 1.1,
        roundness: { type: 3 },
        boundElements: [{ id: rootTxtId, type: "text" }],
        customData,
      }),
      makeTextElement({
        id: rootTxtId,
        x: rootX + 8,
        y: rootY + 6,
        width: rootW - 16,
        height: rootH - 12,
        text: rootText,
        fontSize: 13,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: rootBoxId,
        customData,
      })
    );

    const bCount = branches.length;
    const bGap = 14;
    const bW = Math.min(156, Math.floor((innerW - bGap * (bCount - 1)) / bCount));
    const totalRowW = bCount * bW + (bCount - 1) * bGap;
    const rowStartX = Math.round(innerX + (innerW - totalRowW) / 2);
    const branchY = rootY + rootH + 44;
    const colorCycle: ExcalidrawNodeColor[] = ["mint", "lavender", "coral", "ochre"];

    let maxBranchBottom = branchY + 52;
    branches.forEach((br, idx) => {
      const bx = rowStartX + idx * (bW + bGap);
      const bWrap = wrapText(
        sanitizeHandwrittenMath(br.label),
        Math.max(10, Math.floor((bW - 14) / 7.8))
      );
      const bMeasured = measureTextBlock(
        bWrap,
        12,
        EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
        1.2
      );
      const bH = Math.max(40, bMeasured.height + 14);
      const style = resolveNodeStyle("step", colorCycle[idx % colorCycle.length]);
      const bBoxId = `${idPrefix}_br_${idx}`;
      const bTxtId = `${idPrefix}_br_txt_${idx}`;

      bodyEls.push(
        makeSimpleArrowElement({
          id: `${idPrefix}_br_arr_${idx}`,
          x: rootX + rootW / 2,
          y: rootY + rootH + 3,
          points: [
            [0, 0],
            [bx + bW / 2 - (rootX + rootW / 2), branchY - (rootY + rootH) - 6],
          ],
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          strokeWidth: 1.8,
          customData,
        }),
        makeBaseElement({
          id: bBoxId,
          type: "rectangle",
          x: bx,
          y: branchY,
          width: bW,
          height: bH,
          strokeColor: style.stroke,
          backgroundColor: style.bg,
          strokeWidth: 1.8,
          roughness: 1.1,
          roundness: { type: 3 },
          boundElements: [{ id: bTxtId, type: "text" }],
          customData,
        }),
        makeTextElement({
          id: bTxtId,
          x: bx + 6,
          y: branchY + Math.max(4, (bH - bMeasured.height) / 2),
          width: bW - 12,
          height: bMeasured.height,
          text: bWrap,
          fontSize: 12,
          fontFamily: EXCALIDRAW_FONT_FAMILY.EXCALIFONT,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: bBoxId,
          lineHeight: 1.2,
          customData,
        })
      );

      let colBottom = branchY + bH;
      if (br.leaf) {
        const leafWrap = wrapText(
          sanitizeHandwrittenMath(br.leaf),
          Math.max(10, Math.floor((bW - 8) / 7.5))
        );
        const leafMeasured = measureTextBlock(
          leafWrap,
          11,
          EXCALIDRAW_FONT_FAMILY.VIRGIL,
          1.2
        );
        const leafY = colBottom + 20;
        bodyEls.push(
          makeLineElement({
            id: `${idPrefix}_leaf_stem_${idx}`,
            x: bx + bW / 2,
            y: colBottom + 2,
            points: [
              [0, 0],
              [0, 14],
            ],
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            strokeWidth: 1.4,
            strokeStyle: "dashed",
            customData,
          }),
          makeTextElement({
            id: `${idPrefix}_leaf_txt_${idx}`,
            x: bx + 2,
            y: leafY,
            width: bW - 4,
            height: leafMeasured.height,
            text: leafWrap,
            fontSize: 11,
            fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
            strokeColor: EXCALIDRAW_PALETTE.mutedInk,
            textAlign: "center",
            verticalAlign: "top",
            lineHeight: 1.2,
            customData,
          })
        );
        colBottom = leafY + leafMeasured.height;
      }
      maxBranchBottom = Math.max(maxBranchBottom, colBottom);
    });

    contentBottomY = maxBranchBottom + 12;
  } else if (sketch.type === "signal_timeline") {
    const leftActor = sanitizeHandwrittenMath(sketch.leftActor || "Sender");
    const rightActor = sanitizeHandwrittenMath(sketch.rightActor || "Receiver");
    const events =
      sketch.events && sketch.events.length > 0
        ? sketch.events.slice(0, 6)
        : [
            { from: "left" as const, label: "1. Request" },
            { from: "right" as const, label: "2. Response" },
          ];
    const actorW = 136;
    const actorH = 34;
    const leftBoxX = innerX + 8;
    const rightBoxX = innerX + innerW - actorW - 8;
    const leftLineX = Math.round(leftBoxX + actorW / 2);
    const rightLineX = Math.round(rightBoxX + actorW / 2);
    const actorY = contentY + 2;

    const lBoxId = `${idPrefix}_act_l`;
    const lTxtId = `${idPrefix}_act_l_txt`;
    const rBoxId = `${idPrefix}_act_r`;
    const rTxtId = `${idPrefix}_act_r_txt`;

    bodyEls.push(
      makeBaseElement({
        id: lBoxId,
        type: "rectangle",
        x: leftBoxX,
        y: actorY,
        width: actorW,
        height: actorH,
        strokeColor: EXCALIDRAW_PALETTE.coral,
        backgroundColor: EXCALIDRAW_PALETTE.coralSoft,
        strokeWidth: 1.8,
        roundness: { type: 3 },
        boundElements: [{ id: lTxtId, type: "text" }],
        customData,
      }),
      makeTextElement({
        id: lTxtId,
        x: leftBoxX + 6,
        y: actorY + 6,
        width: actorW - 12,
        height: actorH - 12,
        text: leftActor.slice(0, 18),
        fontSize: 12,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: lBoxId,
        customData,
      }),
      makeBaseElement({
        id: rBoxId,
        type: "rectangle",
        x: rightBoxX,
        y: actorY,
        width: actorW,
        height: actorH,
        strokeColor: "#4A8B3B",
        backgroundColor: EXCALIDRAW_PALETTE.mintSoft,
        strokeWidth: 1.8,
        roundness: { type: 3 },
        boundElements: [{ id: rTxtId, type: "text" }],
        customData,
      }),
      makeTextElement({
        id: rTxtId,
        x: rightBoxX + 6,
        y: actorY + 6,
        width: actorW - 12,
        height: actorH - 12,
        text: rightActor.slice(0, 18),
        fontSize: 12,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: rBoxId,
        customData,
      })
    );

    const rowH = 42;
    const firstArrowY = actorY + actorH + 34;
    const lifelineEndY = firstArrowY + (events.length - 1) * rowH + 18;

    // Lifelines
    bodyEls.push(
      makeLineElement({
        id: `${idPrefix}_life_l`,
        x: leftLineX,
        y: actorY + actorH + 2,
        points: [
          [0, 0],
          [0, lifelineEndY - (actorY + actorH + 2)],
        ],
        strokeColor: EXCALIDRAW_PALETTE.mutedInk,
        strokeWidth: 1.5,
        strokeStyle: "dashed",
        customData,
      }),
      makeLineElement({
        id: `${idPrefix}_life_r`,
        x: rightLineX,
        y: actorY + actorH + 2,
        points: [
          [0, 0],
          [0, lifelineEndY - (actorY + actorH + 2)],
        ],
        strokeColor: EXCALIDRAW_PALETTE.mutedInk,
        strokeWidth: 1.5,
        strokeStyle: "dashed",
        customData,
      })
    );

    // Event arrows + labels
    const spanW = Math.max(80, rightLineX - leftLineX - 16);
    events.forEach((ev, idx) => {
      const ay = firstArrowY + idx * rowH;
      const isLeftToRight = ev.from === "left";
      const strokeColor = isLeftToRight
        ? EXCALIDRAW_PALETTE.coral
        : "#2E6F40";

      bodyEls.push(
        makeSimpleArrowElement({
          id: `${idPrefix}_ev_arr_${idx}`,
          x: isLeftToRight ? leftLineX + 6 : rightLineX - 6,
          y: ay,
          points: [
            [0, 0],
            [isLeftToRight ? spanW : -spanW, 0],
          ],
          strokeColor,
          strokeWidth: 2,
          customData,
        }),
        makeTextElement({
          id: `${idPrefix}_ev_lbl_${idx}`,
          x: leftLineX + 12,
          y: ay - 21,
          width: Math.max(80, rightLineX - leftLineX - 24),
          height: 18,
          text: sanitizeHandwrittenMath(ev.label).slice(0, 44),
          fontSize: 12,
          fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "bottom",
          customData,
        })
      );
    });

    contentBottomY = lifelineEndY + 10;
  } else {
    // custom_drawing: freehand normalized 0..100 strokes & collision-safe labels
    const padBoxX = innerX + 4;
    const padBoxY = contentY + 2;
    const padBoxW = innerW - 8;
    const padBoxH = 216;
    const drawPadX = 18;
    const drawPadY = 16;

    bodyEls.push(
      makeBaseElement({
        id: `${idPrefix}_canvas`,
        type: "rectangle",
        x: padBoxX,
        y: padBoxY,
        width: padBoxW,
        height: padBoxH,
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        backgroundColor: EXCALIDRAW_PALETTE.cream,
        strokeWidth: 1.2,
        strokeStyle: "dashed",
        roundness: { type: 3 },
        customData,
      })
    );

    const mapPt = (nx: number, ny: number): [number, number] => [
      Math.round(
        padBoxX +
          drawPadX +
          (Math.max(0, Math.min(100, nx)) / 100) * (padBoxW - drawPadX * 2)
      ),
      Math.round(
        padBoxY +
          drawPadY +
          (Math.max(0, Math.min(100, ny)) / 100) * (padBoxH - drawPadY * 2)
      ),
    ];

    const strokes = (sketch.strokes ?? []).slice(0, 14);
    strokes.forEach((st, idx) => {
      if (!st.points || st.points.length < 2) return;
      const mapped = st.points.map(([nx, ny]) => mapPt(nx, ny));
      if (st.closed && mapped.length >= 3) {
        mapped.push(mapped[0]);
      }
      bodyEls.push(
        makeFreedrawElement({
          id: `${idPrefix}_stroke_${idx}`,
          x: 0,
          y: 0,
          points: mapped,
          strokeColor: resolvePencilStrokeColor(st.color ?? "ink"),
          strokeWidth: 2.5,
          customData,
        })
      );
    });

    const placedCustomLabels: BoardBounds[] = [];
    const labels = (sketch.labels ?? []).slice(0, 10);
    labels.forEach((lbl, idx) => {
      const [lx, ly] = mapPt(lbl.x, lbl.y);
      const wrapped = wrapText(sanitizeHandwrittenMath(lbl.text), 22);
      const measured = measureTextBlock(
        wrapped,
        12,
        EXCALIDRAW_FONT_FAMILY.VIRGIL,
        1.18
      );
      const lW = Math.min(padBoxW - 24, Math.max(54, measured.width + 4));
      const lH = Math.max(18, measured.height + 2);
      const clampedX = Math.max(
        padBoxX + 8,
        Math.min(padBoxX + padBoxW - lW - 8, Math.round(lx - lW / 2))
      );
      let clampedY = Math.max(
        padBoxY + 6,
        Math.min(padBoxY + padBoxH - lH - 6, Math.round(ly - lH / 2))
      );
      // Avoid overlapping sibling labels inside custom_drawing
      for (let attempt = 0; attempt < 5; attempt++) {
        const cand: BoardBounds = {
          x: clampedX,
          y: clampedY,
          width: lW,
          height: lH,
        };
        if (!placedCustomLabels.some((b) => rectsOverlap(cand, b, 3))) break;
        clampedY = Math.min(
          padBoxY + padBoxH - lH - 6,
          clampedY + lH + 5
        );
      }
      placedCustomLabels.push({
        x: clampedX,
        y: clampedY,
        width: lW,
        height: lH,
      });

      bodyEls.push(
        makeTextElement({
          id: `${idPrefix}_clbl_${idx}`,
          x: clampedX,
          y: clampedY,
          width: lW,
          height: lH,
          text: wrapped,
          fontSize: 12,
          fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
          strokeColor: resolvePencilStrokeColor(lbl.color ?? "ink"),
          textAlign: "center",
          verticalAlign: "top",
          lineHeight: 1.18,
          customData,
        })
      );
    });

    contentBottomY = padBoxY + padBoxH + 10;
  }

  const totalH = Math.max(150, contentBottomY - y + 8);
  const frameBox = makeBaseElement({
    id: `${idPrefix}_frame`,
    type: "rectangle",
    x,
    y,
    width,
    height: totalH,
    strokeColor: EXCALIDRAW_PALETTE.softSand,
    backgroundColor: EXCALIDRAW_PALETTE.warmPaper,
    strokeWidth: 1.6,
    roughness: 0.9,
    roundness: { type: 3 },
    customData,
  });
  const titleEl = makeTextElement({
    id: `${idPrefix}_title`,
    x: innerX,
    y: y + 10,
    width: innerW,
    height: Math.max(20, titleMeasured.height),
    text: titleWrapped,
    fontSize: 13,
    fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
    strokeColor: EXCALIDRAW_PALETTE.coral,
    textAlign: "left",
    verticalAlign: "top",
    lineHeight: 1.22,
    customData,
  });

  return {
    elements: [frameBox, titleEl, ...bodyEls],
    bounds: { x, y, width, height: totalH },
  };
}

/**
 * Renders a full-width, step-by-step Worked Example notebook solution card
 * (`Given` -> numbered `Work` + plain-English `Why` -> `Final Answer` + coral flourish)
 * directly inside the step band so students see HOW to solve exam/homework problems.
 */
function emitWorkedExampleElements(params: {
  idPrefix: string;
  example: ExcalidrawWorkedExampleSpec;
  x: number;
  y: number;
  width: number;
  topicNumber: number;
  stepId: string;
}): { elements: CompiledExcalidrawElement[]; bounds: BoardBounds } {
  const { idPrefix, example, x, y, width, topicNumber, stepId } = params;
  const customData: ExcalidrawCustomData = {
    source: "ai_plan",
    topicNumber,
    stepId,
    role: "worked_example",
  };

  const padX = 24;
  const innerX = x + padX;
  const innerW = width - padX * 2;
  const bodyEls: CompiledExcalidrawElement[] = [];

  let cursorY = y + 18;

  // 1. Header pill badge + Problem Title
  const badgeW = 152;
  const badgeH = 26;
  const badgeId = `${idPrefix}_badge`;
  const badgeTxtId = `${idPrefix}_badge_txt`;
  const titleText = wrapText(
    sanitizeHandwrittenMath(example.problemTitle),
    74
  );
  const titleMeasured = measureTextBlock(
    titleText,
    16,
    EXCALIDRAW_FONT_FAMILY.NUNITO,
    1.24
  );

  bodyEls.push(
    makeBaseElement({
      id: badgeId,
      type: "rectangle",
      x: innerX,
      y: cursorY,
      width: badgeW,
      height: badgeH,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      backgroundColor: EXCALIDRAW_PALETTE.coral,
      strokeWidth: 1.5,
      roundness: { type: 3 },
      boundElements: [{ id: badgeTxtId, type: "text" }],
      customData,
    }),
    makeTextElement({
      id: badgeTxtId,
      x: innerX + 6,
      y: cursorY + 4,
      width: badgeW - 12,
      height: 18,
      text: "✎ WORKED EXAMPLE",
      fontSize: 11,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.cream,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: badgeId,
      customData,
    }),
    makeTextElement({
      id: `${idPrefix}_problem_title`,
      x: innerX + badgeW + 14,
      y: cursorY + 1,
      width: innerW - badgeW - 14,
      height: titleMeasured.height,
      text: titleText,
      fontSize: 16,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1.24,
      customData,
    })
  );
  cursorY += Math.max(badgeH, titleMeasured.height) + 14;

  // 2. "Given:" problem statement strip
  const givenText = wrapText(
    `Given: ${sanitizeHandwrittenMath(example.given)}`,
    98
  );
  const givenMeasured = measureTextBlock(
    givenText,
    14,
    EXCALIDRAW_FONT_FAMILY.NUNITO,
    1.28
  );
  const givenH = Math.max(36, givenMeasured.height + 16);
  const givenBoxId = `${idPrefix}_given_box`;
  const givenTxtId = `${idPrefix}_given_txt`;

  bodyEls.push(
    makeBaseElement({
      id: givenBoxId,
      type: "rectangle",
      x: innerX,
      y: cursorY,
      width: innerW,
      height: givenH,
      strokeColor: EXCALIDRAW_PALETTE.butter,
      backgroundColor: EXCALIDRAW_PALETTE.butterSoft,
      strokeWidth: 1.6,
      roundness: { type: 3 },
      boundElements: [{ id: givenTxtId, type: "text" }],
      customData,
    }),
    makeTextElement({
      id: givenTxtId,
      x: innerX + 14,
      y: cursorY + Math.max(6, (givenH - givenMeasured.height) / 2),
      width: innerW - 28,
      height: givenMeasured.height,
      text: givenText,
      fontSize: 14,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "middle",
      containerId: givenBoxId,
      lineHeight: 1.28,
      customData,
    })
  );
  cursorY += givenH + 14;

  // 3. Column labels (Step Calculation | Plain-English Reasoning)
  const leftColW = Math.round(innerW * 0.52);
  const colGap = 24;
  const rightColX = innerX + leftColW + colGap;
  const rightColW = innerW - leftColW - colGap;

  bodyEls.push(
    makeTextElement({
      id: `${idPrefix}_col_work`,
      x: innerX + 36,
      y: cursorY,
      width: leftColW - 36,
      height: 16,
      text: "STEP-BY-STEP CALCULATION / TRACE",
      fontSize: 10,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.mutedInk,
      textAlign: "left",
      verticalAlign: "top",
      customData,
    }),
    makeTextElement({
      id: `${idPrefix}_col_why`,
      x: rightColX,
      y: cursorY,
      width: rightColW,
      height: 16,
      text: "WHY WE DO THIS (SIMPLE ENGLISH)",
      fontSize: 10,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.coral,
      textAlign: "left",
      verticalAlign: "top",
      customData,
    })
  );
  cursorY += 20;

  // 4. Numbered Solution Steps
  const steps = (example.steps ?? []).slice(0, 5);
  steps.forEach((st, idx) => {
    const stepNum = idx + 1;
    const labelText = wrapText(sanitizeHandwrittenMath(st.stepLabel), 52);
    const labelMeasured = measureTextBlock(
      labelText,
      13,
      EXCALIDRAW_FONT_FAMILY.NUNITO,
      1.22
    );

    const workText = wrapText(sanitizeHandwrittenMath(st.work), 46);
    const workMeasured = measureTextBlock(
      workText,
      13,
      EXCALIDRAW_FONT_FAMILY.CASCADIA,
      1.3
    );
    const workBoxH = Math.max(36, workMeasured.height + 16);

    const whyText = wrapText(`→ ${sanitizeHandwrittenMath(st.why)}`, 46);
    const whyMeasured = measureTextBlock(
      whyText,
      14,
      EXCALIDRAW_FONT_FAMILY.VIRGIL,
      1.3
    );

    // Step circle chip + bold step title
    const chipId = `${idPrefix}_s${stepNum}_chip`;
    const chipTxtId = `${idPrefix}_s${stepNum}_chip_txt`;
    bodyEls.push(
      makeBaseElement({
        id: chipId,
        type: "ellipse",
        x: innerX,
        y: cursorY,
        width: 24,
        height: 24,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        backgroundColor: EXCALIDRAW_PALETTE.coralSoft,
        strokeWidth: 1.5,
        roundness: { type: 2 },
        boundElements: [{ id: chipTxtId, type: "text" }],
        customData,
      }),
      makeTextElement({
        id: chipTxtId,
        x: innerX + 2,
        y: cursorY + 3,
        width: 20,
        height: 18,
        text: String(stepNum),
        fontSize: 12,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.coral,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: chipId,
        customData,
      }),
      makeTextElement({
        id: `${idPrefix}_s${stepNum}_lbl`,
        x: innerX + 34,
        y: cursorY + 2,
        width: leftColW - 34,
        height: labelMeasured.height,
        text: labelText,
        fontSize: 13,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.22,
        customData,
      })
    );

    const workBoxY = cursorY + Math.max(24, labelMeasured.height) + 6;
    const workBoxId = `${idPrefix}_s${stepNum}_work`;
    const workTxtId = `${idPrefix}_s${stepNum}_work_txt`;
    bodyEls.push(
      makeBaseElement({
        id: workBoxId,
        type: "rectangle",
        x: innerX + 34,
        y: workBoxY,
        width: leftColW - 34,
        height: workBoxH,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        backgroundColor: EXCALIDRAW_PALETTE.chalkboard,
        strokeWidth: 1.5,
        roughness: 0.8,
        roundness: { type: 3 },
        boundElements: [{ id: workTxtId, type: "text" }],
        customData,
      }),
      makeTextElement({
        id: workTxtId,
        x: innerX + 46,
        y: workBoxY + Math.max(6, (workBoxH - workMeasured.height) / 2),
        width: leftColW - 58,
        height: workMeasured.height,
        text: workText,
        fontSize: 13,
        fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
        strokeColor: EXCALIDRAW_PALETTE.chalkText,
        textAlign: "left",
        verticalAlign: "middle",
        containerId: workBoxId,
        lineHeight: 1.3,
        customData,
      }),
      makeTextElement({
        id: `${idPrefix}_s${stepNum}_why`,
        x: rightColX,
        y: workBoxY + 2,
        width: rightColW,
        height: whyMeasured.height,
        text: whyText,
        fontSize: 14,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.3,
        customData,
      })
    );

    const rowBottomY = Math.max(workBoxY + workBoxH, workBoxY + 2 + whyMeasured.height);
    cursorY = rowBottomY + 12;

    if (idx < steps.length - 1) {
      const divLine = makeLineElement({
        id: `${idPrefix}_s${stepNum}_div`,
        x: innerX + 34,
        y: cursorY - 5,
        points: [
          [0, 0],
          [innerW - 34, 0],
        ],
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 1,
        strokeStyle: "dashed",
        customData,
      });
      divLine.opacity = 65;
      bodyEls.push(divLine);
      cursorY += 4;
    }
  });

  // 5. Final Answer Mint Strip + Hand-Drawn Coral Pencil Underline
  const ansText = wrapText(
    `✓ Final Answer: ${sanitizeHandwrittenMath(example.finalAnswer)}`,
    92
  );
  const ansMeasured = measureTextBlock(
    ansText,
    15,
    EXCALIDRAW_FONT_FAMILY.NUNITO,
    1.28
  );
  const ansH = Math.max(42, ansMeasured.height + 18);
  const ansBoxId = `${idPrefix}_ans_box`;
  const ansTxtId = `${idPrefix}_ans_txt`;
  const flourishSpan = Math.min(innerW - 48, Math.max(140, ansMeasured.width));

  bodyEls.push(
    makeBaseElement({
      id: ansBoxId,
      type: "rectangle",
      x: innerX,
      y: cursorY + 4,
      width: innerW,
      height: ansH,
      strokeColor: "#4A8B3B",
      backgroundColor: EXCALIDRAW_PALETTE.mintSoft,
      strokeWidth: 2,
      roundness: { type: 3 },
      boundElements: [{ id: ansTxtId, type: "text" }],
      customData,
    }),
    makeTextElement({
      id: ansTxtId,
      x: innerX + 16,
      y: cursorY + 4 + Math.max(6, (ansH - ansMeasured.height) / 2),
      width: innerW - 32,
      height: ansMeasured.height,
      text: ansText,
      fontSize: 15,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "middle",
      containerId: ansBoxId,
      lineHeight: 1.28,
      customData,
    }),
    makeFreedrawElement({
      id: `${idPrefix}_ans_pen`,
      x: innerX + 16,
      y: cursorY + 4 + ansH + 4,
      points: [
        [0, 1],
        [flourishSpan * 0.25, -1.5],
        [flourishSpan * 0.5, 1.5],
        [flourishSpan * 0.75, -1],
        [flourishSpan, 1],
      ],
      strokeColor: EXCALIDRAW_PALETTE.coral,
      strokeWidth: 2.4,
      opacity: 85,
      customData,
    })
  );

  const totalH = cursorY + 4 + ansH + 22 - y;
  const outerCard = makeBaseElement({
    id: `${idPrefix}_card`,
    type: "rectangle",
    x,
    y,
    width,
    height: totalH,
    strokeColor: EXCALIDRAW_PALETTE.charcoal,
    backgroundColor: EXCALIDRAW_PALETTE.cream,
    strokeWidth: 1.8,
    roughness: 0.9,
    roundness: { type: 3 },
    customData,
  });

  return {
    elements: [outerCard, ...bodyEls],
    bounds: { x, y, width, height: totalH },
  };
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
      ? 36
      : spec.kind === "hero"
        ? 26
        : spec.kind === "decision"
          ? 20
          : 25;

  const wrappedLabel = wrapText(sanitizeHandwrittenMath(spec.label), labelWrapChars);
  const wrappedSub = spec.sublabel
    ? wrapText(sanitizeHandwrittenMath(spec.sublabel), labelWrapChars + 6)
    : "";
  const displayText = wrappedSub
    ? `${wrappedLabel}\n${wrappedSub}`
    : wrappedLabel;

  const measured = measureTextBlock(
    displayText,
    style.fontSize,
    style.fontFamily,
    1.28
  );

  if (style.shapeType === "none") {
    // Free-floating handwritten annotation: no heavy container
    const width = Math.min(maxBoxWidth, Math.max(160, measured.width + 18));
    const height = Math.max(48, measured.height + 14);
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
      Math.max(228, Math.ceil(measured.width * 1.52) + 42)
    );
    const height = Math.max(126, Math.ceil(measured.height * 1.58) + 38);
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

  const padX = spec.kind === "formula_dark" ? 56 : 46;
  const padY = spec.kind === "hero" ? 38 : 32;
  const minW =
    spec.kind === "hero"
      ? 248
      : spec.kind === "formula_dark"
        ? 300
        : 210;
  const minH =
    spec.kind === "hero"
      ? 96
      : spec.kind === "formula_dark"
        ? 92
        : 84;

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
  // Uses visual outer footprints (including top doodle headroom + bottom underline space)
  // to guarantee ZERO overlaps and >= gapX horizontal OR >= gapY vertical clearance
  // while keeping every node strictly inside [innerLeft, innerRight].
  const maxPasses = 56;
  for (let pass = 0; pass < maxPasses; pass++) {
    let moved = false;

    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];

        const aTop = a.y - (a.spec.doodle ? 38 : 6);
        const aBot = a.y + a.height + 16;
        const bTop = b.y - (b.spec.doodle ? 38 : 6);
        const bBot = b.y + b.height + 16;

        const overlapX =
          Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(aBot, bBot) - Math.max(aTop, bTop);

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

/**
 * Lays out a single Step Band's visual nodes cleanly inside the Left Sketch Lane
 * (`[sketchLeft .. sketchRight]`) with doodle headroom + AABB zero-overlap repulsion.
 */
function placeStepBandNodes(params: {
  measuredNodes: MeasuredNode[];
  sketchLeft: number;
  sketchRight: number;
  startY: number;
}): PlacedNode[] {
  const { measuredNodes, sketchLeft, sketchRight, startY } = params;
  const n = measuredNodes.length;
  if (n === 0) return [];

  const laneW = sketchRight - sketchLeft;
  const gapX = 56;
  const gapY = 82;

  const coords = new Map<string, { x: number; y: number }>();

  if (n === 1) {
    const nd = measuredNodes[0];
    coords.set(nd.spec.id, {
      x: sketchLeft + Math.max(0, (laneW - nd.width) / 2),
      y: startY,
    });
  } else if (n === 2) {
    const [a, b] = measuredNodes;
    if (a.width + b.width + gapX <= laneW) {
      const row = layoutRowCentered([a, b], sketchLeft, laneW, startY, gapX);
      for (const item of row) {
        coords.set(item.node.spec.id, { x: item.x, y: item.y });
      }
    } else {
      let curY = startY;
      for (const nd of [a, b]) {
        coords.set(nd.spec.id, {
          x: sketchLeft + Math.max(0, (laneW - nd.width) / 2),
          y: curY,
        });
        curY += nd.height + gapY + (nd.spec.doodle ? 24 : 0);
      }
    }
  } else {
    // 3+ nodes inside a step: stack into balanced rows of <= 2
    const rows: MeasuredNode[][] = [];
    for (let i = 0; i < n; i += 2) {
      rows.push(measuredNodes.slice(i, i + 2));
    }
    let curY = startY;
    for (const rowNodes of rows) {
      if (
        rowNodes.length === 2 &&
        rowNodes[0].width + rowNodes[1].width + gapX <= laneW
      ) {
        const placedRow = layoutRowCentered(
          rowNodes,
          sketchLeft,
          laneW,
          curY,
          gapX
        );
        let maxH = 0;
        for (const item of placedRow) {
          coords.set(item.node.spec.id, { x: item.x, y: item.y });
          maxH = Math.max(maxH, item.node.height);
        }
        curY += maxH + gapY + 18;
      } else {
        for (const nd of rowNodes) {
          coords.set(nd.spec.id, {
            x: sketchLeft + Math.max(0, (laneW - nd.width) / 2),
            y: curY,
          });
          curY += nd.height + gapY + (nd.spec.doodle ? 24 : 0);
        }
      }
    }
  }

  const placed: PlacedNode[] = measuredNodes.map((node) => {
    const pos = coords.get(node.spec.id) ?? { x: sketchLeft, y: startY };
    return {
      ...node,
      x: Math.round(
        Math.max(sketchLeft, Math.min(sketchRight - node.width, pos.x))
      ),
      y: Math.round(Math.max(startY, pos.y)),
      primaryElementId: node.spec.id,
      isBindableShape: node.style.shapeType !== "none",
    };
  });

  // Doodle-aware AABB repulsion pass strictly inside the Left Sketch Lane
  for (let pass = 0; pass < 36; pass++) {
    let moved = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const aTop = a.y - (a.spec.doodle ? 38 : 6);
        const aBot = a.y + a.height + 16;
        const bTop = b.y - (b.spec.doodle ? 38 : 6);
        const bBot = b.y + b.height + 16;

        const overlapX =
          Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY = Math.min(aBot, bBot) - Math.max(aTop, bTop);

        if (-overlapX >= gapX || -overlapY >= gapY) continue;

        const needX = gapX + overlapX;
        const needY = gapY + overlapY;
        const leftBox = a.x <= b.x ? a : b;
        const rightBox = a.x <= b.x ? b : a;
        const canSplitH =
          leftBox.x - needX / 2 >= sketchLeft &&
          rightBox.x + needX / 2 + rightBox.width <= sketchRight;

        if (needX <= needY && canSplitH) {
          leftBox.x = Math.round(leftBox.x - needX / 2);
          rightBox.x = Math.round(rightBox.x + needX / 2);
          moved = true;
        } else {
          const lower = a.y <= b.y ? b : a;
          lower.y = Math.round(lower.y + needY);
          moved = true;
        }
      }
    }
    for (const box of placed) {
      box.x = Math.max(sketchLeft, Math.min(sketchRight - box.width, box.x));
      box.y = Math.max(startY, box.y);
    }
    if (!moved) break;
  }

  return placed;
}

// ---------------------------------------------------------------------------
// Main 3-Column Private-Mentor Notebook Compiler (`compileExcalidrawPlan`)
// ---------------------------------------------------------------------------

export function compileExcalidrawPlan(
  plan: ExcalidrawTeachingPlan
): CompiledExcalidrawBundle {
  if (!plan.topics || plan.topics.length === 0) {
    return {
      layoutVersion: EXCALIDRAW_LAYOUT_VERSION,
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

  // Two-Lane Cornell Mentor Page Geometry inside Col 2 (x = 180..1420, w = 1240):
  // - Left Sketch Lane (x = 222..782, w = 560): step's visual nodes, doodles, arrows, pencil marks
  // - Coral Notebook Margin Divider (x = 804)
  // - Right Mentor Explanation Lane (x = 826..1384, w = 558): detailed plain-English handwritten notes
  const sketchLeft = BOARD_GRID.col2.x + 42; // 222
  const sketchRight = BOARD_GRID.col2.x + 602; // 782
  const laneDividerX = BOARD_GRID.col2.x + 624; // 804
  const notesLeft = BOARD_GRID.col2.x + 646; // 826
  const notesRight = BOARD_GRID.col2.endX - 36; // 1384
  const notesWidth = notesRight - notesLeft; // 558

  const notePrefixByKind: Record<
    ExcalidrawBoardNoteKind,
    { prefix: string; color: string; fontFamily: number }
  > = {
    definition: {
      prefix: "Def: ",
      color: EXCALIDRAW_PALETTE.charcoal,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
    },
    why: {
      prefix: "Why: ",
      color: EXCALIDRAW_PALETTE.lavenderStroke,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
    },
    example: {
      prefix: "e.g. ",
      color: "#2E6F40",
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
    },
    formula: {
      prefix: "Eq: ",
      color: EXCALIDRAW_PALETTE.charcoal,
      fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
    },
    warning: {
      prefix: "Trap! ",
      color: EXCALIDRAW_PALETTE.coral,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
    },
    point: {
      prefix: "→ ",
      color: EXCALIDRAW_PALETTE.charcoal,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
    },
  };

  let currentTopicY: number = BOARD_GRID.startY;
  let prevSpineAnchorY: number | null = null;

  for (let tIdx = 0; tIdx < plan.topics.length; tIdx++) {
    const topic = plan.topics[tIdx];
    const topicNumber = topic.topicNumber;
    const topicPadNum = String(topicNumber).padStart(2, "0");

    const allTopicEdges = topic.steps.flatMap((s) => s.edges);
    const edgePairSet = new Set(allTopicEdges.map((e) => `${e.from}->${e.to}`));

    const elementById = new Map<string, CompiledExcalidrawElement>();
    const placedById = new Map<string, PlacedNode>();
    const allPlacedNodes: PlacedNode[] = [];
    const occupiedBoxes: BoardBounds[] = [];
    const arrowPolylines: ArrowPolyline[] = [];

    const stepElementsMap = new Map<string, CompiledExcalidrawElement[]>();
    const stepBeatsMap = new Map<string, CompiledBeatSlice[]>();
    const stepBoundsMap = new Map<string, BoardBounds>();
    const stepHeadingByStepId = new Map<string, string>();
    const isBeatDrivenTopic = topic.steps.some(
      (s) => Array.isArray(s.beats) && s.beats.length > 0
    );

    const bandsStartY =
      currentTopicY +
      BOARD_GRID.col2.headerHeight +
      (isBeatDrivenTopic ? 20 : 24);
    let bandCursorY = bandsStartY;
    let markIdx = 0;
    let noteIdx = 0;

    for (let sIdx = 0; sIdx < topic.steps.length; sIdx++) {
      const step = topic.steps[sIdx];
      const bucket: CompiledExcalidrawElement[] = [];
      stepElementsMap.set(step.stepId, bucket);

      const bandTopY = bandCursorY;
      const stepCode = `${topicNumber}.${sIdx + 1}`;
      const { heading, notes: initialNotes } = resolveStepBoardNotes(step, []);
      const fullHeading = `${stepCode} · ${heading}`;
      stepHeadingByStepId.set(step.stepId, fullHeading);

      // Subtle dashed separator above Step 1.2, 1.3, ...
      const stepStageLeft = BOARD_GRID.col2.x + 40;
      const stepStageRight = BOARD_GRID.col2.endX - 40;
      if (sIdx > 0) {
        const sepLine = makeLineElement({
          id: `${step.stepId}_band_sep`,
          x: stepStageLeft,
          y: bandTopY - 14,
          points: [
            [0, 0],
            [stepStageRight - stepStageLeft, 0],
          ],
          strokeColor: EXCALIDRAW_PALETTE.softSand,
          strokeWidth: 1.5,
          strokeStyle: "dashed",
          customData: {
            source: "ai_plan",
            topicNumber,
            stepId: step.stepId,
            role: "notes_paper",
          },
        });
        sepLine.opacity = 70;
        bucket.push(sepLine);
        elementById.set(sepLine.id, sepLine);
      }

      // 1. Step Heading Row (coral step badge + crisp bold mentor heading)
      const headingCustom: ExcalidrawCustomData = {
        source: "ai_plan",
        topicNumber,
        stepId: step.stepId,
        beatIndex: 0,
        role: "notes_heading",
      };
      const badgeId = `${step.stepId}_badge`;
      const badgeTextId = `${step.stepId}_badge_txt`;
      const wrappedHeading = wrapText(heading, 78);
      const headingMeasured = measureTextBlock(
        wrappedHeading,
        18,
        EXCALIDRAW_FONT_FAMILY.NUNITO,
        1.25
      );

      const stepBadge = makeBaseElement({
        id: badgeId,
        type: "rectangle",
        x: stepStageLeft,
        y: bandTopY,
        width: 50,
        height: 28,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        backgroundColor: EXCALIDRAW_PALETTE.coral,
        strokeWidth: 1.8,
        roughness: 0.8,
        roundness: { type: 3 },
        boundElements: [{ id: badgeTextId, type: "text" }],
        customData: headingCustom,
      });
      const stepBadgeTxt = makeTextElement({
        id: badgeTextId,
        x: stepStageLeft + 4,
        y: bandTopY + 5,
        width: 42,
        height: 18,
        text: stepCode,
        fontSize: 13.5,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.cream,
        textAlign: "center",
        verticalAlign: "middle",
        containerId: badgeId,
        customData: headingCustom,
      });
      const stepHdrEl = makeTextElement({
        id: `${step.stepId}_hdr`,
        x: stepStageLeft + 62,
        y: bandTopY + 1,
        width: stepStageRight - (stepStageLeft + 62),
        height: headingMeasured.height,
        text: wrappedHeading,
        fontSize: 18,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.25,
        customData: headingCustom,
      });

      bucket.push(stepBadge, stepBadgeTxt, stepHdrEl);
      elementById.set(stepBadge.id, stepBadge);
      elementById.set(stepBadgeTxt.id, stepBadgeTxt);
      elementById.set(stepHdrEl.id, stepHdrEl);

      // Reserve the step heading strip in occupiedBoxes so arrows/pills never clip it
      const headingRowBottomY =
        bandTopY + Math.max(32, headingMeasured.height + 6);
      occupiedBoxes.push({
        x: stepStageLeft - 4,
        y: bandTopY - 4,
        width: stepStageRight - stepStageLeft + 8,
        height: headingRowBottomY - bandTopY + 8,
      });

      const bandContentY = headingRowBottomY + 14;

      // FAST PATH: Full-Width Beat-Locked Mentor Scene Compiler (`v8_mentor_beats`)
      if (Array.isArray(step.beats) && step.beats.length > 0) {
        const headingSlice = [...bucket];
        bucket.length = 0;
        const beatCompiled = compileBeatDrivenStep({
          step,
          stepCode,
          stepHeading: heading,
          topicNumber,
          stageLeft: stepStageLeft,
          stageRight: stepStageRight,
          bandTopY,
          headingElements: headingSlice,
          contentStartY: bandContentY,
        });
        for (const el of beatCompiled.elements) {
          bucket.push(el);
          elementById.set(el.id, el);
        }
        stepBeatsMap.set(step.stepId, beatCompiled.compiledBeats);
        stepBoundsMap.set(step.stepId, {
          x: BOARD_GRID.col2.x + 20,
          y: bandTopY - 12,
          width: BOARD_GRID.col2.width - 40,
          height: Math.max(200, beatCompiled.bandBottomY - bandTopY + 24),
        });
        bandCursorY = beatCompiled.bandBottomY + 30;
        continue;
      }

      // 2. LEFT LANE — Place & emit THIS step's visual sketch nodes + doodles
      const stepMaxBoxW = step.nodes.length === 1 ? 470 : 254;
      const stepMeasuredNodes = step.nodes.map((nd) =>
        measureNodeSpec(nd, step.stepId, sIdx, stepMaxBoxW)
      );
      const hasTopDoodle = stepMeasuredNodes.some((m) => Boolean(m.spec.doodle));
      const sketchStartY = bandContentY + (hasTopDoodle ? 38 : 6);

      const stepPlacedNodes = placeStepBandNodes({
        measuredNodes: stepMeasuredNodes,
        sketchLeft,
        sketchRight,
        startY: sketchStartY,
      });

      let leftLaneBottomY =
        stepPlacedNodes.length > 0 ? bandContentY + 90 : bandContentY + 6;

      for (const node of stepPlacedNodes) {
        placedById.set(node.spec.id, node);
        allPlacedNodes.push(node);
        leftLaneBottomY = Math.max(leftLaneBottomY, node.y + node.height + 18);

        const nodeCustom: ExcalidrawCustomData = {
          source: "ai_plan",
          topicNumber,
          stepId: step.stepId,
          nodeId: node.spec.id,
        };

        occupiedBoxes.push({
          x: node.x - 4,
          y: node.y - 4,
          width: node.width + 8,
          height: node.height + 18,
        });

        if (!node.isBindableShape) {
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
            customData: nodeCustom,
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
            customData: nodeCustom,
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
            customData: nodeCustom,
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
            stepId: step.stepId,
          });
          const dBounds = computeBoundsForElements(doodleEls, 4);
          if (dBounds) occupiedBoxes.push(dBounds);
          for (const dEl of doodleEls) {
            bucket.push(dEl);
            elementById.set(dEl.id, dEl);
          }
        }
      }

      // 3. LEFT LANE — Emit THIS step's arrows (intra-step or downward cross-step!) + pill labels
      const pendingStepEdgeLabels: Array<{
        edge: ExcalidrawEdgeSpec;
        polyline: Array<[number, number]>;
        customData: ExcalidrawCustomData;
      }> = [];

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

        // Super-simple boards: drop long cross-band connectors outright. They
        // slice through tables/notes drawn later (sketches emit after arrows),
        // producing the ugly "line through the middle" look. Adjacent boxes
        // keep short arrows; distant ideas connect by vertical stacking, not ink.
        if (dist > 520) continue;

        const unitPerpX = -relEndY / dist;
        const unitPerpY = relEndX / dist;

        const intersectingObstacles = allPlacedNodes.filter((other) => {
          if (
            other.spec.id === fromNode.spec.id ||
            other.spec.id === toNode.spec.id
          ) {
            return false;
          }
          const obsRect: BoardBounds = {
            x: other.x,
            y: other.y - (other.spec.doodle ? 34 : 0),
            width: other.width,
            height: other.height + (other.spec.doodle ? 34 : 0),
          };
          return segmentIntersectsRect(
            startPt.x,
            startPt.y,
            endPt.x,
            endPt.y,
            obsRect,
            18
          );
        });

        let points: Array<[number, number]>;
        if (hasReverse) {
          const midAbsX = startPt.x + relEndX / 2 + unitPerpX * 44;
          const clampedMidX = Math.max(
            sketchLeft - 6,
            Math.min(sketchRight + 6, midAbsX)
          );
          points = [
            [0, 0],
            [Math.round(clampedMidX - startPt.x), Math.round(relEndY / 2 + unitPerpY * 44)],
            [relEndX, relEndY],
          ];
        } else if (intersectingObstacles.length > 0) {
          const midAbsX = startPt.x + relEndX / 2;
          const midAbsY = startPt.y + relEndY / 2;
          let avgSignedSide = 0;
          let maxHalfSpan = 46;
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
          const bowDist = Math.min(120, Math.max(54, Math.round(maxHalfSpan + 34)));
          const candMidX = midAbsX + unitPerpX * bowDist * bowDir;
          const clampedMidX = Math.max(
            sketchLeft - 10,
            Math.min(sketchRight + 8, candMidX)
          );
          points = [
            [0, 0],
            [
              Math.round(clampedMidX - startPt.x),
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
        const arrowCustom: ExcalidrawCustomData = {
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
            width: Math.max(...xs) - Math.min(...xs),
            height: Math.max(...ys) - Math.min(...ys),
            strokeColor: EXCALIDRAW_PALETTE.charcoal,
            backgroundColor: "transparent",
            strokeWidth: 2.2,
            strokeStyle: edge.style === "dashed" ? "dashed" : "solid",
            roughness: 1.3,
            roundness: { type: 2 },
            boundElements: null,
            customData: arrowCustom,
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

        const polyline = sampleArrowPolyline(startPt.x, startPt.y, points);
        arrowPolylines.push({ edgeId: edge.id, points: polyline });
        for (const [, py] of polyline) {
          leftLaneBottomY = Math.max(leftLaneBottomY, py + 12);
        }

        if (edge.label) {
          pendingStepEdgeLabels.push({
            edge,
            polyline,
            customData: { ...arrowCustom, role: "edge_label" },
          });
        }
      }

      // Place detached warm-paper pill labels strictly inside Left Sketch Lane (zero overlap!)
      const pillMinY = currentTopicY + BOARD_GRID.col2.headerHeight + 10;
      for (const pending of pendingStepEdgeLabels) {
        const placedPill = placeEdgeLabelPill({
          edgeId: pending.edge.id,
          labelText: pending.edge.label!,
          polyline: pending.polyline,
          allPolylines: arrowPolylines,
          occupiedBoxes,
          minX: sketchLeft - 14,
          maxX: sketchRight + 10,
          minY: pillMinY,
        });

        const pillBoxId = `${pending.edge.id}_label_bg`;
        const pillTextId = `${pending.edge.id}_label`;
        const pillGroupId = `grp_${pending.edge.id}_lbl`;

        const pillBg = makeBaseElement({
          id: pillBoxId,
          type: "rectangle",
          x: placedPill.bounds.x,
          y: placedPill.bounds.y,
          width: placedPill.bounds.width,
          height: placedPill.bounds.height,
          strokeColor: EXCALIDRAW_PALETTE.softSand,
          backgroundColor: EXCALIDRAW_PALETTE.warmPaper,
          fillStyle: "solid",
          strokeWidth: 1.2,
          roughness: 0.6,
          roundness: { type: 3 },
          groupIds: [pillGroupId],
          boundElements: [{ id: pillTextId, type: "text" }],
          customData: pending.customData,
        });
        const pillText = makeTextElement({
          id: pillTextId,
          x:
            placedPill.bounds.x +
            Math.max(4, (placedPill.bounds.width - placedPill.textWidth) / 2),
          y:
            placedPill.bounds.y +
            Math.max(2, (placedPill.bounds.height - placedPill.textHeight) / 2),
          width: Math.min(placedPill.bounds.width - 8, placedPill.textWidth),
          height: Math.min(placedPill.bounds.height - 4, placedPill.textHeight),
          text: placedPill.wrappedText,
          fontSize: 12,
          fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
          strokeColor: EXCALIDRAW_PALETTE.charcoal,
          textAlign: "center",
          verticalAlign: "middle",
          containerId: pillBoxId,
          lineHeight: 1.16,
          groupIds: [pillGroupId],
          customData: pending.customData,
        });

        bucket.push(pillBg, pillText);
        elementById.set(pillBg.id, pillBg);
        elementById.set(pillText.id, pillText);
        occupiedBoxes.push(placedPill.bounds);
        leftLaneBottomY = Math.max(
          leftLaneBottomY,
          placedPill.bounds.y + placedPill.bounds.height + 12
        );
      }

      // 4. LEFT LANE — Pencil emphasis marks & collision-free diagram callouts
      const explicitMarks = step.pencilMarks ?? [];
      const effectiveMarks: ExcalidrawPencilMarkSpec[] =
        explicitMarks.length > 0
          ? explicitMarks
          : sIdx === 0 && step.nodes[0]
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
          leftLaneBottomY = Math.max(leftLaneBottomY, el.y + el.height + 10);
        }
      }

      const promotedNotes: ExcalidrawHandwrittenNoteSpec[] = [];
      for (const note of step.handwrittenNotes ?? []) {
        const target = placedById.get(note.targetNodeId);
        if (!target) continue;
        noteIdx++;
        const res = emitHandwrittenNoteElements({
          idPrefix: `t${topicNumber}_hn${noteIdx}`,
          note,
          target,
          occupiedBoxes,
          arrowPolylines,
          innerLeft: sketchLeft,
          innerRight: sketchRight,
          minY: bandContentY,
          topicNumber,
          stepId: step.stepId,
        });
        if (res.placed && res.bounds) {
          occupiedBoxes.push(res.bounds);
          leftLaneBottomY = Math.max(
            leftLaneBottomY,
            res.bounds.y + res.bounds.height + 12
          );
          for (const el of res.elements) {
            bucket.push(el);
            elementById.set(el.id, el);
          }
        } else {
          promotedNotes.push(note);
        }
      }

      // 4b. LEFT LANE — Rich Real-Lecture Visual Sketch (graph, RAM cells, stack, table, cycle, tree, timeline, or custom drawing!)
      if (step.sketch) {
        const sketchY =
          stepPlacedNodes.length > 0
            ? Math.max(leftLaneBottomY + 4, bandContentY + 6)
            : bandContentY + 6;
        const sketchRes = emitVisualSketchElements({
          idPrefix: `${step.stepId}_sk`,
          sketch: step.sketch,
          x: sketchLeft,
          y: sketchY,
          width: sketchRight - sketchLeft,
          topicNumber,
          stepId: step.stepId,
        });
        occupiedBoxes.push(sketchRes.bounds);
        leftLaneBottomY = Math.max(
          leftLaneBottomY,
          sketchRes.bounds.y + sketchRes.bounds.height + 16
        );
        for (const el of sketchRes.elements) {
          bucket.push(el);
          elementById.set(el.id, el);
        }
      }

      // 5. RIGHT LANE — Mentor's Detailed Handwritten Explanation directly beside THIS step's sketch!
      const { notes: stepNotes } = resolveStepBoardNotes(step, promotedNotes);
      const noteCustom: ExcalidrawCustomData = {
        source: "ai_plan",
        topicNumber,
        stepId: step.stepId,
        role: "board_note",
      };

      const rightLaneEls: CompiledExcalidrawElement[] = [];
      let rightCursorY = bandContentY + 4;

      const finalNotes =
        stepNotes.length > 0 ? stepNotes : initialNotes;

      for (let nIdx = 0; nIdx < finalNotes.length; nIdx++) {
        const bn = finalNotes[nIdx];
        const token = notePrefixByKind[bn.kind] ?? notePrefixByKind.point;
        const lowerText = bn.text.toLowerCase();
        const hasPrefix =
          lowerText.startsWith("def:") ||
          lowerText.startsWith("why:") ||
          lowerText.startsWith("e.g.") ||
          lowerText.startsWith("eq:") ||
          lowerText.startsWith("trap!") ||
          lowerText.startsWith("watch out") ||
          lowerText.startsWith("→");
        const fullLine = hasPrefix ? bn.text : `${token.prefix}${bn.text}`;
        const maxChars =
          token.fontFamily === EXCALIDRAW_FONT_FAMILY.CASCADIA ? 46 : 52;
        const wrappedLine = wrapText(fullLine, maxChars);
        const lineMeasured = measureTextBlock(
          wrappedLine,
          15,
          token.fontFamily,
          1.34
        );

        const lineEl = makeTextElement({
          id: `${step.stepId}_bn_${nIdx + 1}`,
          x: notesLeft + 4,
          y: rightCursorY,
          width: notesWidth - 8,
          height: lineMeasured.height,
          text: wrappedLine,
          fontSize: 15,
          fontFamily: token.fontFamily,
          strokeColor: token.color,
          textAlign: "left",
          verticalAlign: "top",
          lineHeight: 1.34,
          customData: noteCustom,
        });

        rightLaneEls.push(lineEl);
        elementById.set(lineEl.id, lineEl);
        rightCursorY += lineMeasured.height + 12;
      }

      const twoLaneBottomY = Math.max(leftLaneBottomY, rightCursorY) + 14;

      // Subtle ruled notebook lines behind THIS step's Right Explanation Lane
      const ruleCustom: ExcalidrawCustomData = {
        source: "ai_plan",
        topicNumber,
        stepId: step.stepId,
        role: "notes_paper",
      };
      let rIdx = 0;
      for (let ry = bandContentY + 26; ry < twoLaneBottomY - 6; ry += 34) {
        rIdx++;
        const ruleLine = makeLineElement({
          id: `${step.stepId}_rule_${rIdx}`,
          x: notesLeft,
          y: ry,
          points: [
            [0, 0],
            [notesWidth, 0],
          ],
          strokeColor: EXCALIDRAW_PALETTE.softSand,
          strokeWidth: 1,
          customData: ruleCustom,
        });
        ruleLine.opacity = 38;
        bucket.push(ruleLine);
        elementById.set(ruleLine.id, ruleLine);
      }

      bucket.push(...rightLaneEls);

      // 5b. FULL-BAND STEP-BY-STEP WORKED EXAMPLE SOLUTION CARD (when present on this step!)
      let bandBottomY = twoLaneBottomY;
      if (step.workedExample) {
        const workedRes = emitWorkedExampleElements({
          idPrefix: `${step.stepId}_wx`,
          example: step.workedExample,
          x: sketchLeft,
          y: twoLaneBottomY + 6,
          width: notesRight - sketchLeft,
          topicNumber,
          stepId: step.stepId,
        });
        occupiedBoxes.push(workedRes.bounds);
        for (const el of workedRes.elements) {
          bucket.push(el);
          elementById.set(el.id, el);
        }
        bandBottomY = workedRes.bounds.y + workedRes.bounds.height + 14;
      }

      stepBoundsMap.set(step.stepId, {
        x: BOARD_GRID.col2.x + 20,
        y: bandTopY - 12,
        width: BOARD_GRID.col2.width - 40,
        height: Math.max(180, bandBottomY - bandTopY + 22),
      });

      bandCursorY = bandBottomY + 26;
    }

    const bandsBottomY = Math.max(bandsStartY + 180, bandCursorY - 10);

    // 6. Size Key Takeaway Strip & Topic Section Container dynamically
    const takeawayWrapped = wrapText(
      `★ Key Takeaway: ${sanitizeHandwrittenMath(topic.keyTakeaway)}`,
      92
    );
    const takeawayMeasured = measureTextBlock(
      takeawayWrapped,
      15,
      EXCALIDRAW_FONT_FAMILY.NUNITO,
      1.3
    );
    const takeawayW = BOARD_GRID.col2.width - 96;
    const takeawayH = Math.max(
      BOARD_GRID.col2.takeawayHeight,
      takeawayMeasured.height + 28
    );
    const takeawayX = BOARD_GRID.col2.x + 48;
    const takeawayY = bandsBottomY + 18;

    const frameHeight = Math.max(
      420,
      takeawayY + takeawayH + 34 - currentTopicY
    );
    const frameBounds: BoardBounds = {
      x: BOARD_GRID.col2.x,
      y: currentTopicY,
      width: BOARD_GRID.col2.width,
      height: frameHeight,
    };

    // 7. Emit Col 1 Left Chapter Spine (badge + slide range pill + rail)
    const spineElements: CompiledExcalidrawElement[] = [];
    const badgeW = 96;
    const badgeH = 58;
    const badgeX = Math.round(BOARD_GRID.col1.railX - badgeW / 2);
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

    const spineBadgeId = `t${topicNumber}_spine_badge`;
    const spineBadgeTextId = `t${topicNumber}_spine_badge_text`;
    const badgeGroupId = `grp_spine_${topicNumber}`;

    spineElements.push(
      makeBaseElement({
        id: spineBadgeId,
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
        boundElements: [{ id: spineBadgeTextId, type: "text" }],
        customData: { source: "ai_spine", topicNumber },
      }),
      makeTextElement({
        id: spineBadgeTextId,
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
        containerId: spineBadgeId,
        groupIds: [badgeGroupId],
        customData: { source: "ai_spine", topicNumber },
      })
    );

    const pillW = 120;
    const pillH = 30;
    const pillX = Math.round(BOARD_GRID.col1.railX - pillW / 2);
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

    // 8. Emit Col 2 Topic Notebook Page + Header + Coral Vertical Cornell Margin Line
    const frameElements: CompiledExcalidrawElement[] = [];
    const headerTitle = `${topicPadNum} · ${sanitizeHandwrittenMath(topic.title)}`;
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

    const cornellMarginLine = makeLineElement({
      id: `t${topicNumber}_cornell_margin`,
      x: laneDividerX,
      y: bandsStartY - 8,
      points: [
        [0, 0],
        [0, Math.max(120, bandsBottomY - bandsStartY + 4)],
      ],
      strokeColor: EXCALIDRAW_PALETTE.coral,
      strokeWidth: 1.5,
      strokeStyle: "solid",
      customData: { source: "ai_frame", topicNumber, role: "notes_paper" },
    });
    cornellMarginLine.opacity = 32;

    frameElements.push(
      makeBaseElement({
        id: `t${topicNumber}_frame_box`,
        type: "rectangle",
        x: frameBounds.x,
        y: frameBounds.y,
        width: frameBounds.width,
        height: frameBounds.height,
        strokeColor: isBeatDrivenTopic
          ? EXCALIDRAW_PALETTE.charcoal
          : EXCALIDRAW_PALETTE.softSand,
        backgroundColor: "#FFFDF8",
        strokeWidth: 2,
        strokeStyle: isBeatDrivenTopic ? "solid" : "dashed",
        roughness: 0.7,
        roundness: { type: 3 },
        customData: { source: "ai_frame", topicNumber },
      }),
      makeBaseElement({
        id: `t${topicNumber}_frame_hdr_bg`,
        type: "rectangle",
        x: frameBounds.x + 2,
        y: frameBounds.y + 2,
        width: frameBounds.width - 4,
        height: BOARD_GRID.col2.headerHeight - 2,
        strokeColor: "transparent",
        backgroundColor: "#F6F0E4",
        strokeWidth: 0,
        roughness: 0,
        roundness: { type: 3 },
        customData: { source: "ai_frame", topicNumber, role: "shadow" },
      }),
      makeTextElement({
        id: `t${topicNumber}_frame_title`,
        x: frameBounds.x + 36,
        y: frameBounds.y + 18,
        width: Math.min(frameBounds.width - 230, headerMeasured.width + 24),
        height: 34,
        text: headerTitle,
        fontSize: 24,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "top",
        customData: { source: "ai_frame", topicNumber },
      }),
      makeTextElement({
        id: `t${topicNumber}_frame_slides`,
        x: frameBounds.x + frameBounds.width - 178,
        y: frameBounds.y + 24,
        width: 142,
        height: 22,
        text: slideRangeLabel,
        fontSize: 13.5,
        fontFamily: EXCALIDRAW_FONT_FAMILY.CASCADIA,
        strokeColor: EXCALIDRAW_PALETTE.mutedInk,
        textAlign: "right",
        verticalAlign: "middle",
        customData: { source: "ai_frame", topicNumber },
      }),
      makeFreedrawElement({
        id: `t${topicNumber}_frame_title_pen`,
        x: frameBounds.x + 36,
        y: frameBounds.y + 54,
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
        x: frameBounds.x + 2,
        y: frameBounds.y + BOARD_GRID.col2.headerHeight,
        points: [
          [0, 0],
          [frameBounds.width - 4, 0],
        ],
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 1.6,
        strokeStyle: "solid",
        customData: { source: "ai_frame", topicNumber },
      }),
      ...(isBeatDrivenTopic
        ? []
        : [
            makeTextElement({
              id: `t${topicNumber}_col_sketch_lbl`,
              x: sketchLeft,
              y: frameBounds.y + BOARD_GRID.col2.headerHeight + 4,
              width: 240,
              height: 16,
              text: "✎ VISUAL SKETCH",
              fontSize: 10,
              fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
              strokeColor: EXCALIDRAW_PALETTE.mutedInk,
              textAlign: "left",
              verticalAlign: "top",
              customData: {
                source: "ai_frame",
                topicNumber,
                role: "notes_paper",
              },
            }),
            makeTextElement({
              id: `t${topicNumber}_col_notes_lbl`,
              x: notesLeft,
              y: frameBounds.y + BOARD_GRID.col2.headerHeight + 4,
              width: 280,
              height: 16,
              text: "✎ Notes",
              fontSize: 10,
              fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
              strokeColor: EXCALIDRAW_PALETTE.coral,
              textAlign: "left",
              verticalAlign: "top",
              customData: {
                source: "ai_frame",
                topicNumber,
                role: "notes_paper",
              },
            }),
            cornellMarginLine,
          ])
    );

    // 9. Emit Bottom Key Takeaway Strip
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

    // 10. Build CompiledStepSlice[] with unified per-step band focusBounds & beat slices
    const compiledSteps: CompiledStepSlice[] = topic.steps.map((step) => {
      const sliceElements = stepElementsMap.get(step.stepId) ?? [];
      const compiledBeats = stepBeatsMap.get(step.stepId);
      const bandBounds =
        stepBoundsMap.get(step.stepId) ??
        computeBoundsForElements(sliceElements, 48) ??
        frameBounds;

      return {
        stepId: step.stepId,
        title: stepHeadingByStepId.get(step.stepId),
        ...(step.sceneType ? { sceneType: step.sceneType } : {}),
        spokenLine: step.spokenLine,
        almyMood: mapPlanStepMoodToStageMood(step.almyMood),
        elementIds: sliceElements.map((el) => el.id),
        ...(compiledBeats && compiledBeats.length > 0 ? { compiledBeats } : {}),
        focusBounds: bandBounds,
        diagramBounds: bandBounds,
        notesBounds: bandBounds,
      };
    });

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
      guidedChecks: topic.guidedChecks ?? null,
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
    layoutVersion: EXCALIDRAW_LAYOUT_VERSION,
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
        // Skip arrow labels, tutor notes, and margin callouts — keep only primary concept titles
        const role = el.customData?.role;
        if (
          role === "edge_label" ||
          role === "board_note" ||
          role === "notes_heading" ||
          role === "notes_paper" ||
          role === "handwritten_note"
        ) {
          continue;
        }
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

  // Subtle vertical workspace separator + organized, lightly ruled Topic Sketch Pads
  const dividerX = cardX + cardW + 32;
  const padX = dividerX + 28;
  const padW = 720;
  const padH = includedTopics.length === 1 ? 460 : 340;
  const padGapY = 28;

  const sketchZoneHint = makeTextElement({
    id: "tb_sketch_hint",
    x: padX,
    y: cardY + 6,
    width: padW,
    height: 24,
    text: "✎ YOUR ORGANIZED SKETCH WORKSPACE — draw inside each topic pad while speaking",
    fontSize: 14,
    fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
    strokeColor: EXCALIDRAW_PALETTE.coral,
    textAlign: "left",
    verticalAlign: "top",
    customData,
  });

  const sketchPadEls: CompiledExcalidrawElement[] = [];
  let padCursorY = cardY + 40;

  for (let idx = 0; idx < includedTopics.length; idx += 1) {
    const topic = includedTopics[idx];
    const tNum = String(topic.topicNumber).padStart(2, "0");
    const padId = `tb_pad_t${topic.topicNumber}`;
    const padPrompt = wrapText(
      `Goal: ${sanitizeHandwrittenMath(topic.teachBackPrompt)}`,
      80
    );
    const padPromptMeasured = measureTextBlock(
      padPrompt,
      12,
      EXCALIDRAW_FONT_FAMILY.VIRGIL,
      1.25
    );

    sketchPadEls.push(
      makeBaseElement({
        id: `${padId}_box`,
        type: "rectangle",
        x: padX,
        y: padCursorY,
        width: padW,
        height: padH,
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        backgroundColor: "#FFFBF2",
        fillStyle: "solid",
        strokeWidth: 1.5,
        strokeStyle: "dashed",
        roughness: 0.7,
        roundness: { type: 3 },
        customData,
      }),
      makeTextElement({
        id: `${padId}_hdr`,
        x: padX + 20,
        y: padCursorY + 14,
        width: padW - 40,
        height: 24,
        text: `${tNum} · ${sanitizeHandwrittenMath(topic.title)}  —  Sketch & Explain Here`,
        fontSize: 15,
        fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
        strokeColor: EXCALIDRAW_PALETTE.charcoal,
        textAlign: "left",
        verticalAlign: "top",
        customData,
      }),
      makeTextElement({
        id: `${padId}_goal`,
        x: padX + 20,
        y: padCursorY + 40,
        width: padW - 40,
        height: padPromptMeasured.height,
        text: padPrompt,
        fontSize: 12,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        strokeColor: EXCALIDRAW_PALETTE.mutedInk,
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.25,
        customData,
      })
    );

    // Subtle coral notebook margin rule + faint horizontal paper guides inside each pad
    const padMargin = makeLineElement({
      id: `${padId}_margin`,
      x: padX + 38,
      y: padCursorY + 72,
      points: [
        [0, 0],
        [0, padH - 84],
      ],
      strokeColor: EXCALIDRAW_PALETTE.coral,
      strokeWidth: 1,
      customData,
    });
    padMargin.opacity = 25;
    sketchPadEls.push(padMargin);

    let rIdx = 0;
    for (let ry = padCursorY + 96; ry < padCursorY + padH - 18; ry += 40) {
      rIdx++;
      const rLine = makeLineElement({
        id: `${padId}_rule_${rIdx}`,
        x: padX + 16,
        y: ry,
        points: [
          [0, 0],
          [padW - 32, 0],
        ],
        strokeColor: EXCALIDRAW_PALETTE.softSand,
        strokeWidth: 1,
        customData,
      });
      rLine.opacity = 35;
      sketchPadEls.push(rLine);
    }

    padCursorY += padH + padGapY;
  }

  const dividerHeight = Math.max(480, cardH, padCursorY - cardY);
  const workspaceDivider = makeLineElement({
    id: "tb_sketch_divider",
    x: dividerX,
    y: cardY,
    points: [
      [0, 0],
      [0, dividerHeight],
    ],
    strokeColor: EXCALIDRAW_PALETTE.softSand,
    strokeWidth: 2,
    strokeStyle: "dashed",
    customData,
  });

  // Lock outline & paper-pad background elements so student strokes sit cleanly on top
  return [
    outerBox,
    ...innerEls,
    workspaceDivider,
    sketchZoneHint,
    ...sketchPadEls,
  ].map((el) => ({
    ...el,
    locked: true,
  }));
}

// ---------------------------------------------------------------------------
// Mode 2.2 Guided Check — On-Board "Your Turn" Sketch Pad Allocator
// ---------------------------------------------------------------------------

export interface AllocateGuidedCheckPadParams {
  topicNumber: number;
  topicTitle: string;
  challengePrompt: string;
  topicFrameBounds: BoardBounds;
  existingCol3BottomY?: number;
}

export function allocateGuidedCheckPadSlot(
  params: AllocateGuidedCheckPadParams
): { elements: CompiledExcalidrawElement[]; bounds: BoardBounds } {
  const {
    topicNumber,
    topicTitle,
    challengePrompt,
    topicFrameBounds,
    existingCol3BottomY = 0,
  } = params;
  const tCode = String(topicNumber).padStart(2, "0");
  const padX = BOARD_GRID.col3.x;
  const padW = BOARD_GRID.col3.width;
  const padY = Math.round(
    Math.max(
      topicFrameBounds.y,
      existingCol3BottomY > 0
        ? existingCol3BottomY + BOARD_GRID.col3.qaGapY
        : topicFrameBounds.y
    )
  );
  const innerPad = 20;
  const contentW = padW - innerPad * 2;
  const wrappedPrompt = wrapText(sanitizeHandwrittenMath(challengePrompt), 44);
  const promptMeasured = measureTextBlock(
    wrappedPrompt,
    13,
    EXCALIDRAW_FONT_FAMILY.VIRGIL,
    1.28
  );
  const padH = Math.max(320, 108 + promptMeasured.height + 210);
  const bounds: BoardBounds = {
    x: padX,
    y: padY,
    width: padW,
    height: padH,
  };
  const customData: ExcalidrawCustomData = {
    source: "ai_frame",
    topicNumber,
    role: "notes_paper",
  };
  const idBase = `gc_pad_t${topicNumber}`;

  const els: CompiledExcalidrawElement[] = [
    makeBaseElement({
      id: `${idBase}_box`,
      type: "rectangle",
      x: padX,
      y: padY,
      width: padW,
      height: padH,
      strokeColor: "#4A8B3B",
      backgroundColor: "#F6FBF3",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "dashed",
      roughness: 0.8,
      roundness: { type: 3 },
      customData,
    }),
    makeTextElement({
      id: `${idBase}_kicker`,
      x: padX + innerPad,
      y: padY + 16,
      width: contentW,
      height: 22,
      text: `✎ YOUR TURN · GUIDED CHECK (${tCode} · ${sanitizeHandwrittenMath(topicTitle)})`,
      fontSize: 12,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: "#2E6F40",
      textAlign: "left",
      verticalAlign: "top",
      customData,
    }),
    makeTextElement({
      id: `${idBase}_prompt`,
      x: padX + innerPad,
      y: padY + 42,
      width: contentW,
      height: promptMeasured.height,
      text: wrappedPrompt,
      fontSize: 13,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1.28,
      customData,
    }),
    makeLineElement({
      id: `${idBase}_sep`,
      x: padX + innerPad,
      y: padY + 52 + promptMeasured.height,
      points: [
        [0, 0],
        [contentW, 0],
      ],
      strokeColor: EXCALIDRAW_PALETTE.mint,
      strokeWidth: 1.5,
      customData,
    }),
    makeTextElement({
      id: `${idBase}_hint`,
      x: padX + innerPad,
      y: padY + 62 + promptMeasured.height,
      width: contentW,
      height: 20,
      text: "Draw your answer below with the pen or shapes →",
      fontSize: 12,
      fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
      strokeColor: EXCALIDRAW_PALETTE.mutedInk,
      textAlign: "left",
      verticalAlign: "top",
      customData,
    }),
  ];

  // Subtle horizontal notebook guide lines inside the drawing area
  let rIdx = 0;
  for (let ry = padY + 102 + promptMeasured.height; ry < padY + padH - 16; ry += 38) {
    rIdx++;
    const line = makeLineElement({
      id: `${idBase}_rule_${rIdx}`,
      x: padX + innerPad,
      y: ry,
      points: [
        [0, 0],
        [contentW, 0],
      ],
      strokeColor: EXCALIDRAW_PALETTE.mint,
      strokeWidth: 1,
      customData,
    });
    line.opacity = 42;
    els.push(line);
  }

  return {
    elements: els.map((el) => ({ ...el, locked: true })),
    bounds,
  };
}

// ---------------------------------------------------------------------------
// Handwritten Mentor Feedback Card on the Board (Modes 2.2 & 2.3)
// ---------------------------------------------------------------------------

export interface BuildMentorFeedbackBoardParams {
  feedbackId: string;
  topicNumber: number;
  topicTitle: string;
  grade: ExcalidrawGradeResult;
  anchorX: number;
  anchorY: number;
  width?: number;
}

/**
 * Compiles a real handwritten Mentor Review Card (`source: "ai_feedback"`)
 * with score stamp, green checkmarks for strengths, coral notes for missing links,
 * and a mentor tip — ready to be written live onto the board by the pen engine!
 */
export function buildMentorFeedbackBoardElements(
  params: BuildMentorFeedbackBoardParams
): { elements: CompiledExcalidrawElement[]; bounds: BoardBounds } {
  const {
    feedbackId,
    topicNumber,
    topicTitle,
    grade,
    anchorX,
    anchorY,
    width = 440,
  } = params;

  const innerPad = 22;
  const contentW = width - innerPad * 2;
  const customData: ExcalidrawCustomData = {
    source: "ai_feedback",
    topicNumber,
    role: "feedback",
  };

  const innerEls: CompiledExcalidrawElement[] = [];
  let cursorY = anchorY + 18;

  const statusLabel = grade.examReady
    ? "EXAM READY ★"
    : grade.passed
      ? "SOLID GRASP ✓"
      : "KEEP BUILDING ✎";
  const badgeBg = grade.passed
    ? EXCALIDRAW_PALETTE.mint
    : EXCALIDRAW_PALETTE.butter;

  // Header + score stamp
  innerEls.push(
    makeTextElement({
      id: `${feedbackId}_hdr`,
      x: anchorX + innerPad,
      y: cursorY,
      width: contentW - 110,
      height: 24,
      text: `✎ 3almny Mentor Review`,
      fontSize: 14,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.coral,
      textAlign: "left",
      verticalAlign: "top",
      customData,
    }),
    makeBaseElement({
      id: `${feedbackId}_score_box`,
      type: "rectangle",
      x: anchorX + width - innerPad - 96,
      y: cursorY - 4,
      width: 96,
      height: 32,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      backgroundColor: badgeBg,
      strokeWidth: 1.8,
      roughness: 1,
      roundness: { type: 3 },
      boundElements: [{ id: `${feedbackId}_score_txt`, type: "text" }],
      customData,
    }),
    makeTextElement({
      id: `${feedbackId}_score_txt`,
      x: anchorX + width - innerPad - 92,
      y: cursorY + 2,
      width: 88,
      height: 20,
      text: `${grade.score}/100`,
      fontSize: 15,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: `${feedbackId}_score_box`,
      customData,
    })
  );
  cursorY += 32;

  const subTitle = wrapText(
    `${sanitizeHandwrittenMath(topicTitle)} · ${statusLabel}`,
    42
  );
  const subMeasured = measureTextBlock(
    subTitle,
    13,
    EXCALIDRAW_FONT_FAMILY.NUNITO,
    1.25
  );
  innerEls.push(
    makeTextElement({
      id: `${feedbackId}_sub`,
      x: anchorX + innerPad,
      y: cursorY,
      width: contentW,
      height: subMeasured.height,
      text: subTitle,
      fontSize: 13,
      fontFamily: EXCALIDRAW_FONT_FAMILY.NUNITO,
      strokeColor: EXCALIDRAW_PALETTE.charcoal,
      textAlign: "left",
      verticalAlign: "top",
      lineHeight: 1.25,
      customData,
    })
  );
  cursorY += subMeasured.height + 10;

  innerEls.push(
    makeLineElement({
      id: `${feedbackId}_div1`,
      x: anchorX + innerPad,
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
  cursorY += 12;

  // Strengths in forest green ink
  const strengths = grade.strengths.slice(0, 3);
  if (strengths.length > 0) {
    const strText = strengths
      .map((s) => wrapText(`✓ ${sanitizeHandwrittenMath(s)}`, 44))
      .join("\n");
    const strMeasured = measureTextBlock(
      strText,
      14,
      EXCALIDRAW_FONT_FAMILY.VIRGIL,
      1.3
    );
    innerEls.push(
      makeTextElement({
        id: `${feedbackId}_strengths`,
        x: anchorX + innerPad,
        y: cursorY,
        width: contentW,
        height: strMeasured.height,
        text: strText,
        fontSize: 14,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        strokeColor: "#2E6F40",
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.3,
        customData,
      })
    );
    cursorY += strMeasured.height + 12;
  }

  // Missing links / corrections in coral ink
  const missing = grade.missingLinks.slice(0, 3);
  if (missing.length > 0) {
    const missText = missing
      .map((m) => wrapText(`✎ Add/Fix: ${sanitizeHandwrittenMath(m)}`, 44))
      .join("\n");
    const missMeasured = measureTextBlock(
      missText,
      14,
      EXCALIDRAW_FONT_FAMILY.VIRGIL,
      1.3
    );
    innerEls.push(
      makeTextElement({
        id: `${feedbackId}_missing`,
        x: anchorX + innerPad,
        y: cursorY,
        width: contentW,
        height: missMeasured.height,
        text: missText,
        fontSize: 14,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        strokeColor: EXCALIDRAW_PALETTE.coral,
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.3,
        customData,
      })
    );
    cursorY += missMeasured.height + 12;
  }

  // Gentle Mentor Tip
  if (grade.gentleHint.trim()) {
    const tipText = wrapText(
      `★ Tip: ${sanitizeHandwrittenMath(grade.gentleHint)}`,
      44
    );
    const tipMeasured = measureTextBlock(
      tipText,
      13,
      EXCALIDRAW_FONT_FAMILY.VIRGIL,
      1.28
    );
    innerEls.push(
      makeTextElement({
        id: `${feedbackId}_tip`,
        x: anchorX + innerPad,
        y: cursorY,
        width: contentW,
        height: tipMeasured.height,
        text: tipText,
        fontSize: 13,
        fontFamily: EXCALIDRAW_FONT_FAMILY.VIRGIL,
        strokeColor: EXCALIDRAW_PALETTE.lavenderStroke,
        textAlign: "left",
        verticalAlign: "top",
        lineHeight: 1.28,
        customData,
      })
    );
    cursorY += tipMeasured.height + 12;
  }

  const cardH = Math.max(150, Math.round(cursorY + 10 - anchorY));
  const cardBox = makeBaseElement({
    id: `${feedbackId}_card`,
    type: "rectangle",
    x: anchorX,
    y: anchorY,
    width,
    height: cardH,
    strokeColor: grade.passed ? "#4A8B3B" : EXCALIDRAW_PALETTE.coral,
    backgroundColor: "#FFFDF8",
    fillStyle: "solid",
    strokeWidth: 2,
    roughness: 1,
    roundness: { type: 3 },
    customData,
  });

  // Hand-drawn coral checkmark or underline flourish at the bottom of the card
  const flourish = makeFreedrawElement({
    id: `${feedbackId}_flourish`,
    x: anchorX + innerPad,
    y: anchorY + cardH - 12,
    points: [
      [0, 1],
      [contentW * 0.33, -1.5],
      [contentW * 0.66, 1.5],
      [contentW, 0],
    ],
    strokeColor: grade.passed ? "#4A8B3B" : EXCALIDRAW_PALETTE.coral,
    strokeWidth: 2.2,
    opacity: 75,
    customData,
  });

  return {
    elements: [cardBox, ...innerEls, flourish],
    bounds: { x: anchorX, y: anchorY, width, height: cardH },
  };
}

// ---------------------------------------------------------------------------
// Permanent Zero-Overlap Board Audit Guardrail (`auditCompiledBoardOverlaps`)
// ---------------------------------------------------------------------------

export interface BoardOverlapIssue {
  topicNumber: number;
  kind:
    | "node_node"
    | "edge_label_collision"
    | "handwritten_note_collision"
    | "notes_text_overlap"
    | "section_overlap";
  aId: string;
  bId: string;
  detail: string;
}

/**
 * Deterministically audits a compiled Excalidraw bundle for geometric overlaps
 * (node-vs-node, arrow-label-vs-anything, handwritten-callout-vs-anything,
 * Tutor's Notes line overlaps, and section collisions).
 */
export function auditCompiledBoardOverlaps(
  bundle: CompiledExcalidrawBundle
): { ok: boolean; issues: BoardOverlapIssue[] } {
  const issues: BoardOverlapIssue[] = [];
  const elById = new Map<string, CompiledExcalidrawElement>();
  for (const el of bundle.elements) {
    elById.set(el.id, el);
  }

  for (const topic of bundle.topics) {
    const tNum = topic.topicNumber;
    const stepEls = topic.steps
      .flatMap((s) => s.elementIds)
      .map((id) => elById.get(id))
      .filter((e): e is CompiledExcalidrawElement => Boolean(e));

    const primaryNodes = stepEls.filter(
      (e) =>
        e.customData?.nodeId &&
        !e.customData?.role &&
        !e.containerId &&
        (e.type === "rectangle" || e.type === "diamond" || e.type === "text")
    );

    const edgeLabelPills = stepEls.filter(
      (e) => e.customData?.role === "edge_label" && e.type === "rectangle"
    );

    const handwrittenTexts = stepEls.filter(
      (e) => e.customData?.role === "handwritten_note" && e.type === "text"
    );

    const notesTexts = stepEls.filter(
      (e) =>
        (e.customData?.role === "board_note" ||
          e.customData?.role === "notes_heading") &&
        e.type === "text"
    );

    const sketchFrames = stepEls.filter(
      (e) =>
        e.customData?.role === "sketch" &&
        e.type === "rectangle" &&
        e.id.endsWith("_sk_frame")
    );

    const workedCards = stepEls.filter(
      (e) =>
        e.customData?.role === "worked_example" &&
        e.type === "rectangle" &&
        e.id.endsWith("_wx_card")
    );

    const boxOf = (el: CompiledExcalidrawElement): BoardBounds => ({
      x: el.x,
      y: el.y,
      width: el.width,
      height: el.height,
    });

    // 1. Node vs Node
    for (let i = 0; i < primaryNodes.length; i++) {
      for (let j = i + 1; j < primaryNodes.length; j++) {
        if (rectsOverlap(boxOf(primaryNodes[i]), boxOf(primaryNodes[j]), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "node_node",
            aId: primaryNodes[i].id,
            bId: primaryNodes[j].id,
            detail: `Diagram nodes "${primaryNodes[i].id}" and "${primaryNodes[j].id}" overlap.`,
          });
        }
      }
    }

    // 2. Arrow label pills vs Nodes & vs other Arrow label pills
    for (let i = 0; i < edgeLabelPills.length; i++) {
      const pill = edgeLabelPills[i];
      const pBox = boxOf(pill);
      for (const node of primaryNodes) {
        if (rectsOverlap(pBox, boxOf(node), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "edge_label_collision",
            aId: pill.id,
            bId: node.id,
            detail: `Arrow label "${pill.id}" overlaps node "${node.id}".`,
          });
        }
      }
      for (let j = i + 1; j < edgeLabelPills.length; j++) {
        if (rectsOverlap(pBox, boxOf(edgeLabelPills[j]), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "edge_label_collision",
            aId: pill.id,
            bId: edgeLabelPills[j].id,
            detail: `Arrow labels "${pill.id}" and "${edgeLabelPills[j].id}" overlap.`,
          });
        }
      }
    }

    // 3. Handwritten callout notes vs Nodes, Arrow Labels, and each other
    for (let i = 0; i < handwrittenTexts.length; i++) {
      const hn = handwrittenTexts[i];
      const hBox = boxOf(hn);
      for (const node of primaryNodes) {
        if (rectsOverlap(hBox, boxOf(node), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "handwritten_note_collision",
            aId: hn.id,
            bId: node.id,
            detail: `Handwritten note "${hn.id}" overlaps node "${node.id}".`,
          });
        }
      }
      for (const pill of edgeLabelPills) {
        if (rectsOverlap(hBox, boxOf(pill), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "handwritten_note_collision",
            aId: hn.id,
            bId: pill.id,
            detail: `Handwritten note "${hn.id}" overlaps arrow label "${pill.id}".`,
          });
        }
      }
      for (let j = i + 1; j < handwrittenTexts.length; j++) {
        if (rectsOverlap(hBox, boxOf(handwrittenTexts[j]), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "handwritten_note_collision",
            aId: hn.id,
            bId: handwrittenTexts[j].id,
            detail: `Handwritten notes "${hn.id}" and "${handwrittenTexts[j].id}" overlap.`,
          });
        }
      }
    }

    // 4. Mentor Explanation text elements vs each other, vs nodes, & vs arrow pills
    for (let i = 0; i < notesTexts.length; i++) {
      const nt = notesTexts[i];
      const nBox = boxOf(nt);
      for (let j = i + 1; j < notesTexts.length; j++) {
        if (rectsOverlap(nBox, boxOf(notesTexts[j]), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "notes_text_overlap",
            aId: nt.id,
            bId: notesTexts[j].id,
            detail: `Mentor notes "${nt.id}" and "${notesTexts[j].id}" overlap.`,
          });
        }
      }
      for (const node of primaryNodes) {
        if (rectsOverlap(nBox, boxOf(node), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: nt.id,
            bId: node.id,
            detail: `Mentor note "${nt.id}" overlaps diagram node "${node.id}".`,
          });
        }
      }
      for (const pill of edgeLabelPills) {
        if (rectsOverlap(nBox, boxOf(pill), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "edge_label_collision",
            aId: pill.id,
            bId: nt.id,
            detail: `Arrow label "${pill.id}" overlaps mentor note "${nt.id}".`,
          });
        }
      }
    }

    // 5. Diagram nodes & mentor notes vs Takeaway strip
    const takeawayBox = elById.get(`t${tNum}_takeaway_box`);
    if (takeawayBox) {
      const tBox = boxOf(takeawayBox);
      for (const node of primaryNodes) {
        if (rectsOverlap(boxOf(node), tBox, 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: node.id,
            bId: takeawayBox.id,
            detail: `Diagram node "${node.id}" overlaps Key Takeaway strip.`,
          });
        }
      }
      for (const nt of notesTexts) {
        if (rectsOverlap(boxOf(nt), tBox, 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: nt.id,
            bId: takeawayBox.id,
            detail: `Mentor note "${nt.id}" overlaps Key Takeaway strip.`,
          });
        }
      }
      for (const sf of sketchFrames) {
        if (rectsOverlap(boxOf(sf), tBox, 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: sf.id,
            bId: takeawayBox.id,
            detail: `Sketch "${sf.id}" overlaps Key Takeaway strip.`,
          });
        }
      }
      for (const wc of workedCards) {
        if (rectsOverlap(boxOf(wc), tBox, 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: wc.id,
            bId: takeawayBox.id,
            detail: `Worked example "${wc.id}" overlaps Key Takeaway strip.`,
          });
        }
      }
    }

    // 6. Visual Sketch frames & Worked Example cards vs primary nodes, arrow pills, mentor notes & each other
    const sectionBlocks = [...sketchFrames, ...workedCards];
    for (let i = 0; i < sectionBlocks.length; i++) {
      const blk = sectionBlocks[i];
      const bBox = boxOf(blk);
      for (let j = i + 1; j < sectionBlocks.length; j++) {
        if (rectsOverlap(bBox, boxOf(sectionBlocks[j]), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: blk.id,
            bId: sectionBlocks[j].id,
            detail: `Sketch/WorkedExample "${blk.id}" overlaps "${sectionBlocks[j].id}".`,
          });
        }
      }
      for (const node of primaryNodes) {
        if (rectsOverlap(bBox, boxOf(node), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: blk.id,
            bId: node.id,
            detail: `Sketch/WorkedExample "${blk.id}" overlaps diagram node "${node.id}".`,
          });
        }
      }
      for (const pill of edgeLabelPills) {
        if (rectsOverlap(bBox, boxOf(pill), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: blk.id,
            bId: pill.id,
            detail: `Sketch/WorkedExample "${blk.id}" overlaps arrow label "${pill.id}".`,
          });
        }
      }
      for (const nt of notesTexts) {
        if (rectsOverlap(bBox, boxOf(nt), 0)) {
          issues.push({
            topicNumber: tNum,
            kind: "section_overlap",
            aId: blk.id,
            bId: nt.id,
            detail: `Sketch/WorkedExample "${blk.id}" overlaps mentor note "${nt.id}".`,
          });
        }
      }
    }
  }

  return { ok: issues.length === 0, issues };
}
