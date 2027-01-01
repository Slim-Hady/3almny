import {
  EXCALIDRAW_PALETTE,
  type AlmyStageMood,
  type BoardBounds,
  type CompiledBeatSlice,
  type CompiledExcalidrawElement,
} from "@/lib/excalidraw/types";

export type PenToolMode = "sketch" | "write" | "highlight" | "arrow" | "point";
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
/**
 * Voice-mirroring pen order: heading -> core sketch -> supporting boxes/labels
 * -> arrows -> notes -> worked example -> marks. Shared by full-step and
 * per-beat sequences so chunking never reorders the choreography.
 */
export function orderElementsForPen(
  rawElements: CompiledExcalidrawElement[]
): CompiledExcalidrawElement[] {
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

  // Authentic Pen-and-Paper Private Mentor Choreography inside each Step Band.
  // Order mirrors the voice: heading -> core sketch visual -> supporting boxes/labels
  // -> arrows -> handwritten notes -> worked example -> emphasis marks.
  // (Voice sentence 1 always names the sketch, so the sketch draws FIRST.)

  // Bucket 0: Step heading & band badge (always written first!)
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    if (el.customData?.role === "notes_heading") pushWithBound(el);
  }

  // Bucket 0b: Subtle drop shadows & card backings FIRST so they sit cleanly underneath ink
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    if (el.customData?.role === "shadow") pushWithBound(el);
  }

  // Bucket 1: Rich real-lecture visual sketch FIRST (frame -> axes/cells -> curves/strokes -> labels)
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    if (el.customData?.role === "sketch") pushWithBound(el);
  }

  // Bucket 2: Primary shapes, free_label nodes, outer Q&A/feedback cards
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    const role = el.customData?.role;
    if (
      role === "shadow" ||
      role === "doodle" ||
      role === "sketch" ||
      role === "worked_example" ||
      role === "edge_label" ||
      role === "pencil_mark" ||
      role === "handwritten_note" ||
      role === "notes_heading" ||
      role === "board_note" ||
      role === "notes_paper"
    ) {
      continue;
    }
    if (el.type === "arrow" || el.type === "line") continue;
    pushWithBound(el);
  }

  // Bucket 3: Doodles (freedraw mini-sketches)
  for (const el of rawElements) {
    if (el.customData?.role === "doodle") pushWithBound(el);
  }

  // Bucket 4: Structural lines, arrows, and detached arrow label pills
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    const role = el.customData?.role;
    if (
      role === "sketch" ||
      role === "worked_example" ||
      role === "pencil_mark" ||
      role === "handwritten_note" ||
      role === "notes_heading" ||
      role === "board_note" ||
      role === "notes_paper"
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

  // Bucket 5: Right-lane handwritten mentor explanation notes (written right beside the sketch!)
  for (const el of rawElements) {
    if (el.customData?.role === "notes_paper") pushWithBound(el);
  }
  for (const el of rawElements) {
    if (el.customData?.role === "board_note") pushWithBound(el);
  }

  // Bucket 6: Handwritten diagram callouts (pointer first, then text)
  for (const el of rawElements) {
    if (el.customData?.role === "handwritten_note" && el.type === "freedraw") {
      pushWithBound(el);
    }
  }
  for (const el of rawElements) {
    if (el.customData?.role === "handwritten_note") pushWithBound(el);
  }

  // Bucket 7: Step-by-step Worked Example card (Given -> Step 1..N Work + Why -> Final Answer + flourish)
  for (const el of rawElements) {
    if (el.type === "text" && el.containerId) continue;
    if (el.customData?.role === "worked_example") pushWithBound(el);
  }

  // Bucket 8: Pencil/highlighter emphasis marks (underlines, circles, highlights, stars)
  for (const el of rawElements) {
    if (el.customData?.role === "pencil_mark") pushWithBound(el);
  }

  // Catch-all for any remaining element (e.g. feedback flourish)
  for (const el of rawElements) {
    pushWithBound(el);
  }

  return ordered;
}

