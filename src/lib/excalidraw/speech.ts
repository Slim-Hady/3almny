"use client";

export type SpeechPlaybackRate = 0.75 | 1 | 1.25;

export type TutorVoiceId = "andrew" | "emma" | "brian" | "ava";

export const TUTOR_VOICES: ReadonlyArray<{
  id: TutorVoiceId;
  label: string;
  tagline: string;
}> = [
  { id: "andrew", label: "Andrew", tagline: "Warm & Natural" },
  { id: "emma", label: "Emma", tagline: "Clear & Friendly" },
  { id: "brian", label: "Brian", tagline: "Calm Professor" },
  { id: "ava", label: "Ava", tagline: "Upbeat & Crisp" },
];

export interface TtsWordTiming {
  offsetMs: number;
  durationMs: number;
  text: string;
}

interface CachedTtsClip {
  url: string;
  words: TtsWordTiming[];
}

const VOICE_STORAGE_KEY = "3almny_tutor_voice_v1";

export function getSavedTutorVoice(): TutorVoiceId {
  if (typeof window === "undefined") return "andrew";
  try {
    const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
    if (
      saved === "andrew" ||
      saved === "emma" ||
      saved === "brian" ||
      saved === "ava"
    ) {
      return saved;
    }
  } catch {
    // Ignore storage privacy restrictions
  }
  return "andrew";
}

export function saveTutorVoice(voice: TutorVoiceId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VOICE_STORAGE_KEY, voice);
  } catch {
    // Ignore storage privacy restrictions
  }
}

export interface SpeakOptions {
  text: string;
  rate?: SpeechPlaybackRate;
  muted?: boolean;
  voice?: TutorVoiceId;
  onLoadingStart?: () => void;
  onStart?: () => void;
  /** Live 0..1 progress locked directly to the playing audio timeline (drives parallel pen writing!). */
  onProgress?: (fraction: number) => void;
  onWordBoundary?: (wordIndex: number, charIndex: number) => void;
  onError?: (friendlyMessage: string) => void;
  onEnd?: () => void;
}

export interface SpeechController {
  stop: () => void;
  setRate: (rate: SpeechPlaybackRate) => void;
}

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructorLike;
  webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
}

export function isTtsSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

export function isSttSupported(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as WindowWithSpeech;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

// Client-side Blob URL + WordBoundary cache & in-flight deduplication for Neural TTS MP3s
const MAX_CLIENT_AUDIO_CACHE = 120;
const clientAudioCache = new Map<string, CachedTtsClip>();
const inFlightAudioFetches = new Map<string, Promise<CachedTtsClip | null>>();
const warmedVoices = new Set<string>();
let activeAudioEl: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
let activeSpeechGeneration = 0;

function buildAudioCacheKey(voice: TutorVoiceId, text: string): string {
  return `${voice}::${text.trim()}`;
}

function parseTimingsHeader(raw: string | null): TtsWordTiming[] {
  if (!raw) return [];
  try {
    const jsonStr = window.atob(raw);
    const arr = JSON.parse(jsonStr) as Array<[number, number, string]>;
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item) => Array.isArray(item) && item.length >= 3)
      .map(([offsetMs, durationMs, text]) => ({
        offsetMs: Number(offsetMs) || 0,
        durationMs: Math.max(40, Number(durationMs) || 120),
        text: String(text ?? ""),
      }));
  } catch {
    return [];
  }
}

/**
 * Finds the active word index in `words` at `audioMs` (millisecond-accurate Edge WordBoundary!).
 */
function resolveWordIndexAtMs(
  words: TtsWordTiming[],
  audioMs: number
): number {
  if (words.length === 0) return -1;
  let lo = 0;
  let hi = words.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid].offsetMs <= audioMs) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

/**
 * Quietly pre-opens 2 warm Edge TTS sockets on the server for `voice`
 * so the very first spoken beat skips TLS+WS handshake latency.
 */
export function warmTutorVoice(voice: TutorVoiceId = "andrew"): void {
  if (typeof window === "undefined") return;
  if (warmedVoices.has(voice)) return;
  warmedVoices.add(voice);
  void fetch(`/api/v1/tts?voice=${encodeURIComponent(voice)}`, {
    method: "GET",
  }).catch(() => {
    warmedVoices.delete(voice);
  });
}

