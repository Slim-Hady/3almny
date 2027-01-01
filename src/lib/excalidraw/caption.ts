/**
 * Deterministic short CC caption used when the model omits `caption`.
 * Picks the most explanatory sentence (not a "contents slide / roadmap" intro)
 * and caps it at 16 words so the caption bar stays a subtitle, not a transcript.
 */
export function deriveShortBeatCaption(text: string, anchor?: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "";

  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const looksMeta = (s: string) =>
    /(contents slide|roadmap|this section|in this section|agenda|slide \d+)/i.test(s);
  const looksDefinition = (s: string) =>
    /\b(is|are|means|refers to|stands for|describes|turns|converts)\b/i.test(s);

  const chosen =
    sentences.find((s) => looksDefinition(s) && !looksMeta(s)) ??
    sentences.find((s) => !looksMeta(s)) ??
    sentences[0] ??
    clean;

  const words = chosen.split(" ").filter(Boolean);
  const clipped =
    words.length <= 16 ? chosen : `${words.slice(0, 16).join(" ")}…`;

  if (
    anchor &&
    anchor.trim().length > 0 &&
    !clipped.toLowerCase().includes(anchor.trim().toLowerCase())
  ) {
    return `${anchor.trim()}: ${clipped}`;
  }
  return clipped;
}

/**
 * Splits a full spoken beat into short YouTube-style caption cues.
 * Unlike `deriveShortBeatCaption`, this keeps EVERY spoken word so the CC bar
 * never hides facts the tutor is saying.
 */
export function splitCaptionCues(text: string, maxWords = 10): string[] {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return [];

  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const cues: string[] = [];

  for (const sentence of sentences) {
    const clauses = sentence
      .split(/(?<=[,;:—])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      const words = clause.split(" ").filter(Boolean);
      let current: string[] = [];
      for (const word of words) {
        if (current.length >= maxWords) {
          cues.push(current.join(" "));
          current = [];
        }
        current.push(word);
      }
      if (current.length > 0) cues.push(current.join(" "));
    }
  }

  // Merge tiny trailing fragments (e.g. "it.") into the previous cue.
  const merged: string[] = [];
  for (const cue of cues) {
    const wordCount = cue.split(" ").filter(Boolean).length;
    if (
      merged.length > 0 &&
      wordCount < 3 &&
      merged[merged.length - 1].length < 90
    ) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${cue}`;
    } else {
      merged.push(cue);
    }
  }

  return merged.length > 0 ? merged : [clean];
}

export interface CaptionCueTimeline {
  cues: string[];
  /** Character-weighted end fraction (0..1) for each cue. */
  ends: number[];
  /** Word count before each cue. */
  wordStarts: number[];
  totalWords: number;
}

export function buildCaptionCueTimeline(cues: string[]): CaptionCueTimeline {
  const weights = cues.map((cue) =>
    Math.max(2, cue.replace(/\s+/g, "").length)
  );
  const total = weights.reduce((sum, w) => sum + w, 0) || 1;
  let acc = 0;
  const ends = weights.map((w) => {
    acc += w;
    return acc / total;
  });

  const wordStarts: number[] = [];
  let words = 0;
  for (const cue of cues) {
    wordStarts.push(words);
    words += cue.split(" ").filter(Boolean).length;
  }

  return { cues, ends, wordStarts, totalWords: words };
}
