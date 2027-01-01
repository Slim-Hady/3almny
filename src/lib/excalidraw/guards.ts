import {
  EXCALIDRAW_LIMITS,
  EXCALIDRAW_SCHEMA_VERSION,
  VISUAL_PATTERNS,
  type ExcalidrawBeatDrawSpec,
  type ExcalidrawEdgeSpec,
  type ExcalidrawNodeSpec,
  type ExcalidrawStepBeatSpec,
  type ExcalidrawStepSpec,
  type ExcalidrawTeachingPlan,
  type ExcalidrawTopicSpec,
  type GuidedCheckItem,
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
  /^(course overview|overview & grading|grading|grading policy|syllabus|office hours|attendance|attendance policy|thank you|thanks|q&a|questions\??|references|bibliography|logistics|course logistics|reading list|announcements|administrivia|contact info|homework policy)$/i;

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
 * Private-tutor voice guardrail: TTS reads spokenLine aloud — meta-drawing
 * narration ("I'm drawing...") breaks immersion. Fail fast so Attempt 2 rewrites.
 */
export const FORBIDDEN_TUTOR_NARRATION_REGEX =
  /\b(i'?m (now |currently |going to )?(drawing|sketching|writing|circling|highlighting))|(let me (draw|sketch|write))|(watch me (draw|write|sketch))|(as you can see( me)?)|(on the (left|right)( |-)hand side of the board)|(in this diagram i (drew|draw))|(look at me (drawing|writing))/i;

export function findForbiddenTutorNarration(text: string): string | null {
  const match = text.match(FORBIDDEN_TUTOR_NARRATION_REGEX);
  return match ? match[0] : null;
}

/**
 * Defensive cleanup: strip stage directions + meta-drawing openers that slipped
 * through the LLM, so TTS never speaks pen actions.
 */
export function sanitizeTutorSpokenLine(input: string): string {
  let s = (input ?? "").trim();
  if (!s) return s;
  // Remove bracketed / parenthesized / starred stage directions: [draws arrow], *(sketching)*, (writes label)
  s = s
    .replace(/\[.+?\]/g, " ")
    .replace(/\*.+?\*/g, " ")
    .replace(/\((?:draws?|draw|sketch(?:es|ing)?|writes?|writing|circles?|highlights?)[^)]*\)/gi, " ");
  // Drop ONLY a leading meta-drawing clause up to the first comma/semicolon/colon/dash:
  // "I'm drawing a curve, loss drops..." -> "loss drops..."
  // (Do NOT eat the whole sentence when there is no comma.)
  s = s.replace(
    /^\s*(?:i'?m (?:now |currently )?(?:drawing|sketching|writing|circling|highlighting)[^,.;!?]*[,;:\-—]\s*)+/i,
    ""
  );
  s = s.replace(
    /^\s*(?:let me (?:draw|sketch|write)[^,.;!?]*[,;:\-—]\s*)+/i,
    ""
  );
  return s.replace(/\s{2,}/g, " ").trim();
}

const VOICE_BOARD_STOPWORDS = new Set([
  "about", "after", "again", "being", "between", "clearly", "concept",
  "core", "correctly", "explain", "explains", "from", "have", "identifies",
  "into", "main", "more", "other", "should", "shows", "student", "that",
  "their", "them", "then", "these", "they", "this", "through", "under",
  "using", "what", "when", "where", "which", "while", "with", "board",
  "notes", "sketch", "diagram", "example",
]);

function extractVoiceBoardKeywords(text: string): string[] {
  return (text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !VOICE_BOARD_STOPWORDS.has(w));
}

/**
 * Voice = explanation of the drawing: every board note + node label + sketch
 * title must be grounded in spokenLine. Divergence (voice talks train tickets
 * while board shows generic defs) fails Attempt 1 so Attempt 2 rewrites aligned.
 */
export function checkVoiceBoardAlignment(
  spokenLine: string,
  boardTexts: string[],
  label: string
): string[] {
  const violations: string[] = [];
  if (!spokenLine || boardTexts.length === 0) return violations;
  const voice = spokenLine.toLowerCase();

  let grounded = 0;
  for (const boardText of boardTexts) {
    const keywords = Array.from(
      new Set(extractVoiceBoardKeywords(boardText))
    ).slice(0, 6);
    if (keywords.length === 0) continue;
    const hits = keywords.filter((kw) => voice.includes(kw)).length;
    // At least a third of board keywords (min 1) must be spoken verbatim —
    // voice must name visible labels, but may paraphrase filler words.
    if (hits >= Math.max(1, Math.floor(keywords.length / 3))) {
      grounded += 1;
    } else {
      violations.push(
        `${label} board text "${boardText.slice(0, 70)}" is never spoken. Voice must name every visible label/value BY NAME.`
      );
    }
  }

  // Overall: at least 60% of board texts must be voice-grounded
  if (
    boardTexts.length >= 2 &&
    grounded < Math.ceil(boardTexts.length * 0.6)
  ) {
    violations.push(
      `${label} voice/board divergence: only ${grounded}/${boardTexts.length} board notes are spoken. Rewrite spokenLine to walk through each visible label in order.`
    );
  }
  return violations;
}

/**
 * Reverse direction: every concrete voice term (ACRONYMs like SUS/NPS/CSAT,
 * numbers like 30°C/102/10 minutes) must appear ON the board. Catches the
 * "voice says SUS, board shows Item A" class from production screenshots.
 */
export function checkBoardCoversVoice(
  spokenLine: string,
  boardTexts: string[],
  label: string
): string[] {
  const violations: string[] = [];
  if (!spokenLine || boardTexts.length === 0) return violations;
  const boardJoined = boardTexts.join(" | ").toLowerCase();

  // Acronyms: 2+ uppercase letters (SUS, NPS, CSAT, KPI, TCP...). UX/UI are generic.
  const acronyms = Array.from(
    new Set(spokenLine.match(/\b[A-Z]{2,}(?:s)?\b/g) ?? [])
  )
    .filter((a) => a !== "UX" && a !== "UI")
    .slice(0, 6);
  for (const acro of acronyms) {
    if (acro === "UX" || acro === "UI") continue;
    if (!boardJoined.includes(acro.toLowerCase())) {
      violations.push(
        `${label} voice says "${acro}" but it appears nowhere on the board. Add it as a node label, sketch label, table cell, or board note.`
      );
    }
  }

  // Numbers with units/context: 30°C, 102, 10 minutes, 42...
  const numbers = Array.from(
    new Set(spokenLine.match(/\b\d+(?:\.\d+)?\s?(?:°C|%|ms|s|px|slot)?\b/g) ?? [])
  ).slice(0, 6);
  for (const num of numbers) {
    const digits = num.replace(/\D/g, "");
    if (digits.length === 0) continue;
    if (!boardJoined.includes(digits.toLowerCase())) {
      violations.push(
        `${label} voice says number "${num.trim()}" but no board text contains ${digits}. Draw/write that exact number on the board.`
      );
    }
  }
  return violations;
}

const PLACEHOLDER_CELL_REGEX =
  /^(item [a-z0-9]|key (behavior|behaviour|concept|point|idea)|lorem.*|tbd|todo|—|–|-|\.\.\.)$/i;

const GENERIC_NODE_LABEL_REGEX =
  /\b(actions and reported views|key behavior|key concept|item [a-z]|core concept|main idea|overview)\b/i;

// Single vague words that say nothing as an entire label ("Use", "Key").
// ALL-CAPS acronyms (SUS, NPS, RAM, TCP) are always allowed — they are content.
const GENERIC_SINGLE_WORDS = new Set([
  "use", "do", "get", "key", "main", "more", "data", "info", "item",
  "thing", "step", "part", "idea", "point", "note", "result", "example",
  "answer", "stage", "level", "type", "kind", "group", "box",
]);

// Handwriting shorthand the tutor must NEVER write: speak full plain words,
// exactly as the voice says them (the pen writes what the mouth says).
const BOARD_SHORTHAND_REGEX =
  /\b(def|att|behav|qty|w\/|w\/o|eqn|calc|exmp|obs|perf|meas)\s*[:.]/i;

export function findPlaceholderBoardText(text: string): string | null {
  const clean = (text ?? "").trim();
  if (!clean) return "empty";
  if (PLACEHOLDER_CELL_REGEX.test(clean)) return clean;
  if (GENERIC_NODE_LABEL_REGEX.test(clean)) return clean;
  if (BOARD_SHORTHAND_REGEX.test(clean)) return clean;
  if (!clean.includes(" ") && GENERIC_SINGLE_WORDS.has(clean.toLowerCase())) {
    // Allow ALL-CAPS acronyms (SUS, NPS) — they carry meaning.
    if (clean !== clean.toUpperCase()) return clean;
  }
  return null;
}

function extractBeatDrawTexts(draw: ExcalidrawBeatDrawSpec): string[] {
  const out: string[] = [];
  const push = (v?: string) => {
    if (v && v.trim().length >= 2) out.push(v.trim());
  };
  push(draw.title);
  push(draw.label);
  push(draw.detail);
  push(draw.text);
  push(draw.payload);
  push(draw.formula);
  push(draw.symbol);
  push(draw.meaning);
  push(draw.example);
  push(draw.note);
  push(draw.xLabel);
  push(draw.yLabel);
  push(draw.arrowLabel);
  push(draw.leaf);
  push(draw.given);
  push(draw.stepLabel);
  push(draw.work);
  push(draw.why);
  push(draw.finalAnswer);
  for (const c of draw.chips ?? []) push(c);
  for (const h of draw.headers ?? []) push(h);
  for (const cell of draw.cells ?? []) push(cell);
  for (const actor of draw.actors ?? []) push(actor);
  for (const s of draw.subItems ?? []) push(s);
  for (const mc of draw.memoryCells ?? []) {
    push(mc.address);
    push(mc.value);
    push(mc.tag);
  }
  return out;
}

function sanitizeBeatDraw(draw: ExcalidrawBeatDrawSpec): ExcalidrawBeatDrawSpec {
  const cleanStr = (v: string | undefined, max: number) =>
    v ? truncateText(sanitizeHandwrittenMath(v), max) || undefined : undefined;

  return {
    ...draw,
    ...(draw.id ? { id: draw.id.trim().slice(0, 48) } : {}),
    ...(draw.title ? { title: cleanStr(draw.title, 110) } : {}),
    ...(draw.label ? { label: cleanStr(draw.label, 110) } : {}),
    ...(draw.detail ? { detail: cleanStr(draw.detail, 220) } : {}),
    ...(draw.text ? { text: cleanStr(draw.text, 260) } : {}),
    ...(draw.chips && draw.chips.length > 0
      ? {
          chips: draw.chips
            .map((c) => cleanStr(c, 52))
            .filter((c): c is string => Boolean(c))
            .slice(0, 4),
        }
      : {}),
    ...(draw.payload ? { payload: cleanStr(draw.payload, 72) } : {}),
    ...(draw.formula ? { formula: cleanStr(draw.formula, 180) } : {}),
    ...(draw.symbol ? { symbol: cleanStr(draw.symbol, 40) } : {}),
    ...(draw.meaning ? { meaning: cleanStr(draw.meaning, 180) } : {}),
    ...(draw.example ? { example: cleanStr(draw.example, 150) } : {}),
    ...(draw.headers && draw.headers.length > 0
      ? {
          headers: draw.headers
            .map((h) => cleanStr(h, 42))
            .filter((h): h is string => Boolean(h))
            .slice(0, 4),
        }
      : {}),
    ...(draw.cells && draw.cells.length > 0
      ? {
          cells: draw.cells
            .map((c) => truncateText(sanitizeHandwrittenMath(c ?? ""), 88))
            .slice(0, 4),
        }
      : {}),
    ...(draw.actors && draw.actors.length > 0
      ? {
          actors: draw.actors
            .map((a) => cleanStr(a, 36))
            .filter((a): a is string => Boolean(a))
            .slice(0, 3),
        }
      : {}),
    ...(draw.note ? { note: cleanStr(draw.note, 115) } : {}),
    ...(draw.xLabel ? { xLabel: cleanStr(draw.xLabel, 54) } : {}),
    ...(draw.yLabel ? { yLabel: cleanStr(draw.yLabel, 54) } : {}),
    ...(draw.memoryCells && draw.memoryCells.length > 0
      ? {
          memoryCells: draw.memoryCells.slice(0, 6).map((mc) => ({
            address: truncateText(sanitizeHandwrittenMath(mc.address), 22),
            value: truncateText(sanitizeHandwrittenMath(mc.value), 32),
            ...(mc.tag ? { tag: cleanStr(mc.tag, 24) } : {}),
            ...(mc.highlight ? { highlight: true } : {}),
          })),
        }
      : {}),
    ...(draw.arrowLabel ? { arrowLabel: cleanStr(draw.arrowLabel, 34) } : {}),
    ...(draw.leaf ? { leaf: cleanStr(draw.leaf, 82) } : {}),
    ...(draw.subItems && draw.subItems.length > 0
      ? {
          subItems: draw.subItems
            .map((s) => cleanStr(s, 58))
            .filter((s): s is string => Boolean(s))
            .slice(0, 3),
        }
      : {}),
    ...(draw.given ? { given: cleanStr(draw.given, 260) } : {}),
    ...(draw.stepLabel ? { stepLabel: cleanStr(draw.stepLabel, 82) } : {}),
    ...(draw.work ? { work: cleanStr(draw.work, 220) } : {}),
    ...(draw.why ? { why: cleanStr(draw.why, 220) } : {}),
    ...(draw.finalAnswer ? { finalAnswer: cleanStr(draw.finalAnswer, 220) } : {}),
  };
}

/**
 * Phase A Invariant Check for `AIHarness.run`: flags structural/pedagogical issues
 * so Attempt 2 can self-heal before deterministic Phase B sanitization runs.
 */
export function checkExcalidrawPlanInvariants(
  plan: ExcalidrawTeachingPlan,
  totalSlides: number,
  opts: { studyHasNumbers?: boolean; expectedStudySlideNumbers?: number[] } = {}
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

  // Complete Slide-Coverage Guardrail: prevent silently skipping study slides!
  if (
    opts.expectedStudySlideNumbers &&
    opts.expectedStudySlideNumbers.length >= 3 &&
    plan.topics.length > 0
  ) {
    const covered = new Set<number>();
    for (const topic of plan.topics) {
      for (const s of topic.slideNumbers) covered.add(s);
      for (const step of topic.steps) {
        for (const s of step.slideNumbers ?? []) covered.add(s);
      }
    }
    const missing = opts.expectedStudySlideNumbers.filter((n) => !covered.has(n));
    const minRequired = Math.ceil(opts.expectedStudySlideNumbers.length * 0.85);
    const coveredCount = opts.expectedStudySlideNumbers.length - missing.length;
    if (coveredCount < minRequired && missing.length > 0) {
      violations.push(
        `Skipped study slides: ${missing.slice(0, 12).join(", ")} (${coveredCount}/${opts.expectedStudySlideNumbers.length} covered). Teach EVERY study slide in the chunk — assign all missing slides to topics and explain their concepts across beats.`
      );
    }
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

    const isBeatDrivenTopic = topic.steps.some(
      (s) => Array.isArray(s.beats) && s.beats.length > 0
    );

    if (isBeatDrivenTopic) {
      // --- Beat-Native Invariant Verification (v8_mentor_beats) ---
      let hasWorkedExample = false;
      let workedStepCount = 0;
      let topicHasWorkedDigits = false;
      let richVisualBeats = 0;

      const primerStep = topic.steps[0];
      const primerHeading = (primerStep?.title ?? "").toLowerCase();
      const primerBeats = primerStep?.beats ?? [];
      const hasConceptPrimer =
        primerHeading.includes("primer") ||
        primerHeading.includes("zero-prior") ||
        primerHeading.includes("what is") ||
        primerHeading.includes("concept map");
      if (!hasConceptPrimer || primerBeats.length < 3) {
        violations.push(
          `[${base}] Topic "${topic.title}" must start with a Zero-Prior-Knowledge Primer step (sceneType "concept_map", title containing "Primer"), with one beat per hard term/acronym/platform explaining what it is, an analogy, and where it fits.`
        );
      }

      for (let sIdx = 0; sIdx < topic.steps.length; sIdx++) {
        const step = topic.steps[sIdx];
        const beats = step.beats ?? [];
        if (beats.length < 4) {
          violations.push(
            `[${base}.steps[${sIdx}]] Beat-driven step has only ${beats.length} beat(s). Include 5–7 progressive beats so speech and drawing lock 1-to-1.`
          );
          continue;
        }

        const stepSpokenAccum: string[] = [];
        for (let bIdx = 0; bIdx < beats.length; bIdx++) {
          const beat = beats[bIdx];
          const bLabel = `[${base}.steps[${sIdx}].beats[${bIdx}]]`;
          stepSpokenAccum.push(beat.say);

          const forbidden = findForbiddenTutorNarration(beat.say);
          if (forbidden) {
            violations.push(
              `${bLabel} say narrates pen actions ("${forbidden}"). Teach the IDEA directly, never describe drawing.`
            );
          }

          const wc = beat.say.trim().split(/\s+/).filter(Boolean).length;
          if (wc < 20 || wc > 78) {
            violations.push(
              `${bLabel} say is ${wc} words; keep each beat 30–70 words so it has room to DEFINE the concept, give an analogy, explain the mechanism, and say why it matters.`
            );
          }

          const captionWc = (beat.caption ?? "").trim().split(/\s+/).filter(Boolean).length;
          if (captionWc > 0 && (captionWc < 4 || captionWc > 20)) {
            violations.push(
              `${bLabel} caption is ${captionWc} words; keep the on-screen caption 6–16 words (short subtitle, no new facts).`
            );
          }

          const drawTexts = extractBeatDrawTexts(beat.draw);
          for (const dt of drawTexts) {
            if (dt.length <= 60 && findPlaceholderBoardText(dt)) {
              violations.push(
                `${bLabel} draw contains placeholder/shorthand "${dt.slice(0, 40)}". Use exact terms & values from the slides.`
              );
              break;
            }
          }

          // Per-beat grounding: key visual terms (including 3-char technical acronyms like TLB/TCP/RAM)
          // in THIS beat's draw must be named in THIS beat's say!
          if (
            drawTexts.length > 0 &&
            beat.draw.kind !== "emphasis_mark" &&
            beat.draw.kind !== "point_at"
          ) {
            const combinedDraw = drawTexts.join(" ");
            const acronyms = (combinedDraw.match(/\b[A-Z][A-Z0-9]{1,5}\b/g) ?? []).map(
              (a) => a.toLowerCase()
            );
            const codeSymbols = (
              combinedDraw.match(/[*&][a-zA-Z_]\w*|[θ∇ηλγπΣ][a-zA-Z0-9ₜ₊₁*]*/g) ?? []
            ).map((s) => s.toLowerCase());
            const kws = Array.from(
              new Set([
                ...extractVoiceBoardKeywords(combinedDraw),
                ...acronyms,
                ...codeSymbols,
              ])
            ).slice(0, 12);
            if (kws.length > 0) {
              const lowerSay = beat.say.toLowerCase();
              const hits = kws.filter(
                (kw) =>
                  lowerSay.includes(kw) ||
                  (kw.length >= 4 && lowerSay.includes(kw.slice(0, 4)))
              ).length;
              if (hits === 0) {
                violations.push(
                  `${bLabel} Speech-to-drawing mismatch: beat draws "${drawTexts[0]?.slice(0, 50)}" but say never mentions it. Beat say MUST explain the exact visual in beat draw!`
                );
              }
            }
          }

          if (
            sIdx === 0 &&
            beat.draw.kind === "component_card"
          ) {
            const chips = beat.draw.chips ?? [];
            const hasConcreteExample = chips.some(
              (chip) => /^e\.g\./i.test(chip.trim()) || /\d/.test(chip)
            );
            if (!hasConcreteExample) {
              violations.push(
                `${bLabel} primer component_card "${beat.draw.title ?? "concept"}" has no concrete example chip. Add a chip starting with "e.g." (e.g. "e.g. washing machine") or a real value/unit.`
              );
            }
          }

          // Analog must never be explained by analogy alone: require real volts + ADC counts.
          const beatTitle = `${beat.draw.title ?? ""} ${beat.draw.label ?? ""}`;
          if (/\b(analog|adc|thermistor)\b/i.test(beatTitle)) {
            const beatText = [
              beat.say,
              beat.draw.detail,
              beat.draw.text,
              beat.draw.meaning,
              beat.draw.example,
              ...(beat.draw.chips ?? []),
            ]
              .filter(Boolean)
              .join(" ");
            const hasVoltage = /\b\d+(?:\.\d+)?\s*(?:V|mV)\b/i.test(beatText);
            const hasAdcCount = /\b\d{2,4}\b/.test(beatText);
            if (!hasVoltage || !hasAdcCount) {
              violations.push(
                `${bLabel} explains analog/ADC but has no concrete voltage + ADC count. Add a real example like "1.2 V → 245, 3.0 V → 614 on a 10-bit 5 V ADC" in the say or chips.`
              );
            }
          }

          if (/\bdigital\b/i.test(beatTitle)) {
            const beatText = [
              beat.say,
              beat.draw.detail,
              beat.draw.text,
              ...(beat.draw.chips ?? []),
            ]
              .filter(Boolean)
              .join(" ");
            if (!/\b\d+(?:\.\d+)?\s*V\b/i.test(beatText)) {
              violations.push(
                `${bLabel} explains digital I/O but has no concrete pin-level example. Add something like "pin 13 = 3.3 V → 1, 0 V → 0".`
              );
            }
          }

          if (
            beat.draw.kind === "worked_given" ||
            beat.draw.kind === "worked_step" ||
            beat.draw.kind === "worked_answer"
          ) {
            hasWorkedExample = true;
            if (beat.draw.kind === "worked_step") workedStepCount++;
            if (/\d/.test(`${beat.say} ${drawTexts.join(" ")}`)) {
              topicHasWorkedDigits = true;
            }
          }

          if (
            beat.draw.kind !== "mentor_callout" &&
            beat.draw.kind !== "emphasis_mark" &&
            beat.draw.kind !== "point_at"
          ) {
            richVisualBeats++;
          }
        }
      }

      if (!hasWorkedExample || workedStepCount < 2) {
        violations.push(
          `[${base}] Topic "${topic.title}" needs a beat-by-beat worked_example step (worked_given → at least 2 worked_step beats showing exact work + why → worked_answer).`
        );
      } else if (opts.studyHasNumbers && !topicHasWorkedDigits) {
        violations.push(
          `[${base}] Topic "${topic.title}": slides contain numbers/calculations — show real numbers and every arithmetic line in your worked_step beats.`
        );
      }

      if (richVisualBeats < 4) {
        violations.push(
          `[${base}] Topic "${topic.title}" has too few visual components (${richVisualBeats}). Add rich multi-component beats (component_card with chips, formula_callout, table_row, timeline_step, graph_curve, etc.).`
        );
      }

      if (topic.keyCriteria.length < EXCALIDRAW_LIMITS.MIN_KEY_CRITERIA) {
        violations.push(
          `[${base}.keyCriteria] Include at least ${EXCALIDRAW_LIMITS.MIN_KEY_CRITERIA} concrete grading criteria.`
        );
      }

      const guidedCheckCount =
        (topic.guidedChecks?.length ?? 0) > 0
          ? topic.guidedChecks!.length
          : (topic.quickPopCheck ? 1 : 0) + (topic.writtenCheck ? 1 : 0);
      if (guidedCheckCount < 2) {
        violations.push(
          `[${base}.guidedChecks] Topic "${topic.title}" needs 2–8 adaptive checks covering its steps/sections (mix MCQs and written 'explain why' questions as needed).`
        );
      }

      for (const sNum of topic.slideNumbers) {
        if (sNum < 1 || sNum > maxSlide) {
          violations.push(
            `[${base}.slideNumbers] Slide number ${sNum} is out of valid range 1..${maxSlide}.`
          );
        }
      }
      continue;
    }

    const introducedNodes = new Set<string>();
    let totalNodes = 0;
    let nodesWithSublabel = 0;
    let stepsWithWrittenNotes = 0;
    let hasWorkedExample = false;
    let hasRichSketch = false;
    let topicHasWorkedDigits = false;

    for (let sIdx = 0; sIdx < topic.steps.length; sIdx++) {
      const step = topic.steps[sIdx];
      if ((step.boardNotes?.length ?? 0) > 0) {
        stepsWithWrittenNotes++;
      }
      const forbidden = step.spokenLine
        ? findForbiddenTutorNarration(step.spokenLine)
        : null;
      if (forbidden) {
        violations.push(
          `[${base}.steps[${sIdx}]] spokenLine narrates pen actions ("${forbidden}"). Teach the IDEA, never describe drawing. Rewrite without meta-drawing phrases.`
        );
      }
      const wordCount = step.spokenLine
        ? step.spokenLine.trim().split(/\s+/).filter(Boolean).length
        : 0;
      if (wordCount > 0 && (wordCount < 55 || wordCount > 130)) {
        violations.push(
          `[${base}.steps[${sIdx}]] spokenLine is ${wordCount} words; keep 70–110 words so voice + pen stay parallel.`
        );
      }
      // Voice must BE the explanation of the drawing: board text grounded in voice
      if (step.spokenLine) {
        const boardTexts: string[] = [
          ...(step.boardNotes ?? []).map((n) => n.text),
          ...(step.nodes ?? []).flatMap((n) =>
            n.sublabel ? [n.label, n.sublabel] : [n.label]
          ),
          ...(step.sketch?.title ? [step.sketch.title] : []),
          ...(step.sketch?.labels ?? []).map((l) => l.text),
          ...((step.sketch?.headers ?? []).join(" ") ? [step.sketch!.headers!.join(" ")] : []),
          ...((step.sketch?.rows ?? []).flat(2) as string[]),
          ...((step.sketch?.layers ?? []).map((l) => `${l.name} ${l.detail ?? ""}`)),
          ...((step.sketch?.stages ?? []).map((s) => `${s.label} ${s.arrowLabel ?? ""}`)),
          ...((step.sketch?.branches ?? []).map((b) => `${b.label} ${b.leaf ?? ""}`)),
          ...((step.sketch?.events ?? []).map((e) => e.label)),
        ].filter((t) => t && t.trim().length >= 4);
        violations.push(
          ...checkVoiceBoardAlignment(
            step.spokenLine,
            boardTexts.slice(0, 12),
            `[${base}.steps[${sIdx}]]`
          )
        );
        // Reverse: concrete voice terms (SUS/NPS/CSAT, numbers) must be ON the board
        violations.push(
          ...checkBoardCoversVoice(
            step.spokenLine,
            boardTexts,
            `[${base}.steps[${sIdx}]]`
          )
        );
        // Placeholder junk (Item A, Key behavior, —) is never allowed on the board
        for (const bt of boardTexts) {
          const cells = String(bt)
            .split(/[|,\n]/)
            .map((c) => c.trim())
            .filter(Boolean);
          for (const cell of cells) {
            if (cell.length <= 60 && findPlaceholderBoardText(cell)) {
              violations.push(
                `[${base}.steps[${sIdx}]] Board contains placeholder "${cell.slice(0, 40)}". Copy EXACT KPI names + values from the slides (e.g. Task Success, SUS, NPS) — never Item A / Key behavior / —.`
              );
              break;
            }
          }
        }
        // Concrete detail required: example note or workedExample with numbers
        const hasExampleNote = (step.boardNotes ?? []).some(
          (n) => n.kind === "example" && /\d/.test(n.text)
        );
        const hasWorkedNumbers =
          step.workedExample != null &&
          /\d/.test(
            `${step.workedExample.given} ${step.workedExample.steps.map((s) => `${s.work} ${s.why}`).join(" ")} ${step.workedExample.finalAnswer}`
          );
        if (!hasExampleNote && !hasWorkedNumbers) {
          violations.push(
            `[${base}.steps[${sIdx}]] Missing concrete detail: include an "example" boardNote with real numbers/names (that the voice also says) or a workedExample with numbers. Generic definitions alone are not enough.`
          );
        }
      }
      if (step.workedExample && step.workedExample.steps.length > 0) {
        hasWorkedExample = true;
        const workedText =
          `${step.workedExample.given} ${step.workedExample.steps.map((s) => `${s.stepLabel} ${s.work} ${s.why}`).join(" ")} ${step.workedExample.finalAnswer}`;
        if (/\d/.test(workedText)) topicHasWorkedDigits = true;
        // A worked example must SHOW every step: ≥2 solving steps, each with work.
        if (step.workedExample.steps.length < 2) {
          violations.push(
            `[${base}.steps[${sIdx}]] workedExample has only ${step.workedExample.steps.length} solving step(s). Show the FULL solution: 2–4 numbered steps, each with exact work AND plain-English why — never jump to the answer.`
          );
        }
        for (let wIdx = 0; wIdx < step.workedExample.steps.length; wIdx++) {
          const ws = step.workedExample.steps[wIdx];
          if (!ws.work || ws.work.trim().length < 3) {
            violations.push(
              `[${base}.steps[${sIdx}].workedExample.steps[${wIdx}]] Empty "work". Write the exact numbers/formula line the pen draws for this step.`
            );
          }
        }
        if (opts.studyHasNumbers && !/\d/.test(workedText)) {
          violations.push(
            `[${base}.steps[${sIdx}]] The slides contain real numbers/calculations but this workedExample has no digits. Solve with the slide's ACTUAL numbers step by step (show every arithmetic line).`
          );
        }
      }
      if (step.sketch) {
        hasRichSketch = true;
      }
      for (const node of step.nodes) {
        if (!introducedNodes.has(node.id)) {
          introducedNodes.add(node.id);
          totalNodes++;
          if (node.sublabel && node.sublabel.trim().length >= 8) {
            nodesWithSublabel++;
          }
          // Every visible label must mean something: no placeholders, no
          // shorthand ("Def:"), no single vague words ("Use").
          for (const labelText of [node.label, node.sublabel ?? ""]) {
            if (!labelText.trim()) continue;
            if (labelText.length <= 70 && findPlaceholderBoardText(labelText)) {
              violations.push(
                `[${base}.steps[${sIdx}]] Node label "${labelText.slice(0, 50)}" is placeholder/shorthand. Write full plain words exactly as the voice says them.`
              );
              break;
            }
          }
        }
      }

      // Super-simple boards: max 2 short connectors per step. Long cross-band
      // arrows are dropped by the renderer — keep only adjacent-box links.
      if (step.edges.length > 2) {
        violations.push(
          `[${base}.steps[${sIdx}]] Too many arrows (${step.edges.length}). Keep max 2 short connectors between adjacent boxes in the SAME step — never long cross-band lines.`
        );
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
        `[${base}] None of the steps include boardNotes[]. Add 3–6 clear, complete handwritten boardNotes per step so the Mentor Explanation lane explains everything you say aloud.`
      );
    }

    if (!hasWorkedExample) {
      violations.push(
        `[${base}] Topic "${topic.title}" is missing a step-by-step workedExample. Add a concrete workedExample (problemTitle, given, 2–4 steps with work + why, finalAnswer) to one step so the student learns HOW to solve problems.`
      );
    } else if (opts.studyHasNumbers && !topicHasWorkedDigits) {
      violations.push(
        `[${base}] Topic "${topic.title}": the slides show real numbers/calculations but no workedExample computes them. Add a workedExample that solves the slide's calculation (e.g. how to compute SUS/NPS from responses) showing EVERY arithmetic step.`
      );
    }

    if (!hasRichSketch) {
      violations.push(
        `[${base}] Topic "${topic.title}" only uses plain boxes (no visual sketch). Add at least 1 rich lecture sketch (graph_plot, memory_cells, layered_stack, mini_table, cycle_loop, tree_diagram, signal_timeline, or custom_drawing) on a step.`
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

function normalizeGuidedChecks(
  rawTopic: ExcalidrawTopicSpec,
  title: string,
  guidedCheckPrompt: string,
  keyCriteria: string[]
): GuidedCheckItem[] {
  const checks: GuidedCheckItem[] = [];

  for (const item of rawTopic.guidedChecks ?? []) {
    if (item.kind === "mcq") {
      const normalized = normalizeQuickPopCheck(item);
      if (normalized) checks.push({ ...normalized, kind: "mcq" });
    } else if (item.kind === "written") {
      const normalized = normalizeWrittenCheck(
        item,
        title,
        guidedCheckPrompt,
        keyCriteria
      );
      checks.push({ ...normalized, kind: "written" });
    }
  }

  // Backward compatibility: old cached plans only have one MCQ + one written.
  if (checks.length === 0) {
    const mcq = normalizeQuickPopCheck(rawTopic.quickPopCheck);
    if (mcq) checks.push({ ...mcq, kind: "mcq" });
    checks.push({
      ...normalizeWrittenCheck(
        rawTopic.writtenCheck,
        title,
        guidedCheckPrompt,
        keyCriteria
      ),
      kind: "written",
    });
  }

  return checks.slice(0, 8);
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

    // Beat-native step sanitization (v8_mentor_beats)
    const rawBeats = (rawStep.beats ?? []).slice(
      0,
      EXCALIDRAW_LIMITS.MAX_BEATS_PER_STEP
    );
    const sanitizedBeats: ExcalidrawStepBeatSpec[] = rawBeats
      .map((rawBeat, bIdx): ExcalidrawStepBeatSpec | null => {
        const cleanSay = truncateText(
          sanitizeTutorSpokenLine(sanitizeHandwrittenMath(rawBeat.say || "")),
          EXCALIDRAW_LIMITS.MAX_BEAT_SAY_LENGTH
        );
        if (!cleanSay) return null;
        return {
          beatId: `${stepId}_b${bIdx + 1}`,
          say: cleanSay,
          draw: sanitizeBeatDraw(rawBeat.draw),
          ...(rawBeat.alsoMark ? { alsoMark: rawBeat.alsoMark } : {}),
          ...(rawBeat.mood ? { mood: rawBeat.mood } : {}),
        };
      })
      .filter((b): b is ExcalidrawStepBeatSpec => Boolean(b));

    const spokenLine =
      sanitizedBeats.length > 0
        ? truncateText(
            sanitizedBeats.map((b) => b.say).join(" "),
            EXCALIDRAW_LIMITS.MAX_SPOKEN_LINE_LENGTH
          )
        : truncateText(
            sanitizeTutorSpokenLine(
              sanitizeHandwrittenMath(rawStep.spokenLine || "")
            ),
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
        let cleanText = truncateText(
          sanitizeHandwrittenMath(bn.text || ""),
          EXCALIDRAW_LIMITS.MAX_BOARD_NOTE_LENGTH
        );
        // Expand tutor shorthand into full spoken words (pen writes what the mouth says).
        cleanText = cleanText
          .replace(/^\s*def\s*[:.]\s*/i, "")
          .replace(/^\s*att\s*[:.]\s*/i, "Attitudinal: ")
          .replace(/^\s*behav\s*[:.]\s*/i, "Behavioral: ")
          .replace(/\bw\/o\b/gi, "without")
          .replace(/\bw\/\b/gi, "with");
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

    const cleanSketch = rawStep.sketch
      ? {
          ...rawStep.sketch,
          title:
            truncateText(sanitizeHandwrittenMath(rawStep.sketch.title), 88) ||
            "Concept Sketch",
        }
      : undefined;

    const cleanWorkedExample =
      rawStep.workedExample && rawStep.workedExample.steps.length > 0
        ? {
            problemTitle:
              truncateText(
                sanitizeHandwrittenMath(rawStep.workedExample.problemTitle),
                110
              ) || "Worked Example",
            given: truncateText(
              sanitizeHandwrittenMath(rawStep.workedExample.given),
              220
            ),
            steps: rawStep.workedExample.steps.slice(0, 5).map((st, idx) => ({
              stepLabel:
                truncateText(sanitizeHandwrittenMath(st.stepLabel), 72) ||
                `Step ${idx + 1}`,
              work: truncateText(sanitizeHandwrittenMath(st.work), 190),
              why: truncateText(sanitizeHandwrittenMath(st.why), 190),
            })),
            finalAnswer: truncateText(
              sanitizeHandwrittenMath(rawStep.workedExample.finalAnswer),
              190
            ),
          }
        : undefined;

    // Drop completely empty intermediate steps if we already have steps
    if (
      sanitizedBeats.length === 0 &&
      keptNodes.length === 0 &&
      keptEdges.length === 0 &&
      keptPencilMarks.length === 0 &&
      keptHandwrittenNotes.length === 0 &&
      keptBoardNotes.length === 0 &&
      !cleanSketch &&
      !cleanWorkedExample &&
      sanitizedSteps.length >= EXCALIDRAW_LIMITS.MIN_STEPS_PER_TOPIC
    ) {
      continue;
    }

    const clampedStepSlides =
      rawStep.slideNumbers && rawStep.slideNumbers.length > 0
        ? Array.from(
            new Set(rawStep.slideNumbers.map((s) => clampInt(s, 1, maxSlide)))
          ).sort((a, b) => a - b)
        : undefined;

    sanitizedSteps.push({
      stepId,
      ...(cleanStepTitle ? { title: cleanStepTitle } : {}),
      ...(rawStep.sceneType ? { sceneType: rawStep.sceneType } : {}),
      ...(clampedStepSlides ? { slideNumbers: clampedStepSlides } : {}),
      ...(sanitizedBeats.length > 0 ? { beats: sanitizedBeats } : {}),
      spokenLine,
      ...(keptBoardNotes.length > 0 ? { boardNotes: keptBoardNotes } : {}),
      ...(cleanSketch ? { sketch: cleanSketch } : {}),
      ...(cleanWorkedExample ? { workedExample: cleanWorkedExample } : {}),
      almyMood: rawStep.almyMood,
      nodes: keptNodes,
      edges: keptEdges,
      ...(keptPencilMarks.length > 0 ? { pencilMarks: keptPencilMarks } : {}),
      ...(keptHandwrittenNotes.length > 0
        ? { handwrittenNotes: keptHandwrittenNotes }
        : {}),
    });
  }

  const hasBeatSteps = sanitizedSteps.some(
    (s) => Array.isArray(s.beats) && s.beats.length > 0
  );

  // Guarantee at least MIN_NODES_PER_TOPIC (2) nodes for legacy non-beat plans
  if (!hasBeatSteps && nodeCounter < EXCALIDRAW_LIMITS.MIN_NODES_PER_TOPIC) {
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

  const normalizedGuidedChecks = normalizeGuidedChecks(
    rawTopic,
    title,
    guidedCheckPrompt,
    cleanedCriteria
  );

  return {
    topicNumber,
    title,
    slideNumbers,
    visualPattern: rawTopic.visualPattern,
    keyTakeaway,
    guidedCheckPrompt,
    teachBackPrompt,
    keyCriteria: cleanedCriteria,
    guidedChecks: normalizedGuidedChecks,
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