async function fetchNeuralAudioClip(
  text: string,
  voice: TutorVoiceId,
  signal?: AbortSignal
): Promise<CachedTtsClip | null> {
  const clean = text.trim();
  if (!clean) return null;
  const key = buildAudioCacheKey(voice, clean);

  const cached = clientAudioCache.get(key);
  if (cached) {
    // Refresh LRU order
    clientAudioCache.delete(key);
    clientAudioCache.set(key, cached);
    return cached;
  }

  const existing = inFlightAudioFetches.get(key);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<CachedTtsClip | null> => {
    try {
      const res = await fetch("/api/v1/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, voice }),
        signal,
      });
      if (!res.ok) return null;
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("audio")) return null;
      const words = parseTimingsHeader(res.headers.get("x-tts-timings"));
      const blob = await res.blob();
      if (blob.size < 128) return null;
      const objectUrl = URL.createObjectURL(blob);

      if (clientAudioCache.size >= MAX_CLIENT_AUDIO_CACHE) {
        const oldestKey = clientAudioCache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldClip = clientAudioCache.get(oldestKey);
          clientAudioCache.delete(oldestKey);
          if (oldClip?.url) URL.revokeObjectURL(oldClip.url);
        }
      }
      const clip: CachedTtsClip = { url: objectUrl, words };
      clientAudioCache.set(key, clip);
      return clip;
    } catch {
      return null;
    } finally {
      inFlightAudioFetches.delete(key);
    }
  })();

  inFlightAudioFetches.set(key, promise);
  return promise;
}

const CLIENT_SPEECH_CHUNK_CHARS = 420;

/** Shared tutor speaking-rate model — Edge Neural ~158 wpm at 1x. */
export const TUTOR_WORDS_PER_MINUTE = 158;
export const TUTOR_MS_PER_WORD_AT_1X = Math.round(60_000 / TUTOR_WORDS_PER_MINUTE);

export function countSpokenWords(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

export function estimateSpeechDurationMs(
  text: string,
  rate: SpeechPlaybackRate = 1
): number {
  const words = countSpokenWords(text);
  if (words === 0) return 0;
  const msPerWord = TUTOR_MS_PER_WORD_AT_1X / Math.max(0.5, rate);
  return Math.max(2200, Math.round(words * msPerWord + 650));
}

function splitTextForSpeechChunks(
  text: string,
  maxChars = CLIENT_SPEECH_CHUNK_CHARS
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      const words = sentence.split(/\s+/);
      let piece = "";
      for (const word of words) {
        if (!piece) {
          piece = word;
        } else if (piece.length + 1 + word.length <= maxChars) {
          piece = `${piece} ${word}`;
        } else {
          chunks.push(piece);
          piece = word;
        }
      }
      if (piece) chunks.push(piece);
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChars) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Exact-key beat prefetcher: warms the EXACT beat strings that `speakTutorBeats`
 * will play, giving 100% cache hit rate (0ms "Preparing voice"!) on Play & transitions.
 */
export function prefetchTutorBeats(
  beats: string[],
  voice: TutorVoiceId = "andrew",
  maxCount = 3
): void {
  if (typeof window === "undefined") return;
  warmTutorVoice(voice);
  let launched = 0;
  for (const raw of beats) {
    if (launched >= maxCount) break;
    const clean = raw.trim();
    if (!clean) continue;
    const key = buildAudioCacheKey(voice, clean);
    if (clientAudioCache.has(key) || inFlightAudioFetches.has(key)) continue;
    launched += 1;
    // Never pass an abort signal on background prefetch so stopping a step keeps warmed cache!
    void fetchNeuralAudioClip(clean, voice);
  }
}

/**
 * Legacy chunk prefetcher (used for single-line Q&A / feedback / completed-step replay).
 */
export function prefetchTutorSpeech(
  text: string,
  voice: TutorVoiceId = "andrew"
): void {
  if (typeof window === "undefined") return;
  const chunks = splitTextForSpeechChunks(text, CLIENT_SPEECH_CHUNK_CHARS);
  prefetchTutorBeats(chunks, voice, 2);
}

export function cancelTutorSpeech(): void {
  activeSpeechGeneration += 1;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // Ignore abort errors
    }
    activeAbortController = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.onplay = null;
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.removeAttribute("src");
      activeAudioEl.load();
    } catch {
      // Ignore audio element cleanup errors
    }
    activeAudioEl = null;
  }
  if (isTtsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancellation quirks
    }
  }
}

/**
 * Speaks a single tutor line (used for Pause & Ask answers, grading feedback, and completed-step replay).
 */
