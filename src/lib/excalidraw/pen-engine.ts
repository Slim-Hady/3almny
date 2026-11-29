import {
  EXCALIDRAW_PALETTE,
  type CompiledExcalidrawElement,
} from "@/lib/excalidraw/types";

export type PenToolMode = "sketch" | "write" | "highlight" | "arrow";
export type PenActiveZone = "diagram" | "notes" | "margin";

export interface PenTipState {
  sceneX: number;
  sceneY: number;
  color: string;
  mode: PenToolMode;
  phaseLabel: string;
  zone: PenActiveZone;
  active: boolean;
}

interface PenSegment {
  element: CompiledExcalidrawElement;
  startMs: number;
  endMs: number;
  mode: PenToolMode;
  zone: PenActiveZone;
  phaseLabel: string;
  color: string;
  /** Instant appearance (for background pills/cards before text writes inside them). */
  instant?: boolean;
}

export interface PenDrawSequence {
  segments: PenSegment[];
  totalDurationMs: number;
  /** Timestamp (ms) when the pen transitions from diagram into the Tutor's Notes pad, if any. */
  notesStartMs: number | null;
}

export interface PenSampleFrame {
  elements: CompiledExcalidrawElement[];
  penTip: PenTipState | null;
  activeZone: PenActiveZone;
  progress: number;
  done: boolean;
}

function classifyZone(el: CompiledExcalidrawElement): PenActiveZone {
  const source = el.customData?.source;
  const role = el.customData?.role;
  if (source === "ai_qa" || source === "ai_feedback" || role === "feedback") {
    return "margin";
  }
  if (
    role === "notes_heading" ||
    role === "board_note" ||
    role === "notes_paper"
  ) {
    return "notes";
  }
  return "diagram";
}

function resolvePenColor(el: CompiledExcalidrawElement): string {
  if (el.strokeColor && el.strokeColor !== "transparent") {
    return el.strokeColor;
  }
  return EXCALIDRAW_PALETTE.coral;
}

/**
 * Orders a step's (or Q&A/feedback card's) elements into authentic
 * Private Pen-and-Paper Mentor choreography:
 *   1. Core diagram shapes + their bound text (box -> write title/sublabel)
 *   2. Hand-drawn mini-doodles (stroke-by-stroke)
 *   3. Connector arrows/lines -> detached pill labels
 *   4. Real pencil/highlighter marks (underlines, circles, stars, highlights)
 *   5. Unboxed handwritten diagram callouts (pointer -> text)
 *   6. Ruled Tutor's Notes section (step dot + heading -> handwritten lines)
 */
