import {
  EXCALIDRAW_LIMITS,
  EXCALIDRAW_SCHEMA_VERSION,
  VISUAL_PATTERNS,
  type ExcalidrawEdgeSpec,
  type ExcalidrawNodeSpec,
  type ExcalidrawStepSpec,
  type ExcalidrawTeachingPlan,
  type ExcalidrawTopicSpec,
  type QuickPopCheck,
  type VisualPattern,
  type WrittenCheck,
} from "@/lib/excalidraw/types";

export interface RawExcalidrawSlideInput {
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

export interface PreparedExcalidrawSlide {
  slideNumbers: number[];
  rawText: string;
  equationsLatex: string[];
  tablesMarkdown: string[];
  diagramDescription: string;
}

export interface PrepareExcalidrawSlidesResult {
  mergedSlides: PreparedExcalidrawSlide[];
  skippedSlideNumbers: number[];
}

const LOGISTICS_TITLE_REGEX =
  /^(grading|grading policy|syllabus|office hours|attendance|attendance policy|thank you|thanks|q&a|questions\??|references|bibliography|logistics|course logistics|reading list|announcements|administrivia|contact info|homework policy)$/i;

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
  n: "ⁿ",
  i: "ⁱ",
  k: "ᵏ",
  t: "ᵗ",
  "*": "*",
};

const LATEX_SYMBOL_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\mathbb\{E\}/g, "𝔼"],
  [/\\mathbb\{R\}/g, "ℝ"],
  [/\\mathbb\{N\}/g, "ℕ"],
  [/\\mathbb\{Z\}/g, "ℤ"],
  [/\\mathbb\{P\}/g, "ℙ"],
  [/\\arg\s*\\max(?![A-Za-z])/g, "argmax"],
  [/\\arg\s*\\min(?![A-Za-z])/g, "argmin"],
  [/\\argmax(?![A-Za-z])/g, "argmax"],
  [/\\argmin(?![A-Za-z])/g, "argmin"],
  [/\\alpha(?![A-Za-z])/g, "α"],
  [/\\beta(?![A-Za-z])/g, "β"],
  [/\\gamma(?![A-Za-z])/g, "γ"],
  [/\\Gamma(?![A-Za-z])/g, "Γ"],
  [/\\delta(?![A-Za-z])/g, "δ"],
  [/\\Delta(?![A-Za-z])/g, "Δ"],
  [/\\varepsilon(?![A-Za-z])/g, "ε"],
  [/\\epsilon(?![A-Za-z])/g, "ε"],
  [/\\zeta(?![A-Za-z])/g, "ζ"],
  [/\\eta(?![A-Za-z])/g, "η"],
  [/\\theta(?![A-Za-z])/g, "θ"],
  [/\\Theta(?![A-Za-z])/g, "Θ"],
  [/\\lambda(?![A-Za-z])/g, "λ"],
  [/\\Lambda(?![A-Za-z])/g, "Λ"],
  [/\\mu(?![A-Za-z])/g, "μ"],
  [/\\nu(?![A-Za-z])/g, "ν"],
  [/\\xi(?![A-Za-z])/g, "ξ"],
  [/\\pi(?![A-Za-z])/g, "π"],
  [/\\Pi(?![A-Za-z])/g, "Π"],
  [/\\rho(?![A-Za-z])/g, "ρ"],
  [/\\sigma(?![A-Za-z])/g, "σ"],
  [/\\Sigma(?![A-Za-z])/g, "Σ"],
  [/\\tau(?![A-Za-z])/g, "τ"],
  [/\\varphi(?![A-Za-z])/g, "φ"],
  [/\\phi(?![A-Za-z])/g, "φ"],
  [/\\Phi(?![A-Za-z])/g, "Φ"],
  [/\\chi(?![A-Za-z])/g, "χ"],
  [/\\psi(?![A-Za-z])/g, "ψ"],
  [/\\Psi(?![A-Za-z])/g, "Ψ"],
  [/\\omega(?![A-Za-z])/g, "ω"],
  [/\\Omega(?![A-Za-z])/g, "Ω"],
  [/\\sum(?![A-Za-z])/g, "Σ"],
  [/\\prod(?![A-Za-z])/g, "Π"],
  [/\\int(?![A-Za-z])/g, "∫"],
  [/\\infty(?![A-Za-z])/g, "∞"],
  [/\\partial(?![A-Za-z])/g, "∂"],
  [/\\nabla(?![A-Za-z])/g, "∇"],
  [/\\approx(?![A-Za-z])/g, "≈"],
  [/\\equiv(?![A-Za-z])/g, "≡"],
  [/\\neq(?![A-Za-z])|\\ne(?![A-Za-z])/g, "≠"],
  [/\\leq(?![A-Za-z])|\\le(?![A-Za-z])/g, "≤"],
  [/\\geq(?![A-Za-z])|\\ge(?![A-Za-z])/g, "≥"],
  [/\\times(?![A-Za-z])/g, "×"],
  [/\\cdot(?![A-Za-z])/g, "·"],
  [/\\pm(?![A-Za-z])/g, "±"],
  [/\\notin(?![A-Za-z])/g, "∉"],
  [/\\in(?![A-Za-z])/g, "∈"],
  [/\\subseteq(?![A-Za-z])/g, "⊆"],
  [/\\subset(?![A-Za-z])/g, "⊂"],
  [/\\cup(?![A-Za-z])/g, "∪"],
  [/\\cap(?![A-Za-z])/g, "∩"],
  [/\\forall(?![A-Za-z])/g, "∀"],
  [/\\exists(?![A-Za-z])/g, "∃"],
  [/\\Leftrightarrow(?![A-Za-z])/g, "⇔"],
  [/\\leftrightarrow(?![A-Za-z])/g, "↔"],
  [/\\Rightarrow(?![A-Za-z])/g, "⇒"],
  [/\\Leftarrow(?![A-Za-z])/g, "⇐"],
  [/\\rightarrow(?![A-Za-z])|\\to(?![A-Za-z])/g, "→"],
  [/\\leftarrow(?![A-Za-z])/g, "←"],
  [/\\propto(?![A-Za-z])/g, "∝"],
  [/\\sim(?![A-Za-z])/g, "~"],
  [/\\max(?![A-Za-z])/g, "max"],
  [/\\min(?![A-Za-z])/g, "min"],
  [/\\log(?![A-Za-z])/g, "log"],
  [/\\ln(?![A-Za-z])/g, "ln"],
  [/\\exp(?![A-Za-z])/g, "exp"],
  [/\\sin(?![A-Za-z])/g, "sin"],
  [/\\cos(?![A-Za-z])/g, "cos"],
  [/\\tan(?![A-Za-z])/g, "tan"],
  [/\\left(?![A-Za-z])|\\right(?![A-Za-z])/g, ""],
  [/\\quad(?![A-Za-z])|\\qquad(?![A-Za-z])/g, " "],
  [/\\[,;!]/g, " "],
];