export function speakTutorLine(options: SpeakOptions): SpeechController {
  const {
    text,
    rate = 1,
    muted = false,
    voice = getSavedTutorVoice(),
    onLoadingStart,
    onStart,
    onProgress,
    onWordBoundary,
    onError,
    onEnd,
  } = options;

  const cleanText = text.trim();
  if (!cleanText) {
    onProgress?.(1);
    onEnd?.();
    return { stop: () => {}, setRate: () => {} };
  }

  cancelTutorSpeech();
  const myGeneration = activeSpeechGeneration;

  let stopped = false;
  let currentRate: SpeechPlaybackRate = rate;
  let audioEl: HTMLAudioElement | null = null;
  let abortController: AbortController | null = null;
  let beatInterval: number | null = null;
  let progressRaf: number | null = null;
  let fallbackEndTimer: number | null = null;
  let safetyTimer: number | null = null;

  const isStale = () => stopped || myGeneration !== activeSpeechGeneration;

  const cleanupTimers = () => {
    if (beatInterval !== null) {
      window.clearInterval(beatInterval);
      beatInterval = null;
    }
    if (progressRaf !== null) {
      window.cancelAnimationFrame(progressRaf);
      progressRaf = null;
    }
    if (fallbackEndTimer !== null) {
      window.clearTimeout(fallbackEndTimer);
      fallbackEndTimer = null;
    }
    if (safetyTimer !== null) {
      window.clearTimeout(safetyTimer);
      safetyTimer = null;
    }
  };

  const cleanupAudio = () => {
    if (audioEl) {
      try {
        audioEl.onplay = null;
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      } catch {
        // Ignore cleanup errors
      }
      if (activeAudioEl === audioEl) activeAudioEl = null;
      audioEl = null;
    }
  };

  const finishOnce = () => {
    if (isStale()) return;
    stopped = true;
    cleanupTimers();
    cleanupAudio();
    onProgress?.(1);
    onEnd?.();
  };

  const words = cleanText.split(/\s+/).filter(Boolean);
  const estimatedDurationMs = estimateSpeechDurationMs(cleanText, currentRate);
  const msPerWord = Math.max(
    160,
    Math.round(60_000 / (TUTOR_WORDS_PER_MINUTE * currentRate))
  );

  const startSilentCaptionTimer = () => {
    if (isStale()) return;
    onStart?.();
    onProgress?.(0);
    let wordIdx = 0;
    let charOffset = 0;
    const silentStart = performance.now();

    onWordBoundary?.(0, 0);

    const tickSilentProgress = (now: number) => {
      if (isStale()) return;
      const frac = Math.min(1, (now - silentStart) / Math.max(1, estimatedDurationMs));
      onProgress?.(frac);
      if (frac < 1) {
        progressRaf = window.requestAnimationFrame(tickSilentProgress);
      }
    };
    progressRaf = window.requestAnimationFrame(tickSilentProgress);

    beatInterval = window.setInterval(() => {
      if (isStale()) return;
      wordIdx += 1;
      if (wordIdx < words.length) {
        charOffset += (words[wordIdx - 1]?.length ?? 0) + 1;
        onWordBoundary?.(wordIdx, charOffset);
      }
    }, msPerWord);

    fallbackEndTimer = window.setTimeout(() => {
      finishOnce();
    }, estimatedDurationMs);
  };

  if (muted) {
    startSilentCaptionTimer();
    return {
      stop: () => {
        stopped = true;
        cleanupTimers();
      },
      setRate: (nextRate) => {
        currentRate = nextRate;
      },
    };
  }

  abortController = new AbortController();
  activeAbortController = abortController;

  const speechChunks = splitTextForSpeechChunks(
    cleanText,
    CLIENT_SPEECH_CHUNK_CHARS
  );
  const totalChars = Math.max(
    1,
    speechChunks.reduce((sum, c) => sum + c.length, 0)
  );
  const firstKey = buildAudioCacheKey(voice, speechChunks[0] ?? cleanText);
  if (!clientAudioCache.has(firstKey)) {
    onLoadingStart?.();
  }

  const fetchChunkWithRetry = async (
    chunkText: string
  ): Promise<CachedTtsClip | null> => {
    const delays = [0, 180];
    for (let attempt = 0; attempt < delays.length; attempt += 1) {
      if (isStale() || abortController?.signal.aborted) return null;
      if (delays[attempt] > 0) {
        await new Promise((r) => window.setTimeout(r, delays[attempt]));
        if (isStale() || abortController?.signal.aborted) return null;
      }
      const clip = await fetchNeuralAudioClip(
        chunkText,
        voice,
        abortController?.signal
      );
      if (clip) return clip;
    }
    return null;
  };

  const playSingleClip = (
    clip: CachedTtsClip,
    isFirstChunk: boolean,
    chunkWordCount: number,
    baseProgress: number,
    chunkWeight: number
  ): Promise<"ended" | "failed" | "aborted"> => {
    return new Promise((resolve) => {
      if (isStale() || typeof Audio === "undefined") {
        resolve("aborted");
        return;
      }

      const el = new Audio(clip.url);
      el.playbackRate = currentRate;
      el.preload = "auto";
      audioEl = el;
      activeAudioEl = el;

      let settled = false;
      const done = (status: "ended" | "failed" | "aborted") => {
        if (settled) return;
        settled = true;
        cleanupTimers();
        cleanupAudio();
        resolve(status);
      };

      let lastWordIdx = -1;
      const fallbackChunkDurSec = Math.max(
        1.4,
        (chunkWordCount * msPerWord) / 1000
      );

      el.onplay = () => {
        if (isStale()) {
          done("aborted");
          return;
        }
        if (isFirstChunk) {
          onStart?.();
          onProgress?.(0);
        }
        onWordBoundary?.(0, 0);
        cleanupTimers();

        const tickAudioProgress = () => {
          if (isStale() || settled) return;
          if (!el.paused) {
            const dur =
              el.duration && Number.isFinite(el.duration) && el.duration > 0
                ? el.duration
                : fallbackChunkDurSec;
            const localFrac = Math.max(0, Math.min(1, el.currentTime / dur));
            onProgress?.(
              Math.min(0.995, baseProgress + localFrac * chunkWeight)
            );
            if (clip.words.length > 0) {
              const wi = resolveWordIndexAtMs(clip.words, el.currentTime * 1000);
              if (wi !== lastWordIdx) {
                lastWordIdx = wi;
                onWordBoundary?.(wi, 0);
              }
            }
          }
          progressRaf = window.requestAnimationFrame(tickAudioProgress);
        };
        progressRaf = window.requestAnimationFrame(tickAudioProgress);

        if (clip.words.length === 0) {
          let beatCounter = 0;
          beatInterval = window.setInterval(() => {
            if (isStale() || el.paused) return;
            beatCounter += 1;
            const dur =
              el.duration && Number.isFinite(el.duration) && el.duration > 0
                ? el.duration
                : fallbackChunkDurSec;
            const progress = Math.min(1, el.currentTime / dur);
            const approxWord = Math.min(
              Math.max(0, chunkWordCount - 1),
              Math.floor(progress * chunkWordCount)
            );
            onWordBoundary?.(Math.max(beatCounter, approxWord), 0);
          }, Math.max(200, Math.round(msPerWord * 0.95)));
        }

        safetyTimer = window.setTimeout(() => {
          done("ended");
        }, Math.max(chunkWordCount * msPerWord * 3, 45_000));
      };

      el.onended = () => done("ended");
      el.onerror = () => done("failed");
      el.play().catch(() => done("failed"));
    });
  };

  void (async () => {
    let completedChars = 0;

    for (let idx = 0; idx < speechChunks.length; idx += 1) {
      if (isStale() || abortController?.signal.aborted) return;
      const chunk = speechChunks[idx];
      const nextChunks = speechChunks.slice(idx + 1, idx + 3);
      if (nextChunks.length > 0) {
        prefetchTutorBeats(nextChunks, voice, 2);
      }
      const baseProgress = completedChars / totalChars;
      const chunkWeight = chunk.length / totalChars;

      const clip = await fetchChunkWithRetry(chunk);
      if (isStale() || abortController?.signal.aborted) return;

      if (!clip) {
        if (onError) {
          onError(
            "3almny's neural voice couldn't connect right now — please tap Play again."
          );
          finishOnce();
        } else {
          startSilentCaptionTimer();
        }
        return;
      }

      const chunkWords = chunk.split(/\s+/).filter(Boolean).length;
      const outcome = await playSingleClip(
        clip,
        idx === 0,
        chunkWords,
        baseProgress,
        chunkWeight
      );
      if (outcome === "aborted" || isStale()) return;

      if (outcome === "failed") {
        if (onError) {
          onError("Audio playback was blocked or interrupted — tap Play to retry.");
          finishOnce();
        } else {
          startSilentCaptionTimer();
        }
        return;
      }

      completedChars += chunk.length;
      onProgress?.(Math.min(0.995, completedChars / totalChars));
    }

    finishOnce();
  })();

  return {
    stop: () => {
      stopped = true;
      abortController?.abort();
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
      cleanupTimers();
      cleanupAudio();
      if (myGeneration === activeSpeechGeneration) {
        cancelTutorSpeech();
      }
    },
    setRate: (nextRate) => {
      currentRate = nextRate;
      if (audioEl) {
        try {
          audioEl.playbackRate = nextRate;
        } catch {
          // Ignore unsupported playbackRate changes
        }
      }
    },
  };
}