export function buildPenDrawSequence(
  rawElements: CompiledExcalidrawElement[],
  options: {
    rate?: number;
    maxDurationMs?: number;
  } = {}
): PenDrawSequence {
  if (rawElements.length === 0) {
    return { segments: [], totalDurationMs: 0, notesStartMs: null };
  }

  const rate = Math.max(0.5, Math.min(2, options.rate ?? 1));
  const byId = new Map<string, CompiledExcalidrawElement>();
  const boundTextByContainer = new Map<string, CompiledExcalidrawElement[]>();

  for (const el of rawElements) {
    byId.set(el.id, el);
    if (el.type === "text" && el.containerId) {
      const list = boundTextByContainer.get(el.containerId) ?? [];
      list.push(el);
      boundTextByContainer.set(el.containerId, list);
    }
  }

  const ordered: CompiledExcalidrawElement[] = [];
  const added = new Set<string>();
  const pushWithBound = (el: CompiledExcalidrawElement) => {
    if (added.has(el.id)) return;
    added.add(el.id);
    ordered.push(el);
    for (const child of boundTextByContainer.get(el.id) ?? []) {
      if (!added.has(child.id)) {
        added.add(child.id);
        ordered.push(child);
      }
    }
  };

  // Bucket 1: Primary shapes, free_label nodes, outer Q&A/feedback cards
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    const role = el.customData?.role;
    if (
      role === "doodle" ||
      role === "edge_label" ||
      role === "pencil_mark" ||
      role === "handwritten_note" ||
      role === "notes_heading" ||
      role === "board_note"
    ) {
      continue;
    }
    if (el.type === "arrow" || el.type === "line") continue;
    pushWithBound(el);
  }

  // Bucket 2: Doodles (freedraw mini-sketches)
  for (const el of rawElements) {
    if (el.customData?.role === "doodle") pushWithBound(el);
  }

  // Bucket 3: Structural lines, arrows, and detached arrow label pills
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    const role = el.customData?.role;
    if (
      role === "pencil_mark" ||
      role === "handwritten_note" ||
      role === "notes_heading" ||
      role === "board_note"
    ) {
      continue;
    }
    if (el.type === "arrow" || el.type === "line") {
      pushWithBound(el);
    }
  }
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    if (el.customData?.role === "edge_label") pushWithBound(el);
  }

  // Bucket 4: Pencil/highlighter marks
  for (const el of rawElements) {
    if (el.customData?.role === "pencil_mark") pushWithBound(el);
  }

  // Bucket 5: Handwritten diagram callouts (pointer first, then text)
  for (const el of rawElements) {
    if (el.customData?.role === "handwritten_note" && el.type === "freedraw") {
      pushWithBound(el);
    }
  }
  for (const el of rawElements) {
    if (el.customData?.role === "handwritten_note") pushWithBound(el);
  }

  // Bucket 6: Ruled Tutor's Notes heading & handwritten lines
  for (const el of rawElements) {
    if (el.customData?.role === "notes_heading") pushWithBound(el);
  }
  for (const el of rawElements) {
    if (el.customData?.role === "board_note") pushWithBound(el);
  }

  // Catch-all for any remaining element (e.g. feedback flourish)
  for (const el of rawElements) {
    pushWithBound(el);
  }

  // Compute natural base durations per element
  const rawSegments: Array<{
    element: CompiledExcalidrawElement;
    durationMs: number;
    pauseAfterMs: number;
    mode: PenToolMode;
    zone: PenActiveZone;
    phaseLabel: string;
    color: string;
    instant: boolean;
  }> = [];

  for (const el of ordered) {
    const zone = classifyZone(el);
    const role = el.customData?.role;
    const color = resolvePenColor(el);
    const isHighlight =
      role === "pencil_mark" && el.strokeWidth >= 10 && el.opacity < 70;

    let durationMs = 240;
    let pauseAfterMs = 45;
    let mode: PenToolMode = "sketch";
    let phaseLabel = "Sketching diagram...";
    let instant = false;

    if (el.type === "freedraw") {
      const ptCount = el.points?.length ?? 2;
      if (isHighlight) {
        mode = "highlight";
        phaseLabel = "Highlighting key term...";
        durationMs = 340;
      } else if (role === "doodle") {
        mode = "sketch";
        phaseLabel = "Sketching doodle...";
        durationMs = Math.min(240, Math.max(110, ptCount * 16));
        pauseAfterMs = 20;
      } else if (role === "pencil_mark") {
        mode = "sketch";
        phaseLabel = "Marking key concept...";
        durationMs = Math.min(460, Math.max(240, ptCount * 18));
      } else {
        mode = "sketch";
        phaseLabel = zone === "margin" ? "Signing feedback..." : "Sketching pointer...";
        durationMs = 240;
      }
    } else if (el.type === "arrow" || el.type === "line") {
      mode = "arrow";
      phaseLabel = "Connecting ideas...";
      durationMs = el.type === "arrow" ? 360 : 180;
      pauseAfterMs = 35;
    } else if (el.type === "text") {
      const textLen = (el.text ?? "").length;
      mode = "write";
      if (zone === "notes") {
        phaseLabel = "Writing Tutor's Notes...";
        durationMs = Math.min(1050, Math.max(280, textLen * 13));
        pauseAfterMs = 70;
      } else if (zone === "margin") {
        phaseLabel =
          el.customData?.source === "ai_feedback"
            ? "Writing mentor review..."
            : "Writing Q&A note...";
        durationMs = Math.min(820, Math.max(220, textLen * 11));
        pauseAfterMs = 55;
      } else if (role === "edge_label") {
        phaseLabel = "Labeling arrow...";
        durationMs = Math.min(340, Math.max(150, textLen * 12));
        pauseAfterMs = 35;
      } else if (role === "handwritten_note") {
        phaseLabel = "Jotting margin note...";
        durationMs = Math.min(620, Math.max(240, textLen * 12));
        pauseAfterMs = 50;
      } else {
        phaseLabel = "Labeling concept...";
        durationMs = Math.min(540, Math.max(200, textLen * 10));
        pauseAfterMs = 45;
      }
    } else {
      // Rectangle / diamond / ellipse container
      const isPillOrCardBg =
        role === "edge_label" ||
        el.id.endsWith("_card") ||
        el.id.endsWith("_note_dot");
      mode = "sketch";
      phaseLabel =
        zone === "margin"
          ? "Opening note card..."
          : zone === "notes"
            ? "Writing Tutor's Notes..."
            : "Drawing box...";
      durationMs = isPillOrCardBg ? 120 : 280;
      pauseAfterMs = isPillOrCardBg ? 15 : 30;
      instant = isPillOrCardBg;
    }

    rawSegments.push({
      element: el,
      durationMs,
      pauseAfterMs,
      mode,
      zone,
      phaseLabel,
      color,
      instant,
    });
  }

  // Scale timing smoothly by playback rate and cap max total duration so pen stays crisp & lively
  const rawTotal = rawSegments.reduce(
    (sum, s) => sum + s.durationMs + s.pauseAfterMs,
    0
  );
  const maxDur = (options.maxDurationMs ?? 6800) / rate;
  const baseScale = 1 / rate;
  const scale =
    rawTotal * baseScale > maxDur && rawTotal > 0
      ? maxDur / rawTotal
      : baseScale;

  const segments: PenSegment[] = [];
  let cursor = 0;
  let notesStartMs: number | null = null;

  for (const seg of rawSegments) {
    const dur = Math.max(60, Math.round(seg.durationMs * scale));
    const pause = Math.round(seg.pauseAfterMs * scale);
    if (notesStartMs === null && seg.zone === "notes") {
      notesStartMs = cursor;
    }
    segments.push({
      element: seg.element,
      startMs: cursor,
      endMs: cursor + dur,
      mode: seg.mode,
      zone: seg.zone,
      phaseLabel: seg.phaseLabel,
      color: seg.color,
      instant: seg.instant,
    });
    cursor += dur + pause;
  }

  return {
    segments,
    totalDurationMs: Math.max(1, cursor),
    notesStartMs,
  };
}