export function buildPenDrawSequence(
  rawElements: CompiledExcalidrawElement[],
  options: {
    rate?: number;
    maxDurationMs?: number;
    /** When set (audio-locked walkthrough), stretch pen so it finishes with the voice. */
    targetDurationMs?: number;
  } = {}
): PenDrawSequence {
  if (rawElements.length === 0) {
    return { segments: [], totalDurationMs: 0, notesStartMs: null };
  }

  const rate = Math.max(0.5, Math.min(2, options.rate ?? 1));
  const ordered = orderElementsForPen(rawElements);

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

    if (role === "notes_heading") {
      // Section/step headings are pre-written instantly, never "drawn" over
      // 30% of a spoken beat (that made the pen look disconnected from speech).
      mode = "write";
      phaseLabel = "Setting up section heading...";
      durationMs = 8;
      pauseAfterMs = 0;
      instant = true;
    } else if (el.type === "freedraw") {
      const ptCount = el.points?.length ?? 2;
      if (isHighlight) {
        mode = "highlight";
        phaseLabel = "Highlighting key term...";
        durationMs = Math.min(900, Math.max(320, ptCount * 30));
        pauseAfterMs = 90;
      } else if (role === "sketch") {
        mode = "sketch";
        phaseLabel = "Drawing lecture sketch...";
        durationMs = Math.min(1400, Math.max(520, ptCount * 30));
        pauseAfterMs = 110;
      } else if (role === "worked_example") {
        mode = "sketch";
        phaseLabel = "Underlining final answer...";
        durationMs = 720;
        pauseAfterMs = 90;
      } else if (role === "doodle") {
        mode = "sketch";
        phaseLabel = "Sketching doodle...";
        durationMs = Math.min(700, Math.max(320, ptCount * 30));
        pauseAfterMs = 80;
      } else if (role === "pencil_mark") {
        mode = "sketch";
        phaseLabel = "Marking key concept...";
        durationMs = Math.min(1100, Math.max(560, ptCount * 34));
        pauseAfterMs = 90;
      } else {
        mode = "sketch";
        phaseLabel = zone === "margin" ? "Signing feedback..." : "Sketching pointer...";
        durationMs = 520;
        pauseAfterMs = 70;
      }
    } else if (el.type === "arrow" || el.type === "line") {
      if (role === "notes_paper" || (role === "worked_example" && el.id.includes("_div"))) {
        mode = "sketch";
        phaseLabel = role === "worked_example" ? "Solving worked example..." : "Writing Tutor's Notes...";
        durationMs = 8;
        pauseAfterMs = 0;
        instant = true;
      } else if (role === "sketch") {
        mode = "arrow";
        phaseLabel = "Sketching axes & links...";
        durationMs = el.type === "arrow" ? 680 : 380;
        pauseAfterMs = 90;
      } else {
        mode = "arrow";
        phaseLabel = "Connecting ideas...";
        durationMs = el.type === "arrow" ? 820 : 420;
        pauseAfterMs = 110;
      }
    } else if (el.type === "text") {
      const textLen = (el.text ?? "").length;
      mode = "write";
      if (role === "worked_example") {
        phaseLabel = "Solving worked example...";
        durationMs = Math.min(3200, Math.max(700, textLen * 38));
        pauseAfterMs = 140;
      } else if (role === "sketch") {
        phaseLabel = "Labeling sketch...";
        durationMs = Math.min(1800, Math.max(520, textLen * 34));
        pauseAfterMs = 110;
      } else if (zone === "notes") {
        phaseLabel = "Writing Tutor's Notes...";
        durationMs = Math.min(3800, Math.max(900, textLen * 36));
        pauseAfterMs = 170;
      } else if (zone === "margin") {
        phaseLabel =
          el.customData?.source === "ai_feedback"
            ? "Writing mentor review..."
            : "Writing Q&A note...";
        durationMs = Math.min(3000, Math.max(800, textLen * 34));
        pauseAfterMs = 140;
      } else if (role === "edge_label") {
        phaseLabel = "Labeling arrow...";
        durationMs = Math.min(1400, Math.max(560, textLen * 36));
        pauseAfterMs = 110;
      } else if (role === "handwritten_note") {
        phaseLabel = "Jotting margin note...";
        durationMs = Math.min(2400, Math.max(800, textLen * 36));
        pauseAfterMs = 130;
      } else {
        phaseLabel = "Labeling concept...";
        durationMs = Math.min(2200, Math.max(700, textLen * 34));
        pauseAfterMs = 120;
      }
    } else {
      // Rectangle / diamond / ellipse container
      const isShadowOrInstant =
        role === "shadow" ||
        role === "edge_label" ||
        role === "notes_paper" ||
        el.id.endsWith("_card") ||
        el.id.endsWith("_sk_frame") ||
        el.id.endsWith("_canvas") ||
        el.id.endsWith("_badge") ||
        el.id.endsWith("_note_dot");
      mode = "sketch";
      phaseLabel =
        role === "worked_example"
          ? "Solving worked example..."
          : role === "sketch"
            ? "Sketching lecture visual..."
            : role === "chip"
              ? "Adding sub-component..."
              : zone === "margin"
                ? "Opening note card..."
                : zone === "notes"
                  ? "Writing Tutor's Notes..."
                  : "Drawing box...";
      durationMs =
        role === "shadow"
          ? 4
          : isShadowOrInstant
            ? 80
            : role === "chip"
              ? 240
              : role === "sketch" || role === "worked_example"
                ? 360
                : 480;
      pauseAfterMs = role === "shadow" ? 0 : isShadowOrInstant ? 10 : 55;
      instant = isShadowOrInstant;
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

  // Human-speed pen: scale to voice duration when audio-locked so pen + voice
  // finish together. Otherwise cap for snappy manual Q&A / feedback cards.
  const rawTotal = rawSegments.reduce(
    (sum, s) => sum + s.durationMs + s.pauseAfterMs,
    0
  );
  const baseScale = 1 / rate;
  let scale = baseScale;
  if (options.targetDurationMs && options.targetDurationMs > 0 && rawTotal > 0) {
    const target = Math.max(2800, options.targetDurationMs) / rate;
    scale = target / rawTotal;
    // Clamp wild stretches: never faster than 0.6x human, never slower than 3.5x drag
    scale = Math.max(0.6, Math.min(3.5, scale));
  } else {
    const maxDur = (options.maxDurationMs ?? 6800) / rate;
    if (rawTotal * baseScale > maxDur && rawTotal > 0) {
      scale = maxDur / rawTotal;
    }
  }

  const segments: PenSegment[] = [];
  let cursor = 0;
  let notesStartMs: number | null = null;

  for (const seg of rawSegments) {
    const dur = seg.instant
      ? Math.max(6, Math.round(seg.durationMs * scale))
      : Math.max(60, Math.round(seg.durationMs * scale));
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

const BEAT_ALLOC_STOPWORDS = new Set([
  "about", "after", "again", "being", "between", "clearly", "concept",
  "core", "correctly", "explain", "explains", "from", "have", "identifies",
  "into", "main", "more", "other", "should", "shows", "student", "that",
  "their", "them", "then", "these", "they", "this", "through", "under",
  "using", "what", "when", "where", "which", "while", "with", "board",
  "notes", "sketch", "diagram", "example", "measure", "measures",
]);

const BEAT_EXAMPLE_KEYWORDS =
  /\b(example|imagine|picture|say you|suppose|for instance|like a|think of|shop|train|ticket|login|greenhouse|mailbox|apartment)\b/i;

function beatAllocKeywords(text: string): string[] {
  return Array.from(
    new Set(
      (text ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !BEAT_ALLOC_STOPWORDS.has(w))
    )
  );
}

/**
 * Groups pen-ordered elements into bound units (box + its label stay in the
 * SAME beat) so the pen never draws a box in one sentence and its name in
 * another — the #1 "two persons" distraction.
 */
function groupBoundUnits(
  ordered: CompiledExcalidrawElement[]
): CompiledExcalidrawElement[][] {
  const units: CompiledExcalidrawElement[][] = [];
  const consumed = new Set<string>();
  const byContainer = new Map<string, CompiledExcalidrawElement[]>();
  for (const el of ordered) {
    if (el.type === "text" && el.containerId) {
      const list = byContainer.get(el.containerId) ?? [];
      list.push(el);
      byContainer.set(el.containerId, list);
    }
  }
  for (const el of ordered) {
    if (consumed.has(el.id)) continue;
    if (el.type === "text" && el.containerId) continue; // attached below
    consumed.add(el.id);
    const unit = [el];
    for (const child of byContainer.get(el.id) ?? []) {
      if (!consumed.has(child.id)) {
        consumed.add(child.id);
        unit.push(child);
      }
    }
    units.push(unit);
  }
  // Orphan bound texts (container dropped) still draw.
  for (const el of ordered) {
    if (!consumed.has(el.id)) {
      consumed.add(el.id);
      units.push([el]);
    }
  }
  return units;
}

export interface BeatDrawChunk {
  elements: CompiledExcalidrawElement[];
  sequence: PenDrawSequence;
  focusBounds?: BoardBounds;
  pointTargetBounds?: BoardBounds;
  penPhaseLabel?: string;
  mood?: AlmyStageMood;
}

/**
 * First-class 1-to-1 Beat-Locked Choreography (`v8_mentor_beats`):
 * Uses the exact `compiledBeats[i].elementIds` emitted by `beat-compiler.ts`
 * with ZERO heuristic guessing! Every spoken sentence draws ONLY its exact visual.
 */
export function buildCompiledBeatDrawSequences(
  compiledBeats: CompiledBeatSlice[],
  elementMap: Map<string, CompiledExcalidrawElement>,
  options: {
    rate?: number;
    startBeat?: number;
    alreadyDrawnIds?: Set<string>;
  } = {}
): BeatDrawChunk[] {
  const start = Math.max(0, options.startBeat ?? 0);
  const drawn = options.alreadyDrawnIds;
  const slice = compiledBeats.slice(start);

  return slice.map((beat) => {
    const els: CompiledExcalidrawElement[] = [];
    for (const id of beat.elementIds) {
      if (drawn && drawn.has(id)) continue;
      const el = elementMap.get(id);
      if (el) els.push(el);
    }

    // Preserve natural compiler order (heading -> shadow -> card -> text -> chips -> arrows -> marks)
    const seq = buildPenDrawSequence(els, {
      rate: options.rate ?? 1,
      targetDurationMs: Math.max(1600, Math.round(beat.say.length * 48)),
    });

    return {
      elements: els,
      sequence: seq,
      focusBounds: beat.focusBounds,
      pointTargetBounds: beat.pointTargetBounds,
      penPhaseLabel: beat.penPhaseLabel,
      mood: beat.mood,
    };
  });
}

/**
 * Legacy fallback chunking (only for older cached plans without `compiledBeats`).
 */
export function buildBeatDrawSequences(
  rawElements: CompiledExcalidrawElement[],
  beats: string[],
  options: { rate?: number } = {}
): BeatDrawChunk[] {
  const ordered = orderElementsForPen(rawElements);
  if (ordered.length === 0 || beats.length === 0) {
    return beats.map(() => ({
      elements: [],
      sequence: { segments: [], totalDurationMs: 0, notesStartMs: null },
    }));
  }
  if (beats.length === 1) {
    return [
      {
        elements: ordered,
        sequence: buildPenDrawSequence(ordered, {
          rate: options.rate ?? 1,
          targetDurationMs: Math.max(
            2800,
            Math.round(beats[0].length * 52)
          ),
        }),
      },
    ];
  }

  const isWorked = (el: CompiledExcalidrawElement) =>
    el.customData?.role === "worked_example";
  const isSketch = (el: CompiledExcalidrawElement) =>
    el.customData?.role === "sketch";
  const isExampleNote = (el: CompiledExcalidrawElement) =>
    el.customData?.role === "board_note" &&
    /example|e\.g\.|imagine|shop|train|login|greenhouse|mailbox|10 minute|30°C/i.test(
      el.text ?? ""
    );

  const units = groupBoundUnits(ordered);

  const unitRole = (
    unit: CompiledExcalidrawElement[]
  ): "worked" | "sketch" | "example" | "free" => {
    if (unit.some(isWorked)) return "worked";
    if (unit.some(isSketch)) return "sketch";
    if (
      unit.some(
        (el) =>
          el.customData?.role === "board_note" &&
          /example|e\.g\.|imagine|shop|train|login|greenhouse|mailbox|10 minute|30°C/i.test(
            el.text ?? ""
          )
      )
    )
      return "example";
    return "free";
  };

  // Find the beat telling the example story (digits or example keywords), else middle-last.
  let exampleBeat = -1;
  for (let i = 0; i < beats.length; i += 1) {
    if (/\d/.test(beats[i]) && BEAT_EXAMPLE_KEYWORDS.test(beats[i])) {
      exampleBeat = i;
      break;
    }
  }
  if (exampleBeat === -1) {
    for (let i = 0; i < beats.length; i += 1) {
      if (BEAT_EXAMPLE_KEYWORDS.test(beats[i]) || /\d/.test(beats[i])) {
        exampleBeat = i;
      }
    }
  }
  if (exampleBeat === -1) exampleBeat = Math.max(0, beats.length - 2);

  const beatKeywordSets = beats.map((b) => new Set(beatAllocKeywords(b)));
  const beatWordLists = beats.map((b) =>
    (b ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4)
  );
  const unitKeywords = units.map((u) =>
    beatAllocKeywords(
      u.map((el) => el.text ?? (el as { name?: string }).name ?? "").join(" ")
    )
  );

  const chunks: CompiledExcalidrawElement[][] = beats.map(() => []);
  const lastBeat = beats.length - 1;

  units.forEach((unit, ui) => {
    const role = unitRole(unit);
    // Structural pins (voice contract: sketch first sentence, worked example last).
    if (role === "sketch") {
      chunks[0].push(...unit);
      return;
    }
    if (role === "worked") {
      chunks[lastBeat].push(...unit);
      return;
    }
    if (role === "example") {
      chunks[exampleBeat].push(...unit);
      return;
    }
    // Free units: the beat sharing the most words draws them — so the pen
    // writes "Task success" exactly while the voice says "Task success".
    // Numbers and acronyms (SUS, 30°C, 102) count triple.
    const kws = unitKeywords[ui];
    let best = -1;
    let bestScore = 0;
    const unitText = unit
      .map((el) => el.text ?? "")
      .join(" ")
      .toLowerCase();
    const bonusTokens = Array.from(
      new Set((unitText.match(/\b\d[\w°%]*\b|\b[a-z]{2,5}\b/g) ?? []).filter(
        (t) => /\d/.test(t) || /^[A-Z]{2,}$/i.test(t)
      ))
    );
    beats.forEach((beat, bi) => {
      const set = beatKeywordSets[bi];
      const words = beatWordLists[bi];
      let score = 0;
      for (const kw of kws) {
        if (set.has(kw)) {
          score += 1;
          continue;
        }
        // Stem-tolerant: attitudinal ~ attitude, measures ~ measuring.
        if (
          kw.length >= 5 &&
          words.some(
            (w) => w.length >= 5 && w.slice(0, 5) === kw.slice(0, 5)
          )
        ) {
          score += 1;
        }
      }
      const lowerBeat = beat.toLowerCase();
      for (const tok of bonusTokens)
        if (lowerBeat.includes(tok.toLowerCase())) score += 3;
      // Gentle positional prior keeps global order stable on ties.
      const posPrior =
        0.5 - Math.abs(bi / Math.max(1, beats.length - 1) - ui / Math.max(1, units.length - 1));
      score += posPrior * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = bi;
      }
    });
    // No shared words (score 0): fall back to positional home so nothing is dropped.
    if (best === -1 || bestScore <= 0) {
      best = Math.min(
        beats.length - 1,
        Math.floor((ui / Math.max(1, units.length)) * beats.length)
      );
    }
    chunks[best].push(...unit);
  });

  return beats.map((beat, i) => ({
    elements: chunks[i],
    sequence: buildPenDrawSequence(chunks[i], {
      rate: options.rate ?? 1,
      targetDurationMs: Math.max(1800, Math.round(beat.length * 52)),
    }),
  }));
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

/**
 * Samples the pen animation locked directly to a 0..1 audio playback progress fraction
 * so voice narration and pen writing move in exact parallel!
 * Completes the beat's ink cleanly by ~88% of the sentence so the student gets a
 * crisp visual beat to absorb the finished sketch as the mentor finishes speaking.
 */
export function samplePenSequenceByFraction(
  sequence: PenDrawSequence,
  fraction: number
): PenSampleFrame {
  const clamped = Math.max(0, Math.min(1, fraction));
  // Keep the pen locked to the full spoken beat (no 12% early finish) so fast
  // narration can never make the ink race ahead of the explanation.
  const paced = clamped;
  if (paced >= 0.995) {
    return samplePenSequenceAt(sequence, sequence.totalDurationMs);
  }
  return samplePenSequenceAt(sequence, paced * sequence.totalDurationMs);
}
