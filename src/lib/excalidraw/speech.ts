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
  onWordBoundary?: (wordIndex: number, charIndex: number) => void;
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

// Client-side Blob URL cache & in-flight deduplication for Neural TTS MP3s
const MAX_CLIENT_AUDIO_CACHE = 40;
const clientAudioCache = new Map<string, string>();
const inFlightAudioFetches = new Map<string, Promise<string | null>>();
let activeAudioEl: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
let activeSpeechGeneration = 0;

function buildAudioCacheKey(voice: TutorVoiceId, text: string): string {
  return `${voice}::${text.trim()}`;
}

async function fetchNeuralAudioUrl(
  text: string,
  voice: TutorVoiceId,
  signal?: AbortSignal
): Promise<string | null> {
  const clean = text.trim();
  if (!clean) return null;
  const key = buildAudioCacheKey(voice, clean);

  const cached = clientAudioCache.get(key);
  if (cached) {
    return cached;
  }

  const existing = inFlightAudioFetches.get(key);
  if (existing) {
    return existing;
  }

  const promise = (async (): Promise<string | null> => {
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
      const blob = await res.blob();
      if (blob.size < 128) return null;
      const objectUrl = URL.createObjectURL(blob);

      if (clientAudioCache.size >= MAX_CLIENT_AUDIO_CACHE) {
        const oldestKey = clientAudioCache.keys().next().value;
        if (oldestKey !== undefined) {
          const oldUrl = clientAudioCache.get(oldestKey);
          clientAudioCache.delete(oldestKey);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
        }
      }
      clientAudioCache.set(key, objectUrl);
      return objectUrl;
    } catch {
      return null;
    } finally {
      inFlightAudioFetches.delete(key);
    }
  })();

  inFlightAudioFetches.set(key, promise);
  return promise;
}

/**
 * Quietly pre-warms the next step's Neural MP3 audio while the current step plays,
 * making transitions between Excalidraw steps instantaneous (0ms).
 */
export function prefetchTutorSpeech(
  text: string,
  voice: TutorVoiceId = "andrew"
): void {
  if (typeof window === "undefined") return;
  const clean = text.trim();
  if (!clean) return;
  const key = buildAudioCacheKey(voice, clean);
  if (clientAudioCache.has(key) || inFlightAudioFetches.has(key)) return;
  void fetchNeuralAudioUrl(clean, voice);
}

let cachedPreferredVoice: SpeechSynthesisVoice | null = null;