function interpolatePolyline(
  points: Array<[number, number]>,
  t: number
): { sliced: Array<[number, number]>; tip: [number, number] } {
  if (points.length <= 1) {
    const pt = points[0] ?? [0, 0];
    return { sliced: [pt, [pt[0] + 0.5, pt[1] + 0.5]], tip: pt };
  }

  const clamped = Math.max(0.02, Math.min(1, t));
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(
      points[i + 1][0] - points[i][0],
      points[i + 1][1] - points[i][1]
    );
    segLens.push(len);
    total += len;
  }

  const target = clamped * Math.max(1e-4, total);
  const out: Array<[number, number]> = [points[0]];
  let acc = 0;

  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (acc + len < target) {
      out.push(points[i + 1]);
      acc += len;
    } else {
      const localT = len > 1e-4 ? (target - acc) / len : 1;
      const tip: [number, number] = [
        Math.round((points[i][0] + (points[i + 1][0] - points[i][0]) * localT) * 10) / 10,
        Math.round((points[i][1] + (points[i + 1][1] - points[i][1]) * localT) * 10) / 10,
      ];
      out.push(tip);
      return { sliced: out, tip };
    }
  }

  const last = points[points.length - 1];
  return { sliced: out.length >= 2 ? out : [points[0], last], tip: last };
}

function computePartialTextAndTip(
  el: CompiledExcalidrawElement,
  t: number
): { partialText: string; tipX: number; tipY: number } {
  const full = el.text ?? "";
  if (!full) {
    return { partialText: "", tipX: el.x, tipY: el.y + el.height / 2 };
  }

  const clamped = Math.max(0.04, Math.min(1, t));
  const count = Math.max(1, Math.min(full.length, Math.ceil(full.length * clamped)));
  const partialText = full.slice(0, count);

  const fullLines = full.split("\n");
  const partialLines = partialText.split("\n");
  const lineIdx = Math.max(0, partialLines.length - 1);
  const currentLineStr = partialLines[lineIdx] ?? "";
  const fullLineLen = Math.max(1, (fullLines[lineIdx] ?? currentLineStr).length);
  const lineFrac = Math.min(1, currentLineStr.length / fullLineLen);

  const fontSize = el.fontSize ?? 15;
  const lineStep = fontSize * (el.lineHeight ?? 1.25);

  const lineWidthEst = Math.min(el.width, fullLineLen * fontSize * 0.62);
  const lineStartX =
    el.textAlign === "center"
      ? el.x + Math.max(0, (el.width - lineWidthEst) / 2)
      : el.x;
  const totalTextH = fullLines.length * lineStep;
  const blockStartY =
    el.verticalAlign === "middle"
      ? el.y + Math.max(0, (el.height - totalTextH) / 2)
      : el.y;

  const tipX = lineStartX + lineWidthEst * lineFrac;
  const tipY = blockStartY + lineIdx * lineStep + fontSize * 0.82;

  return { partialText, tipX, tipY };
}

function computeBoxTraceTip(
  el: CompiledExcalidrawElement,
  t: number
): { tipX: number; tipY: number } {
  // Trace pen briskly around perimeter: top -> right -> bottom -> left
  const p = Math.max(0, Math.min(1, t)) * 4;
  if (p < 1) {
    return { tipX: el.x + el.width * p, tipY: el.y };
  }
  if (p < 2) {
    return { tipX: el.x + el.width, tipY: el.y + el.height * (p - 1) };
  }
  if (p < 3) {
    return { tipX: el.x + el.width * (1 - (p - 2)), tipY: el.y + el.height };
  }
  return { tipX: el.x, tipY: el.y + el.height * (1 - (p - 3)) };
}