function toUnicodeSubscript(raw: string): string {
  let out = "";
  for (const ch of raw) {
    out += SUBSCRIPT_MAP[ch] ?? ch;
  }
  return out;
}

function toUnicodeSuperscript(raw: string): string {
  let out = "";
  for (const ch of raw) {
    out += SUPERSCRIPT_MAP[ch] ?? ch;
  }
  return out;
}

/**
 * Converts LaTeX / ASCII math tokens into crisp Unicode handwritten notation
 * suited for Excalidraw fonts (e.g., `S_{t+1}` -> `Sₜ₊₁`, `\gamma` -> `γ`, `->` -> `→`).
 */
export function sanitizeHandwrittenMath(input: string): string {
  if (!input) return "";

  let s = input.trim();

  // Strip LaTeX math delimiters
  s = s
    .replace(/\$\$([\s\S]*?)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/\\\(([\s\S]*?)\\\)/g, "$1")
    .replace(/\\\[([\s\S]*?)\\\]/g, "$1");

  // Unwrap \text{...}, \mathrm{...}, \mathbf{...}, \mathcal{...}, \hat{...}, \bar{...}
  s = s.replace(
    /\\(?:text|mathrm|mathbf|mathit|operatorname|mathcal)\{([^{}]+)\}/g,
    "$1"
  );
  s = s.replace(/\\hat\{([^{}]+)\}/g, "$1̂");
  s = s.replace(/\\bar\{([^{}]+)\}/g, "$1̄");
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, "√($1)");

  // Simple \frac{a}{b} -> a/b or (a)/(b)
  s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, a: string, b: string) => {
    const cleanA = a.trim();
    const cleanB = b.trim();
    const num = cleanA.includes(" ") || /[+-]/.test(cleanA) ? `(${cleanA})` : cleanA;
    const den = cleanB.includes(" ") || /[+-]/.test(cleanB) ? `(${cleanB})` : cleanB;
    return `${num}/${den}`;
  });

  // Replace LaTeX symbol commands
  for (const [pattern, replacement] of LATEX_SYMBOL_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }

  // Braced subscripts & superscripts: S_{t+1} -> Sₜ₊₁, \gamma^{k+1} -> γᵏ⁺¹
  s = s.replace(/_\{([^{}]+)\}/g, (_m, inner: string) =>
    toUnicodeSubscript(inner.replace(/\s+/g, ""))
  );
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) =>
    toUnicodeSuperscript(inner.replace(/\s+/g, ""))
  );

  // Single-token math subscripts (avoids mangling snake_case words like max_steps)
  s = s.replace(
    /(?<![A-Za-z0-9])([A-Za-zπθγασμΣΠ])_([0-9a-zπθγασμ])(?![A-Za-z0-9])/g,
    (_m, base: string, sub: string) => `${base}${toUnicodeSubscript(sub)}`
  );

  // Single-token superscripts: x^2 -> x², γ^k -> γᵏ, V^* -> V*
  s = s.replace(
    /([A-Za-z0-9)πθγασμ])\^([0-9nikt*])/g,
    (_m, base: string, sup: string) => `${base}${toUnicodeSuperscript(sup)}`
  );

  // Plain ASCII arrows & comparisons
  s = s
    .replace(/<->/g, "↔")
    .replace(/->/g, "→")
    .replace(/<-/g, "←")
    .replace(/=>/g, "⇒")
    .replace(/<=/g, "≤")
    .replace(/>=/g, "≥")
    .replace(/!=/g, "≠");

  // Remove any stray unmatched TeX braces around simple tokens & collapse whitespace
  s = s
    .replace(/\{([^{}\s]+)\}/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return s;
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

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) out.push(trimmed);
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