function pickNaturalEnglishVoice(): SpeechSynthesisVoice | null {
  if (!isTtsSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return cachedPreferredVoice;

  const englishVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith("en")
  );
  if (englishVoices.length === 0) return null;

  const ranked =
    englishVoices.find((v) =>
      /google us english|samantha|aria|jenny|natural|enhanced|andrew|emma/i.test(
        v.name
      )
    ) ??
    englishVoices.find((v) => v.lang.toLowerCase() === "en-us") ??
    englishVoices[0];

  cachedPreferredVoice = ranked ?? null;
  return cachedPreferredVoice;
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
 * Speaks a tutor line using our studio-quality Neural TTS endpoint (`/api/v1/tts`)
 * with strict single-voice serialization (never overlaps two voices!) + live playbackRate.
 */
export function speakTutorLine(options: SpeakOptions): SpeechController {
  const {
    text,
    rate = 1,
    muted = false,
    voice = getSavedTutorVoice(),
    onLoadingStart,
    onStart,
    onWordBoundary,
    onEnd,
  } = options;

  const cleanText = text.trim();
  if (!cleanText) {
    onEnd?.();
    return { stop: () => {}, setRate: () => {} };
  }

  // Strictly invalidate ALL prior pending fetches, playing audio, or browser utterances
  cancelTutorSpeech();
  const myGeneration = activeSpeechGeneration;

  let stopped = false;
  let currentRate: SpeechPlaybackRate = rate;
  let audioEl: HTMLAudioElement | null = null;
  let abortController: AbortController | null = null;
  let beatInterval: number | null = null;
  let fallbackEndTimer: number | null = null;
  let safetyTimer: number | null = null;

  const isStale = () => stopped || myGeneration !== activeSpeechGeneration;

  const cleanupTimers = () => {
    if (beatInterval !== null) {
      window.clearInterval(beatInterval);
      beatInterval = null;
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
      if (activeAudioEl === audioEl) {
        activeAudioEl = null;
      }
      audioEl = null;
    }
  };

  const finishOnce = () => {
    if (isStale()) return;
    stopped = true;
    cleanupTimers();
    cleanupAudio();
    onEnd?.();
  };

  const words = cleanText.split(/\s+/).filter(Boolean);
  const wpm = 155 * currentRate;
  const msPerWord = Math.max(165, Math.round(60_000 / wpm));
  const estimatedDurationMs = Math.max(2400, words.length * msPerWord + 700);

  const startSilentCaptionTimer = () => {
    if (isStale()) return;
    onStart?.();
    let wordIdx = 0;
    let charOffset = 0;

    onWordBoundary?.(0, 0);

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

  const startBrowserWebSpeechFallback = () => {
    if (isStale()) return;
    if (!isTtsSupported()) {
      startSilentCaptionTimer();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(
        cleanText.replace(/\b3almny\b/gi, "Allimni")
      );
      utterance.rate = currentRate;
      utterance.pitch = 1.02;
      utterance.lang = "en-US";

      const browserVoice = pickNaturalEnglishVoice();
      if (browserVoice) {
        utterance.voice = browserVoice;
      }

      let boundaryFired = false;
      let wordCounter = 0;

      utterance.onstart = () => {
        if (isStale()) {
          window.speechSynthesis.cancel();
          return;
        }
        onStart?.();
        beatInterval = window.setInterval(() => {
          if (isStale() || boundaryFired) return;
          wordCounter += 1;
          onWordBoundary?.(wordCounter, 0);
        }, Math.max(240, msPerWord));
      };

      utterance.onboundary = (event) => {
        if (isStale()) return;
        boundaryFired = true;
        wordCounter += 1;
        onWordBoundary?.(wordCounter, event.charIndex ?? 0);
      };

      utterance.onend = () => finishOnce();
      utterance.onerror = () => {
        if (isStale()) return;
        cleanupTimers();
        startSilentCaptionTimer();
      };

      safetyTimer = window.setTimeout(() => {
        if (!isStale()) finishOnce();
      }, Math.max(estimatedDurationMs * 2.4, 15_000));

      window.speechSynthesis.speak(utterance);
    } catch {
      startSilentCaptionTimer();
    }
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

  const cacheKey = buildAudioCacheKey(voice, cleanText);
  if (!clientAudioCache.has(cacheKey)) {
    onLoadingStart?.();
  }

  void (async () => {
    let audioUrl = await fetchNeuralAudioUrl(
      cleanText,
      voice,
      abortController?.signal
    );
    if (isStale() || abortController?.signal.aborted) return;

    // One quick automatic retry on transient network hiccup so we stay on crisp Neural voice!
    if (!audioUrl) {
      audioUrl = await fetchNeuralAudioUrl(
        cleanText,
        voice,
        abortController?.signal
      );
      if (isStale() || abortController?.signal.aborted) return;
    }

    if (!audioUrl || typeof Audio === "undefined") {
      // Only fallback if genuinely unavailable and NOT superseded/aborted
      if (!isStale()) {
        startBrowserWebSpeechFallback();
      }
      return;
    }

    try {
      const el = new Audio(audioUrl);
      el.playbackRate = currentRate;
      el.preload = "auto";
      audioEl = el;
      activeAudioEl = el;

      let beatCounter = 0;
      el.onplay = () => {
        if (isStale()) {
          cleanupAudio();
          return;
        }
        onStart?.();
        onWordBoundary?.(0, 0);
        cleanupTimers();
        beatInterval = window.setInterval(() => {
          if (isStale() || el.paused) return;
          beatCounter += 1;
          const progress =
            el.duration && Number.isFinite(el.duration) && el.duration > 0
              ? Math.min(1, el.currentTime / el.duration)
              : 0;
          const approxWord = Math.min(
            words.length - 1,
            Math.floor(progress * words.length)
          );
          onWordBoundary?.(Math.max(beatCounter, approxWord), 0);
        }, Math.max(210, Math.round(msPerWord * 0.95)));
      };

      el.onended = () => {
        finishOnce();
      };

      el.onerror = () => {
        if (isStale()) return;
        cleanupTimers();
        cleanupAudio();
        startSilentCaptionTimer();
      };

      safetyTimer = window.setTimeout(() => {
        if (!isStale()) finishOnce();
      }, Math.max(estimatedDurationMs * 3, 45_000));

      await el.play();
    } catch {
      if (isStale()) return;
      cleanupTimers();
      cleanupAudio();
      // Browser autoplay restriction -> silent CC reading pace (never robotic eSpeak)
      startSilentCaptionTimer();
    }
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

/**
 * Starts browser SpeechRecognition / webkitSpeechRecognition for Hold-to-Speak.
 * Returns null if unsupported so callers seamlessly stay in Type-Instead-of-Mic mode.
 */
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