/**
 * Samples the PenDrawSequence at `elapsedMs`, returning the live progressively-drawn
 * Excalidraw elements + the exact scene coordinate of the pen nib!
 */
export function samplePenSequenceAt(
  sequence: PenDrawSequence,
  elapsedMs: number
): PenSampleFrame {
  if (sequence.segments.length === 0) {
    return {
      elements: [],
      penTip: null,
      activeZone: "diagram",
      progress: 1,
      done: true,
    };
  }

  const done = elapsedMs >= sequence.totalDurationMs;
  if (done) {
    return {
      elements: sequence.segments.map((s) => s.element),
      penTip: null,
      activeZone: sequence.segments[sequence.segments.length - 1].zone,
      progress: 1,
      done: true,
    };
  }

  const outElements: CompiledExcalidrawElement[] = [];
  let penTip: PenTipState | null = null;
  let activeZone: PenActiveZone = "diagram";
  // Deterministic frame tick so Excalidraw's canvas cache repaints growing elements cleanly
  const frameTick = Math.max(1, Math.floor(elapsedMs / 16));

  for (const seg of sequence.segments) {
    if (elapsedMs < seg.startMs) {
      break;
    }

    if (elapsedMs >= seg.endMs || seg.instant) {
      outElements.push(seg.element);
      activeZone = seg.zone;
      // Keep pen resting near the latest completed element during micro-pauses between segments
      if (elapsedMs < seg.endMs + 140) {
        penTip = {
          sceneX: seg.element.x + seg.element.width,
          sceneY: seg.element.y + seg.element.height * 0.5,
          color: seg.color,
          mode: seg.mode,
          phaseLabel: seg.phaseLabel,
          zone: seg.zone,
          active: false,
        };
      }
      continue;
    }

    // Active element currently being sketched / written!
    const rawT =
      (elapsedMs - seg.startMs) / Math.max(1, seg.endMs - seg.startMs);
    const t = Math.max(0.02, Math.min(1, rawT));
    const el = seg.element;
    activeZone = seg.zone;

    if (el.type === "freedraw" && el.points && el.points.length >= 2) {
      const { sliced, tip } = interpolatePolyline(el.points, t);
      const partialPressures = el.pressures
        ? sliced.map((_, i) => el.pressures![Math.min(i, el.pressures!.length - 1)])
        : undefined;
      outElements.push({
        ...el,
        points: sliced,
        ...(partialPressures ? { pressures: partialPressures } : {}),
        version: el.version + frameTick,
        versionNonce: (el.versionNonce + frameTick * 17) | 0,
      });
      penTip = {
        sceneX: el.x + tip[0],
        sceneY: el.y + tip[1],
        color: seg.color,
        mode: seg.mode,
        phaseLabel: seg.phaseLabel,
        zone: seg.zone,
        active: true,
      };
    } else if (
      (el.type === "arrow" || el.type === "line") &&
      el.points &&
      el.points.length >= 2
    ) {
      const { sliced, tip } = interpolatePolyline(el.points, t);
      outElements.push({
        ...el,
        points: sliced,
        endBinding: t > 0.92 ? el.endBinding : null,
        version: el.version + frameTick,
        versionNonce: (el.versionNonce + frameTick * 17) | 0,
      });
      penTip = {
        sceneX: el.x + tip[0],
        sceneY: el.y + tip[1],
        color: seg.color,
        mode: seg.mode,
        phaseLabel: seg.phaseLabel,
        zone: seg.zone,
        active: true,
      };
    } else if (el.type === "text") {
      const { partialText, tipX, tipY } = computePartialTextAndTip(el, t);
      outElements.push({
        ...el,
        text: partialText,
        originalText: partialText,
        version: el.version + frameTick,
        versionNonce: (el.versionNonce + frameTick * 17) | 0,
      });
      penTip = {
        sceneX: tipX,
        sceneY: tipY,
        color: seg.color,
        mode: seg.mode,
        phaseLabel: seg.phaseLabel,
        zone: seg.zone,
        active: true,
      };
    } else {
      // Shape box fading in while pen traces its outline
      const { tipX, tipY } = computeBoxTraceTip(el, t);
      outElements.push({
        ...el,
        opacity: Math.max(20, Math.round(el.opacity * (0.25 + 0.75 * t))),
        version: el.version + frameTick,
        versionNonce: (el.versionNonce + frameTick * 17) | 0,
      });
      penTip = {
        sceneX: tipX,
        sceneY: tipY,
        color: seg.color,
        mode: seg.mode,
        phaseLabel: seg.phaseLabel,
        zone: seg.zone,
        active: true,
      };
    }
  }

  return {
    elements: outElements,
    penTip,
    activeZone,
    progress: Math.max(0, Math.min(1, elapsedMs / sequence.totalDurationMs)),
    done: false,
  };
}