export interface TutorBeatOptions {
  beats: string[];
  /** Optional lookahead beats from the very next step/topic for 0ms step transitions! */
  upcomingBeats?: string[];
  rate?: SpeechPlaybackRate;
  muted?: boolean;
  voice?: TutorVoiceId;
  /** First beat index to start from (resume mid-step). */
  startBeat?: number;
  /** Optional 0..1 position inside `startBeat` to resume from (word/audio-level pause resume). */
  startBeatFraction?: number;
  onLoadingStart?: () => void;
  onStart?: () => void;
  onBeatStart?: (beatIndex: number) => void;
  /**
   * Per-beat local progress (0..1) + global 0..1 progress + optional real word index inside the beat!
   * Drives the beat's pen sub-sequence with localFraction and captions with millisecond-accurate word sync.
   */
  onBeatProgress?: (
    beatIndex: number,
    localFraction: number,
    globalFraction: number,
    beatWordFraction?: number
  ) => void;
  onWordBoundary?: (globalWordIndex: number, charIndex: number) => void;
  onError?: (friendlyMessage: string) => void;
  onEnd?: () => void;
}

/**
 * Legacy fallback sentence splitter (only used for old non-beat cached plans).
 * New `v8_mentor_beats` steps supply explicit `compiledBeats.map(b => b.say)` directly!
 */