function normalizeTitleForLogisticsCheck(title: string): string {
  return title
    .trim()
    .replace(/^\d+\s*[·.:–-]\s*/, "")
    .trim();
}

export function isLogisticsTopicTitle(title: string): boolean {
  const normalized = normalizeTitleForLogisticsCheck(title);
  if (!normalized) return true;
  return LOGISTICS_TITLE_REGEX.test(normalized);
}

/**
 * Prepares study slides for Excalidraw plan generation:
 * - Strict per-lecture isolation (`slide.lectureId === lectureId`)
 * - Drops logistics & blank slides while tracking `skippedSlideNumbers`
 * - Merges consecutive incremental reveal slides into one study unit
 */
export function prepareExcalidrawStudySlides(
  lectureId: string,
  slides: RawExcalidrawSlideInput[]
): PrepareExcalidrawSlidesResult {
  for (const slide of slides) {
    if (slide.lectureId !== lectureId) {
      throw new Error(
        `Per-PDF isolation violation: slide ${slide.slideNumber} belongs to lecture "${slide.lectureId}", expected "${lectureId}".`
      );
    }
  }

  const sorted = [...slides].sort((a, b) => a.slideNumber - b.slideNumber);
  const mergedSlides: PreparedExcalidrawSlide[] = [];
  const skippedSlideNumbers: number[] = [];

  for (const slide of sorted) {
    if (slide.slideCategory === "logistics" || slide.isBlank) {
      skippedSlideNumbers.push(slide.slideNumber);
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
      skippedSlideNumbers.push(slide.slideNumber);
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

  return { mergedSlides, skippedSlideNumbers };
}

function looksLikeSectionHeading(slide: PreparedExcalidrawSlide): boolean {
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
 * Splits study slides into sequential chunks when a lecture exceeds
 * `EXCALIDRAW_LIMITS.CHUNK_STUDY_SLIDE_THRESHOLD` (22), targeting ~18 slides/chunk.
 */
export function chunkExcalidrawStudySlides(
  mergedSlides: PreparedExcalidrawSlide[]
): PreparedExcalidrawSlide[][] {
  if (mergedSlides.length <= EXCALIDRAW_LIMITS.CHUNK_STUDY_SLIDE_THRESHOLD) {
    return [mergedSlides];
  }

  const target = EXCALIDRAW_LIMITS.CHUNK_TARGET_SLIDES;
  const chunks: PreparedExcalidrawSlide[][] = [];
  let cursor = 0;

  while (cursor < mergedSlides.length) {
    const remaining = mergedSlides.length - cursor;
    if (remaining <= EXCALIDRAW_LIMITS.CHUNK_STUDY_SLIDE_THRESHOLD) {
      chunks.push(mergedSlides.slice(cursor));
      break;
    }

    let splitAt = cursor + target;
    const minSplit = Math.max(cursor + 12, splitAt - 4);
    const maxSplit = Math.min(mergedSlides.length - 8, splitAt + 4);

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
 * Phase A Invariant Check for `AIHarness.run`: flags structural/pedagogical issues
 * so Attempt 2 can self-heal before deterministic Phase B sanitization runs.
 */
export function checkExcalidrawPlanInvariants(
  plan: ExcalidrawTeachingPlan,
  totalSlides: number
): string[] {
  const violations: string[] = [];
  const maxSlide = Math.max(1, totalSlides);

  if (plan.hasStudyContent && plan.topics.length === 0) {
    violations.push(
      "Plan has hasStudyContent=true but topics[] is empty. Include 2–6 study topics."
    );
  }

  if (plan.topics.length > EXCALIDRAW_LIMITS.MAX_TOPICS) {
    violations.push(
      `Too many topics (${plan.topics.length}). Keep topics <= ${EXCALIDRAW_LIMITS.MAX_TOPICS}.`
    );
  }

  const patterns = new Set(plan.topics.map((t) => t.visualPattern));
  if (plan.topics.length >= 3 && patterns.size === 1 && patterns.has("flow")) {
    violations.push(
      'All topics repeat visualPattern="flow". Vary patterns across topics (fan_out, convergence, compare, timeline, tree, cycle, formula_breakdown).'
    );
  }

  for (let tIdx = 0; tIdx < plan.topics.length; tIdx++) {
    const topic = plan.topics[tIdx];
    const base = `topics[${tIdx}]`;

    if (isLogisticsTopicTitle(topic.title)) {
      violations.push(
        `[${base}] Topic "${topic.title}" is logistics/admin content and must be removed.`
      );
    }

    if (topic.steps.length < EXCALIDRAW_LIMITS.MIN_STEPS_PER_TOPIC) {
      violations.push(
        `[${base}] Topic "${topic.title}" has only ${topic.steps.length} step(s); include at least ${EXCALIDRAW_LIMITS.MIN_STEPS_PER_TOPIC} progressive steps.`
      );
    }

    const introducedNodes = new Set<string>();
    let totalNodes = 0;
    let nodesWithSublabel = 0;
    let stepsWithWrittenNotes = 0;

    for (let sIdx = 0; sIdx < topic.steps.length; sIdx++) {
      const step = topic.steps[sIdx];
      if ((step.boardNotes?.length ?? 0) > 0) {
        stepsWithWrittenNotes++;
      }
      for (const node of step.nodes) {
        if (!introducedNodes.has(node.id)) {
          introducedNodes.add(node.id);
          totalNodes++;
          if (node.sublabel && node.sublabel.trim().length >= 8) {
            nodesWithSublabel++;
          }
        }
      }

      for (const edge of step.edges) {
        if (!introducedNodes.has(edge.from) || !introducedNodes.has(edge.to)) {
          violations.push(
            `[${base}.steps[${sIdx}]] Edge "${edge.id}" (${edge.from} -> ${edge.to}) references a node ID not yet introduced in steps 0..${sIdx}.`
          );
        }
      }
    }

    if (stepsWithWrittenNotes === 0) {
      violations.push(
        `[${base}] None of the steps include boardNotes[]. Add 2–4 clear, complete handwritten boardNotes per step so the Tutor's Notes paper section explains what you say aloud.`
      );
    }

    if (totalNodes >= 3 && nodesWithSublabel < Math.ceil(totalNodes * 0.5)) {
      violations.push(
        `[${base}] Too many vague boxes without sublabels (${nodesWithSublabel}/${totalNodes}). Give each concept node a clear, concrete sublabel explaining its job or example.`
      );
    }

    if (totalNodes < EXCALIDRAW_LIMITS.MIN_NODES_PER_TOPIC) {
      violations.push(
        `[${base}] Topic "${topic.title}" has only ${totalNodes} unique node(s); need ${EXCALIDRAW_LIMITS.MIN_NODES_PER_TOPIC}..${EXCALIDRAW_LIMITS.MAX_NODES_PER_TOPIC}.`
      );
    } else if (totalNodes > EXCALIDRAW_LIMITS.MAX_NODES_PER_TOPIC) {
      violations.push(
        `[${base}] Topic "${topic.title}" has ${totalNodes} nodes (max ${EXCALIDRAW_LIMITS.MAX_NODES_PER_TOPIC}). Consolidate nodes.`
      );
    }

    if (topic.keyCriteria.length < EXCALIDRAW_LIMITS.MIN_KEY_CRITERIA) {
      violations.push(
        `[${base}.keyCriteria] Include at least ${EXCALIDRAW_LIMITS.MIN_KEY_CRITERIA} concrete grading criteria.`
      );
    }

    for (const sNum of topic.slideNumbers) {
      if (sNum < 1 || sNum > maxSlide) {
        violations.push(
          `[${base}.slideNumbers] Slide number ${sNum} is out of valid range 1..${maxSlide}.`
        );
      }
    }
  }

  return violations;
}

function normalizeQuickPopCheck(
  raw: QuickPopCheck | null | undefined
): QuickPopCheck | null {
  if (!raw) return null;
  const question = truncateText(sanitizeHandwrittenMath(raw.question), 220);
  const opt0 = truncateText(sanitizeHandwrittenMath(raw.options[0] ?? ""), 110);
  const opt1 = truncateText(sanitizeHandwrittenMath(raw.options[1] ?? ""), 110);
  if (!question || !opt0 || !opt1 || opt0.toLowerCase() === opt1.toLowerCase()) {
    return null;
  }

  const correctIndex: 0 | 1 = raw.correctIndex === 1 ? 1 : 0;
  const reactionRight =
    truncateText(sanitizeHandwrittenMath(raw.reactionRight || ""), 200) ||
    "Spot on — great intuition!";
  const reactionWrong =
    truncateText(sanitizeHandwrittenMath(raw.reactionWrong || ""), 200) ||
    "Close! Look at the diagram arrows to see the connection.";

  return {
    question,
    options: [opt0, opt1],
    correctIndex,
    reactionRight,
    reactionWrong,
  };
}

function normalizeWrittenCheck(
  raw: WrittenCheck | null | undefined,
  title: string,
  guidedCheckPrompt: string,
  keyCriteria: string[]
): WrittenCheck {
  const question =
    truncateText(sanitizeHandwrittenMath(raw?.question || ""), 300) ||
    truncateText(guidedCheckPrompt, 280) ||
    `In 1–2 simple sentences, explain how ${title} works and why it matters.`;

  const idealPoints = dedupeStrings(
    (raw?.idealPoints && raw.idealPoints.length > 0
      ? raw.idealPoints
      : keyCriteria
    )
      .map((p) => truncateText(sanitizeHandwrittenMath(p), 160))
      .filter(Boolean)
  ).slice(0, 4);

  const hint =
    truncateText(sanitizeHandwrittenMath(raw?.hint || ""), 220) ||
    "Trace the main arrow on the board and explain what changes from start to finish.";

  return {
    question,
    idealPoints:
      idealPoints.length > 0
        ? idealPoints
        : [`Clearly explains the core mechanism of ${title}.`],
    hint,
  };
}

function pickAlternatePattern(
  topic: ExcalidrawTopicSpec,
  index: number
): VisualPattern {
  const allNodes = topic.steps.flatMap((s) => s.nodes);
  if (allNodes.some((n) => n.kind === "formula_dark")) {
    return "formula_breakdown";
  }
  if (allNodes.some((n) => n.group === "left" || n.group === "right")) {
    return "compare";
  }
  const cyclePool: VisualPattern[] = [
    "flow",
    "fan_out",
    "formula_breakdown",
    "cycle",
    "compare",
    "convergence",
    "timeline",
    "tree",
  ];
  const candidate = cyclePool[index % cyclePool.length];
  return VISUAL_PATTERNS.includes(candidate) ? candidate : "flow";
}

function sanitizeTopic(
  rawTopic: ExcalidrawTopicSpec,
  topicNumber: number,
  totalSlides: number,
  fallbackSlideNumbers: number[]
): ExcalidrawTopicSpec {
  const maxSlide = Math.max(1, Math.floor(totalSlides));
  const title =
    truncateText(sanitizeHandwrittenMath(rawTopic.title), 90) ||
    `Core Concept ${topicNumber}`;

  // Clamp, dedupe, and sort slideNumbers
  const clampedSlides: number[] = [];
  const seenSlides = new Set<number>();
  for (const s of rawTopic.slideNumbers ?? []) {
    const clamped = clampInt(s, 1, maxSlide);
    if (!seenSlides.has(clamped)) {
      seenSlides.add(clamped);
      clampedSlides.push(clamped);
    }
  }
  clampedSlides.sort((a, b) => a - b);
  const slideNumbers =
    clampedSlides.length > 0
      ? clampedSlides
      : fallbackSlideNumbers.length > 0
        ? [clampInt(fallbackSlideNumbers[0], 1, maxSlide)]
        : [1];

  const keyTakeaway =
    truncateText(
      sanitizeHandwrittenMath(rawTopic.keyTakeaway || ""),
      EXCALIDRAW_LIMITS.MAX_KEY_TAKEAWAY_LENGTH
    ) || `Master how the core pieces of ${title} connect together.`;

  const guidedCheckPrompt =
    truncateText(
      sanitizeHandwrittenMath(rawTopic.guidedCheckPrompt || ""),
      280
    ) ||
    `Sketch the main components and arrows of ${title}, then explain the relationship in 1–2 sentences.`;

  const teachBackPrompt =
    truncateText(
      sanitizeHandwrittenMath(rawTopic.teachBackPrompt || ""),
      280
    ) ||
    `Teach ${title} from scratch on the blank whiteboard using a clear diagram and your own words.`;

  // Normalize nodes & edges progressively with topic-namespaced unique IDs
  const idMap = new Map<string, string>();
  const introducedNodeIds = new Set<string>();
  const sanitizedSteps: ExcalidrawStepSpec[] = [];
  let nodeCounter = 0;
  let edgeCounter = 0;

  const rawSteps = (rawTopic.steps ?? []).slice(
    0,
    EXCALIDRAW_LIMITS.MAX_STEPS_PER_TOPIC
  );

  for (let sIdx = 0; sIdx < rawSteps.length; sIdx++) {
    const rawStep = rawSteps[sIdx];
    const stepId = `t${topicNumber}_s${sIdx + 1}`;
    const spokenLine =
      truncateText(
        sanitizeHandwrittenMath(rawStep.spokenLine || ""),
        EXCALIDRAW_LIMITS.MAX_SPOKEN_LINE_LENGTH
      ) || `Let's map out step ${sIdx + 1} of ${title}.`;

    const keptNodes: ExcalidrawNodeSpec[] = [];
    for (const rawNode of rawStep.nodes ?? []) {
      if (nodeCounter >= EXCALIDRAW_LIMITS.MAX_NODES_PER_TOPIC) break;
      const origId = rawNode.id.trim();
      if (!origId || idMap.has(origId)) continue;

      nodeCounter++;
      const cleanId = `t${topicNumber}_n${nodeCounter}`;
      idMap.set(origId, cleanId);
      introducedNodeIds.add(cleanId);

      const cleanLabel =
        truncateText(
          sanitizeHandwrittenMath(rawNode.label || ""),
          EXCALIDRAW_LIMITS.MAX_NODE_LABEL_LENGTH
        ) || `Concept ${nodeCounter}`;

      const cleanSublabel = rawNode.sublabel
        ? truncateText(
            sanitizeHandwrittenMath(rawNode.sublabel),
            EXCALIDRAW_LIMITS.MAX_NODE_SUBLABEL_LENGTH
          )
        : undefined;

      keptNodes.push({
        id: cleanId,
        label: cleanLabel,
        ...(cleanSublabel ? { sublabel: cleanSublabel } : {}),
        kind: rawNode.kind,
        color: rawNode.kind === "formula_dark" ? "dark" : rawNode.color,
        ...(rawNode.group ? { group: rawNode.group } : {}),
        ...(rawNode.doodle ? { doodle: rawNode.doodle } : {}),
      });
    }

    const keptEdges: ExcalidrawEdgeSpec[] = [];
    const seenEdgePairs = new Set<string>();
    for (const rawEdge of rawStep.edges ?? []) {
      const mappedFrom = idMap.get(rawEdge.from.trim());
      const mappedTo = idMap.get(rawEdge.to.trim());
      if (
        !mappedFrom ||
        !mappedTo ||
        mappedFrom === mappedTo ||
        !introducedNodeIds.has(mappedFrom) ||
        !introducedNodeIds.has(mappedTo)
      ) {
        continue;
      }

      const pairKey = `${mappedFrom}->${mappedTo}`;
      if (seenEdgePairs.has(pairKey)) continue;
      seenEdgePairs.add(pairKey);

      edgeCounter++;
      const cleanEdgeLabel = rawEdge.label
        ? truncateText(
            sanitizeHandwrittenMath(rawEdge.label),
            EXCALIDRAW_LIMITS.MAX_EDGE_LABEL_LENGTH
          )
        : undefined;

      keptEdges.push({
        id: `t${topicNumber}_e${edgeCounter}`,
        from: mappedFrom,
        to: mappedTo,
        ...(cleanEdgeLabel ? { label: cleanEdgeLabel } : {}),
        style: rawEdge.style === "dashed" ? "dashed" : "solid",
      });
    }

    const keptPencilMarks = (rawStep.pencilMarks ?? [])
      .map((mark) => {
        const mappedTarget = idMap.get(mark.targetNodeId.trim());
        if (!mappedTarget || !introducedNodeIds.has(mappedTarget)) return null;
        return {
          targetNodeId: mappedTarget,
          kind: mark.kind,
          ...(mark.color ? { color: mark.color } : {}),
        };
      })
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .slice(0, 3);

    const keptHandwrittenNotes = (rawStep.handwrittenNotes ?? [])
      .map((note) => {
        const mappedTarget = idMap.get(note.targetNodeId.trim());
        if (!mappedTarget || !introducedNodeIds.has(mappedTarget)) return null;
        const cleanNoteText = truncateText(
          sanitizeHandwrittenMath(note.text || ""),
          120
        );
        if (!cleanNoteText) return null;
        return {
          targetNodeId: mappedTarget,
          text: cleanNoteText,
          kind: note.kind,
        };
      })
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
      .slice(0, 2);

    const cleanStepTitle = rawStep.title
      ? truncateText(
          sanitizeHandwrittenMath(rawStep.title),
          EXCALIDRAW_LIMITS.MAX_STEP_TITLE_LENGTH
        )
      : undefined;

    const seenBoardNoteKeys = new Set<string>();
    const keptBoardNotes = (rawStep.boardNotes ?? [])
      .map((bn) => {
        const cleanText = truncateText(
          sanitizeHandwrittenMath(bn.text || ""),
          EXCALIDRAW_LIMITS.MAX_BOARD_NOTE_LENGTH
        );
        if (!cleanText || cleanText.length < 4) return null;
        const key = cleanText.toLowerCase();
        if (seenBoardNoteKeys.has(key)) return null;
        seenBoardNoteKeys.add(key);
        return {
          text: cleanText,
          kind: bn.kind,
        };
      })
      .filter((bn): bn is NonNullable<typeof bn> => Boolean(bn))
      .slice(0, EXCALIDRAW_LIMITS.MAX_BOARD_NOTES_PER_STEP);

    // Drop completely empty intermediate steps if we already have steps
    if (
      keptNodes.length === 0 &&
      keptEdges.length === 0 &&
      keptPencilMarks.length === 0 &&
      keptHandwrittenNotes.length === 0 &&
      keptBoardNotes.length === 0 &&
      sanitizedSteps.length >= EXCALIDRAW_LIMITS.MIN_STEPS_PER_TOPIC
    ) {
      continue;
    }

    sanitizedSteps.push({
      stepId,
      ...(cleanStepTitle ? { title: cleanStepTitle } : {}),
      spokenLine,
      ...(keptBoardNotes.length > 0 ? { boardNotes: keptBoardNotes } : {}),
      almyMood: rawStep.almyMood,
      nodes: keptNodes,
      edges: keptEdges,
      ...(keptPencilMarks.length > 0 ? { pencilMarks: keptPencilMarks } : {}),
      ...(keptHandwrittenNotes.length > 0
        ? { handwrittenNotes: keptHandwrittenNotes }
        : {}),
    });
  }

  // Guarantee at least MIN_NODES_PER_TOPIC (2) nodes and MIN_STEPS_PER_TOPIC (2) steps
  if (nodeCounter < EXCALIDRAW_LIMITS.MIN_NODES_PER_TOPIC) {
    if (sanitizedSteps.length === 0) {
      sanitizedSteps.push({
        stepId: `t${topicNumber}_s1`,
        spokenLine: `Let's start with the core idea behind ${title}.`,
        almyMood: "explaining",
        nodes: [],
        edges: [],
      });
    }

    while (nodeCounter < EXCALIDRAW_LIMITS.MIN_NODES_PER_TOPIC) {
      nodeCounter++;
      const syntheticId = `t${topicNumber}_n${nodeCounter}`;
      const syntheticNode: ExcalidrawNodeSpec =
        nodeCounter === 1
          ? {
              id: syntheticId,
              label: truncateText(title, EXCALIDRAW_LIMITS.MAX_NODE_LABEL_LENGTH),
              kind: "hero",
              color: "coral",
            }
          : {
              id: syntheticId,
              label: "Key Mechanism",
              sublabel: truncateText(
                keyTakeaway,
                EXCALIDRAW_LIMITS.MAX_NODE_SUBLABEL_LENGTH
              ),
              kind: "callout",
              color: "mint",
            };

      if (nodeCounter === 1) {
        sanitizedSteps[0].nodes.push(syntheticNode);
      } else {
        edgeCounter++;
        sanitizedSteps.push({
          stepId: `t${topicNumber}_s${sanitizedSteps.length + 1}`,
          spokenLine: keyTakeaway,
          almyMood: "explaining",
          nodes: [syntheticNode],
          edges: [
            {
              id: `t${topicNumber}_e${edgeCounter}`,
              from: `t${topicNumber}_n1`,
              to: syntheticId,
              style: "solid",
            },
          ],
        });
      }
    }
  }

  // Ensure at least 2 steps (split a single multi-node step cleanly if needed)
  if (sanitizedSteps.length === 1) {
    const only = sanitizedSteps[0];
    if (only.nodes.length >= 2) {
      const splitIdx = Math.ceil(only.nodes.length / 2);
      const firstNodes = only.nodes.slice(0, splitIdx);
      const secondNodes = only.nodes.slice(splitIdx);
      const firstIds = new Set(firstNodes.map((n) => n.id));
      const firstEdges = only.edges.filter(
        (e) => firstIds.has(e.from) && firstIds.has(e.to)
      );
      const secondEdges = only.edges.filter(
        (e) => !(firstIds.has(e.from) && firstIds.has(e.to))
      );

      sanitizedSteps[0] = {
        ...only,
        stepId: `t${topicNumber}_s1`,
        nodes: firstNodes,
        edges: firstEdges,
      };
      sanitizedSteps.push({
        stepId: `t${topicNumber}_s2`,
        spokenLine: keyTakeaway,
        almyMood: "explaining",
        nodes: secondNodes,
        edges: secondEdges,
      });
    } else {
      sanitizedSteps.push({
        stepId: `t${topicNumber}_s2`,
        spokenLine: keyTakeaway,
        almyMood: "explaining",
        nodes: [],
        edges: [],
      });
    }
  }

  // Normalize step IDs sequentially
  const finalSteps = sanitizedSteps
    .slice(0, EXCALIDRAW_LIMITS.MAX_STEPS_PER_TOPIC)
    .map((step, idx) => ({
      ...step,
      stepId: `t${topicNumber}_s${idx + 1}`,
    }));

  // Guarantee 2..5 concrete keyCriteria
  const cleanedCriteria = dedupeStrings(
    (rawTopic.keyCriteria ?? [])
      .map((c) => truncateText(sanitizeHandwrittenMath(c), 160))
      .filter(Boolean)
  ).slice(0, EXCALIDRAW_LIMITS.MAX_KEY_CRITERIA);

  const allTopicNodes = finalSteps.flatMap((s) => s.nodes);
  if (cleanedCriteria.length < EXCALIDRAW_LIMITS.MIN_KEY_CRITERIA) {
    const nodeSummary = allTopicNodes
      .slice(0, 3)
      .map((n) => n.label)
      .join(", ");
    if (cleanedCriteria.length === 0) {
      cleanedCriteria.push(
        `Correctly identifies the core components (${nodeSummary || title}).`
      );
    }
    if (cleanedCriteria.length < 2) {
      cleanedCriteria.push(
        `Clearly explains the main relationship: ${truncateText(keyTakeaway, 110)}`
      );
    }
  }

  return {
    topicNumber,
    title,
    slideNumbers,
    visualPattern: rawTopic.visualPattern,
    keyTakeaway,
    guidedCheckPrompt,
    teachBackPrompt,
    keyCriteria: cleanedCriteria,
    quickPopCheck: normalizeQuickPopCheck(rawTopic.quickPopCheck),
    writtenCheck: normalizeWrittenCheck(
      rawTopic.writtenCheck,
      title,
      guidedCheckPrompt,
      cleanedCriteria
    ),
    steps: finalSteps,
  };
}

/**
 * Phase B Deterministic Sanitizer: guarantees every invariant before layout compilation.
 */
export function sanitizeExcalidrawPlan(
  input: ExcalidrawTeachingPlan,
  ctx: {
    lectureId: string;
    lectureTitle: string;
    totalSlides: number;
    skippedSlideNumbers: number[];
    studySlides: PreparedExcalidrawSlide[];
  }
): ExcalidrawTeachingPlan {
  const maxSlide = Math.max(1, Math.floor(ctx.totalSlides));
  const validStudySlideNumbers = ctx.studySlides.flatMap((s) => s.slideNumbers);

  // Filter out logistics topics
  const filteredTopics = (input.topics ?? [])
    .filter((topic) => !isLogisticsTopicTitle(topic.title))
    .slice(0, EXCALIDRAW_LIMITS.MAX_TOPICS);

  const sanitizedTopics = filteredTopics.map((topic, idx) =>
    sanitizeTopic(topic, idx + 1, maxSlide, validStudySlideNumbers)
  );

  // Ensure visual-pattern variety if >= 3 topics all defaulted to "flow"
  if (
    sanitizedTopics.length >= 3 &&
    sanitizedTopics.every((t) => t.visualPattern === "flow")
  ) {
    for (let i = 1; i < sanitizedTopics.length; i++) {
      sanitizedTopics[i] = {
        ...sanitizedTopics[i],
        visualPattern: pickAlternatePattern(sanitizedTopics[i], i),
      };
    }
  }

  const clampedSkipped = Array.from(
    new Set(
      [...(ctx.skippedSlideNumbers ?? []), ...(input.skippedSlideNumbers ?? [])]
        .map((n) => clampInt(n, 1, maxSlide))
    )
  ).sort((a, b) => a - b);

  const cleanTitle =
    truncateText(
      sanitizeHandwrittenMath(input.title || ctx.lectureTitle || "Lecture Whiteboard"),
      120
    ) || "Lecture Whiteboard";

  return {
    schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
    lectureId: ctx.lectureId,
    title: cleanTitle,
    hasStudyContent: sanitizedTopics.length > 0,
    skippedSlideNumbers: clampedSkipped,
    topics: sanitizedTopics,
  };
}

/**
 * Stitches sequential chunk plans (for >22 study slides) into one unified plan.
 */
export function stitchExcalidrawChunkPlans(params: {
  lectureId: string;
  lectureTitle: string;
  totalSlides: number;
  skippedSlideNumbers: number[];
  studySlides: PreparedExcalidrawSlide[];
  chunks: ExcalidrawTeachingPlan[];
}): ExcalidrawTeachingPlan {
  const allTopics: ExcalidrawTopicSpec[] = [];
  const seenTitles = new Set<string>();

  for (const chunk of params.chunks) {
    for (const topic of chunk.topics) {
      const normKey = normalizeTitleForLogisticsCheck(topic.title).toLowerCase();
      if (!normKey || seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);
      allTopics.push(topic);
      if (allTopics.length >= EXCALIDRAW_LIMITS.MAX_TOPICS) break;
    }
    if (allTopics.length >= EXCALIDRAW_LIMITS.MAX_TOPICS) break;
  }

  const combined: ExcalidrawTeachingPlan = {
    schemaVersion: EXCALIDRAW_SCHEMA_VERSION,
    lectureId: params.lectureId,
    title: params.chunks[0]?.title || params.lectureTitle,
    hasStudyContent: allTopics.length > 0,
    skippedSlideNumbers: params.skippedSlideNumbers,
    topics: allTopics,
  };

  return sanitizeExcalidrawPlan(combined, {
    lectureId: params.lectureId,
    lectureTitle: params.lectureTitle,
    totalSlides: params.totalSlides,
    skippedSlideNumbers: params.skippedSlideNumbers,
    studySlides: params.studySlides,
  });
}
