"use client";

export type SpeechPlaybackRate = 0.75 | 1 | 1.25;

export interface SpeakOptions {
  text: string;
  rate?: SpeechPlaybackRate;
  muted?: boolean;
  onStart?: () => void;
  onWordBoundary?: (wordIndex: number, charIndex: number) => void;
  onEnd?: () => void;
}

export interface SpeechController {
  stop: () => void;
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
      /google us english|samantha|aria|jenny|natural|enhanced|daniel/i.test(
        v.name
      )
    ) ??
    englishVoices.find((v) => v.lang.toLowerCase() === "en-us") ??
    englishVoices[0];

  cachedPreferredVoice = ranked ?? null;
  return cachedPreferredVoice;
}

export function cancelTutorSpeech(): void {
  if (isTtsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancellation quirks
    }
  }
}

/**
 * Speaks a line with browser Web Speech TTS when unmuted & available,
 * or runs a deterministic silent CC reading-pace timer (~150 wpm scaled by rate)
 * when muted or when speech synthesis is unavailable.
 */
export function speakTutorLine(options: SpeakOptions): SpeechController {
  const {
    text,
    rate = 1,
    muted = false,
    onStart,
    onWordBoundary,
    onEnd,
  } = options;

  const cleanText = text.trim();
  if (!cleanText) {
    onEnd?.();
    return { stop: () => {} };
  }

  let stopped = false;
  let fallbackInterval: number | null = null;
  let fallbackEndTimer: number | null = null;
  let safetyTimer: number | null = null;

  const cleanupTimers = () => {
    if (fallbackInterval !== null) {
      window.clearInterval(fallbackInterval);
      fallbackInterval = null;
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

  const finishOnce = () => {
    if (stopped) return;
    stopped = true;
    cleanupTimers();
    onEnd?.();
  };

  const words = cleanText.split(/\s+/).filter(Boolean);
  const wpm = 150 * rate;
  const msPerWord = Math.max(170, Math.round((60_000 / wpm)));
  const estimatedDurationMs = Math.max(2000, words.length * msPerWord + 600);

  const startSilentCaptionTimer = () => {
    if (stopped) return;
    onStart?.();
    let wordIdx = 0;
    let charOffset = 0;

    onWordBoundary?.(0, 0);

    fallbackInterval = window.setInterval(() => {
      if (stopped) return;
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

  if (muted || !isTtsSupported()) {
    startSilentCaptionTimer();
    return {
      stop: () => {
        stopped = true;
        cleanupTimers();
      },
    };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(cleanText);
    utterance.rate = rate;
    utterance.pitch = 1.03;
    utterance.lang = "en-US";

    const voice = pickNaturalEnglishVoice();
    if (voice) {
      utterance.voice = voice;
    }

    let boundaryFired = false;
    let wordCounter = 0;

    utterance.onstart = () => {
      if (stopped) return;
      onStart?.();
      // Gentle synthetic beat fallback if a browser voice doesn't emit onboundary
      fallbackInterval = window.setInterval(() => {
        if (stopped || boundaryFired) return;
        wordCounter += 1;
        onWordBoundary?.(wordCounter, 0);
      }, Math.max(260, msPerWord));
    };

    utterance.onboundary = (event) => {
      if (stopped) return;
      boundaryFired = true;
      wordCounter += 1;
      onWordBoundary?.(wordCounter, event.charIndex ?? 0);
    };

    utterance.onend = () => {
      finishOnce();
    };

    utterance.onerror = () => {
      // Fall back gracefully to silent CC pace if browser blocks autoplay TTS
      if (stopped) return;
      cleanupTimers();
      startSilentCaptionTimer();
    };

    // Safety net in case speechSynthesis hangs silently on a headless or locked tab
    safetyTimer = window.setTimeout(() => {
      if (!stopped) {
        finishOnce();
      }
    }, Math.max(estimatedDurationMs * 2.4, 10_000));

    window.speechSynthesis.speak(utterance);
  } catch {
    startSilentCaptionTimer();
  }

  return {
    stop: () => {
      stopped = true;
      cleanupTimers();
      cancelTutorSpeech();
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
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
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