export function splitSpokenLineToBeats(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 1) return [clean];
  if (sentences.length <= 6) {
    const merged: string[] = [];
    for (const s of sentences) {
      const words = s.split(/\s+/).filter(Boolean).length;
      if (merged.length > 0 && words < 8) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${s}`;
      } else {
        merged.push(s);
      }
    }
    if (merged.length <= 6) return merged;
  }
  const totalWords = clean.split(/\s+/).filter(Boolean).length;
  const targetBeats = Math.min(6, Math.max(2, Math.round(totalWords / 22)));
  const perBeat = Math.ceil(totalWords / targetBeats);
  const beats: string[] = [];
  let current = "";
  let currentWords = 0;
  for (const s of sentences) {
    const w = s.split(/\s+/).filter(Boolean).length;
    if (!current) {
      current = s;
      currentWords = w;
    } else if (currentWords + w <= perBeat || currentWords < 10) {
      current = `${current} ${s}`;
      currentWords += w;
    } else {
      beats.push(current);
      current = s;
      currentWords = w;
    }
  }
  if (current) beats.push(current);
  while (beats.length > 6) {
    const last = beats.pop();
    if (last) beats[beats.length - 1] = `${beats[beats.length - 1]} ${last}`;
  }
  return beats.length > 0 ? beats : [clean];
}

/**
 * ZERO-WAIT Streaming Beat Player:
 * - NEVER blocks Beat 0 waiting for Beats 1..N!
 * - Plays Beat `startBeat` the INSTANT it arrives (0ms when pre-warmed, ~650ms cold).
 * - Keeps a 3-beat sliding prefetch window ahead (crossing into `upcomingBeats` for 0ms step changes!).
 * - Uses real Edge Neural `WordBoundary` millisecond offsets for crisp karaoke & pen pacing!
 */
export function speakTutorBeats(options: TutorBeatOptions): SpeechController {
  const {
    beats,
    upcomingBeats = [],
    rate = 1,
    muted = false,
    voice = getSavedTutorVoice(),
    startBeat = 0,
    startBeatFraction = 0,
    onLoadingStart,
    onStart,
    onBeatStart,
    onBeatProgress,
    onWordBoundary,
    onError,
    onEnd,
  } = options;

  const cleanBeats = beats.map((b) => b.trim()).filter(Boolean);
  if (cleanBeats.length === 0 || startBeat >= cleanBeats.length) {
    onBeatProgress?.(0, 1, 1, 1);
    onEnd?.();
    return { stop: () => {}, setRate: () => {} };
  }

  cancelTutorSpeech();
  const myGeneration = activeSpeechGeneration;

  let stopped = false;
  let currentRate: SpeechPlaybackRate = rate;
  let audioEl: HTMLAudioElement | null = null;
  let abortController: AbortController | null = null;
  let progressRaf: number | null = null;
  let beatInterval: number | null = null;
  let fallbackEndTimer: number | null = null;
  let safetyTimer: number | null = null;
  let globalWordBase = cleanBeats
    .slice(0, startBeat)
    .reduce((sum, b) => sum + b.split(/\s+/).filter(Boolean).length, 0);

  const isStale = () => stopped || myGeneration !== activeSpeechGeneration;

  const totalChars = Math.max(
    1,
    cleanBeats.reduce((sum, b) => sum + b.length, 0)
  );
  let completedChars = cleanBeats
    .slice(0, startBeat)
    .reduce((sum, b) => sum + b.length, 0);

  const cleanupTimers = () => {
    if (beatInterval !== null) {
      window.clearInterval(beatInterval);
      beatInterval = null;
    }
    if (progressRaf !== null) {
      window.cancelAnimationFrame(progressRaf);
      progressRaf = null;
    }
    if (fallbackEndTimer !== null) {
      window.clearTimeout(fallbackEndTimer);
      fallbackEndTimer = null;
    }
    if (safetyTimer !== null) {
      window.clearTimeout(safetyTimer);
      safetyTimer = null;
    }
  };

  const cleanupAudio = () => {
    if (audioEl) {
      try {
        audioEl.onplay = null;
        audioEl.onended = null;
        audioEl.onerror = null;
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      } catch {
        // Ignore cleanup errors
      }
      if (activeAudioEl === audioEl) activeAudioEl = null;
      audioEl = null;
    }
  };

  const finishOnce = () => {
    if (isStale()) return;
    stopped = true;
    cleanupTimers();
    cleanupAudio();
    onBeatProgress?.(cleanBeats.length - 1, 1, 1, 1);
    onEnd?.();
  };

  const msPerWord = () =>
    Math.max(160, Math.round(60_000 / (TUTOR_WORDS_PER_MINUTE * currentRate)));

  // --- Muted path: silent caption timers per beat, identical callback contract ---
  if (muted) {
    void (async () => {
      onStart?.();
      for (let i = startBeat; i < cleanBeats.length; i += 1) {
        if (isStale()) return;
        const beat = cleanBeats[i];
        const beatChars = beat.length;
        const baseProgress = completedChars / totalChars;
        const beatWeight = beatChars / totalChars;
        const dur = estimateSpeechDurationMs(beat, currentRate);
        const words = beat.split(/\s+/).filter(Boolean);
        const initialFrac = i === startBeat ? Math.max(0, Math.min(0.98, startBeatFraction)) : 0;
        onBeatStart?.(i);
        onBeatProgress?.(i, initialFrac, baseProgress + initialFrac * beatWeight, initialFrac);
        onWordBoundary?.(globalWordBase, 0);
        const startedAt = performance.now() - initialFrac * dur;
        await new Promise<void>((resolve) => {
          const tick = (now: number) => {
            if (isStale()) {
              resolve();
              return;
            }
            const frac = Math.min(1, (now - startedAt) / Math.max(1, dur));
            onBeatProgress?.(
              i,
              frac,
              Math.min(0.995, baseProgress + frac * beatWeight),
              frac
            );
            if (frac < 1) {
              progressRaf = window.requestAnimationFrame(tick);
            } else {
              if (progressRaf !== null) {
                window.cancelAnimationFrame(progressRaf);
                progressRaf = null;
              }
              resolve();
            }
          };
          progressRaf = window.requestAnimationFrame(tick);
        });
        if (isStale()) return;
        globalWordBase += words.length;
        completedChars += beatChars;
        onBeatProgress?.(
          i,
          1,
          Math.min(0.995, completedChars / totalChars),
          1
        );
      }
      finishOnce();
    })();
    return {
      stop: () => {
        stopped = true;
        cleanupTimers();
      },
      setRate: (nextRate) => {
        currentRate = nextRate;
      },
    };
  }

  abortController = new AbortController();
  activeAbortController = abortController;

  const firstKey = buildAudioCacheKey(voice, cleanBeats[startBeat]);
  if (!clientAudioCache.has(firstKey)) {
    onLoadingStart?.();
  }

  const fetchBeatWithRetry = async (
    beatText: string
  ): Promise<CachedTtsClip | null> => {
    const delays = [0, 180];
    for (let attempt = 0; attempt < delays.length; attempt += 1) {
      if (isStale() || abortController?.signal.aborted) return null;
      if (delays[attempt] > 0) {
        await new Promise((r) => window.setTimeout(r, delays[attempt]));
        if (isStale() || abortController?.signal.aborted) return null;
      }
      const clip = await fetchNeuralAudioClip(
        beatText,
        voice,
        abortController?.signal
      );
      if (clip) return clip;
    }
    return null;
  };

  void (async () => {
    let startedPlayback = false;
    const allLookahead = [...cleanBeats, ...upcomingBeats];

    for (let i = startBeat; i < cleanBeats.length; i += 1) {
      if (isStale() || abortController?.signal.aborted) return;

      // Keep a 3-beat sliding prefetch window warm in parallel (crossing into next step!)
      const nextWindow = allLookahead.slice(i + 1, i + 4);
      if (nextWindow.length > 0) {
        prefetchTutorBeats(nextWindow, voice, 3);
      }

      const beat = cleanBeats[i];
      const beatChars = beat.length;
      const baseProgress = completedChars / totalChars;
      const beatWeight = beatChars / totalChars;
      const beatWords = beat.split(/\s+/).filter(Boolean);

      // Only show preparing badge if this specific beat isn't cached yet
      const beatKey = buildAudioCacheKey(voice, beat);
      if (!clientAudioCache.has(beatKey) && !startedPlayback) {
        onLoadingStart?.();
      }

      const clip = await fetchBeatWithRetry(beat);
      if (isStale() || abortController?.signal.aborted) return;

      if (!clip) {
        if (!startedPlayback && i === startBeat && onError) {
          onError(
            "3almny's neural voice couldn't connect right now — please tap Play again."
          );
          finishOnce();
          return;
        }
        // Single missing beat fallback: pace visually with silent timer so student still follows!
        if (!startedPlayback) {
          startedPlayback = true;
          onStart?.();
        }
        onBeatStart?.(i);
        const dur = estimateSpeechDurationMs(beat, currentRate);
        const t0 = performance.now();
        await new Promise<void>((resolve) => {
          const tick = (now: number) => {
            if (isStale()) {
              resolve();
              return;
            }
            const f = Math.min(1, (now - t0) / Math.max(1, dur));
            onBeatProgress?.(
              i,
              f,
              Math.min(0.995, baseProgress + f * beatWeight),
              f
            );
            if (f < 1) {
              progressRaf = window.requestAnimationFrame(tick);
            } else {
              resolve();
            }
          };
          progressRaf = window.requestAnimationFrame(tick);
        });
        if (isStale()) return;
        globalWordBase += beatWords.length;
        completedChars += beatChars;
        onBeatProgress?.(i, 1, Math.min(0.995, completedChars / totalChars), 1);
        continue;
      }

      if (!startedPlayback) {
        startedPlayback = true;
        onStart?.();
      }

      onBeatStart?.(i);

      const outcome: "ended" | "failed" | "aborted" = await new Promise(
        (resolve) => {
          if (isStale() || typeof Audio === "undefined") {
            resolve("aborted");
            return;
          }
          const el = new Audio(clip.url);
          el.playbackRate = currentRate;
          el.preload = "auto";
          audioEl = el;
          activeAudioEl = el;
          let settled = false;
          const done = (status: "ended" | "failed" | "aborted") => {
            if (settled) return;
            settled = true;
            cleanupTimers();
            cleanupAudio();
            resolve(status);
          };
          const fallbackDurSec = Math.max(
            1.4,
            clip.words.length > 0
              ? (clip.words[clip.words.length - 1].offsetMs +
                  clip.words[clip.words.length - 1].durationMs) /
                  1000
              : (beatWords.length * msPerWord()) / 1000
          );
          let lastBoundaryIdx = -1;
          const isFirstBeat = i === startBeat;
          const initialFraction = isFirstBeat
            ? Math.max(0, Math.min(0.98, startBeatFraction))
            : 0;
          let seekApplied = initialFraction <= 0.005;
          const applyResumeSeek = () => {
            if (seekApplied) return;
            // Never yank playback backwards after it has already audibly started.
            if (!el.paused && el.currentTime > 0.2) {
              seekApplied = true;
              return;
            }
            const dur =
              el.duration && Number.isFinite(el.duration) && el.duration > 0
                ? el.duration
                : fallbackDurSec;
            if (dur > 0.05) {
              try {
                el.currentTime = Math.min(dur * 0.98, initialFraction * dur);
              } catch {
                // Ignore seek races; playback still starts from 0.
              }
              seekApplied = true;
            }
          };
          el.onloadedmetadata = applyResumeSeek;
          el.oncanplay = applyResumeSeek;

          el.onplay = () => {
            if (isStale()) {
              done("aborted");
              return;
            }
            applyResumeSeek();
            onBeatProgress?.(
              i,
              initialFraction,
              baseProgress + initialFraction * beatWeight,
              initialFraction
            );
            onWordBoundary?.(globalWordBase, 0);

            const tickAudio = () => {
              if (isStale() || settled) return;
              if (!el.paused) {
                const dur =
                  el.duration && Number.isFinite(el.duration) && el.duration > 0
                    ? el.duration
                    : fallbackDurSec;
                const audioMs = el.currentTime * 1000;
                const local = Math.max(0, Math.min(1, el.currentTime / dur));

                // Millisecond-accurate WordBoundary progress when Edge metadata is present!
                let wordFrac = local;
                if (clip.words.length > 0) {
                  const wi = resolveWordIndexAtMs(clip.words, audioMs);
                  if (wi >= 0) {
                    const activeW = clip.words[wi];
                    const inWord = Math.max(
                      0,
                      Math.min(
                        1,
                        (audioMs - activeW.offsetMs) /
                          Math.max(40, activeW.durationMs)
                      )
                    );
                    wordFrac = Math.min(
                      0.995,
                      (wi + inWord) / Math.max(1, clip.words.length)
                    );
                    if (wi !== lastBoundaryIdx) {
                      lastBoundaryIdx = wi;
                      onWordBoundary?.(globalWordBase + wi, 0);
                    }
                  }
                }

                onBeatProgress?.(
                  i,
                  local,
                  Math.min(0.995, baseProgress + wordFrac * beatWeight),
                  wordFrac
                );
              }
              progressRaf = window.requestAnimationFrame(tickAudio);
            };
            progressRaf = window.requestAnimationFrame(tickAudio);

            if (clip.words.length === 0) {
              let beatCounter = 0;
              beatInterval = window.setInterval(() => {
                if (isStale() || el.paused) return;
                beatCounter += 1;
                const dur =
                  el.duration && Number.isFinite(el.duration) && el.duration > 0
                    ? el.duration
                    : fallbackDurSec;
                const approx = Math.min(
                  Math.max(0, beatWords.length - 1),
                  Math.floor(Math.min(1, el.currentTime / dur) * beatWords.length)
                );
                onWordBoundary?.(
                  globalWordBase + Math.max(beatCounter, approx),
                  0
                );
              }, Math.max(200, Math.round(msPerWord() * 0.95)));
            }

            safetyTimer = window.setTimeout(() => {
              done("ended");
            }, Math.max(beatWords.length * msPerWord() * 3, 28_000));
          };

          el.onended = () => done("ended");
          el.onerror = () => done("failed");
          el.play().catch(() => done("failed"));
        }
      );

      if (outcome === "aborted" || isStale()) return;
      globalWordBase += beatWords.length;
      completedChars += beatChars;
      onBeatProgress?.(
        i,
        1,
        Math.min(0.995, completedChars / totalChars),
        1
      );
    }

    finishOnce();
  })();

  return {
    stop: () => {
      stopped = true;
      abortController?.abort();
      if (activeAbortController === abortController) {
        activeAbortController = null;
      }
      cleanupTimers();
      cleanupAudio();
      if (myGeneration === activeSpeechGeneration) {
        cancelTutorSpeech();
      }
    },
    setRate: (nextRate) => {
      currentRate = nextRate;
      if (audioEl) {
        try {
          audioEl.playbackRate = nextRate;
        } catch {
          // Ignore unsupported playbackRate changes
        }
      }
    },
  };
}

export interface DictationCallbacks {
  onStart?: () => void;
  onInterim?: (text: string) => void;
  onFinal?: (text: string) => void;
  onError?: (friendlyMessage: string) => void;
  onEnd?: () => void;
}

export interface DictationHandle {
  stop: () => void;
  abort: () => void;
}

export function startVoiceDictation(
  callbacks: DictationCallbacks
): DictationHandle | null {
  if (!isSttSupported()) {
    callbacks.onError?.(
      "Voice typing isn't supported in this browser — type your answer right here instead!"
    );
    return null;
  }

  const win = window as WindowWithSpeech;
  const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!RecognitionCtor) return null;

  try {
    const recognition = new RecognitionCtor();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      callbacks.onStart?.();
    };

    recognition.onresult = (event) => {
      let interimTranscript = "";
      let finalTranscript = "";

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript ?? "";
        if (result?.isFinal) {
          finalTranscript += `${transcript} `;
        } else {
          interimTranscript += transcript;
        }
      }

      if (interimTranscript.trim()) {
        callbacks.onInterim?.(interimTranscript.trim());
      }
      if (finalTranscript.trim()) {
        callbacks.onFinal?.(finalTranscript.trim());
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") {
        return;
      }
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        callbacks.onError?.(
          "Mic access was blocked. Allow microphone permission or type your answer below."
        );
        return;
      }
      callbacks.onError?.(
        "Couldn't hear the microphone clearly — try again or type your answer below."
      );
    };

    recognition.onend = () => {
      callbacks.onEnd?.();
    };

    recognition.start();

    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // Ignore stop race
        }
      },
      abort: () => {
        try {
          recognition.abort();
        } catch {
          // Ignore abort race
        }
      },
    };
  } catch {
    callbacks.onError?.(
      "Could not start the microphone right now — type your answer instead!"
    );
    return null;
  }
}
