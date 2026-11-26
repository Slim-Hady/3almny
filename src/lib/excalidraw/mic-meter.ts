"use client";

import { useEffect, useRef, useState } from "react";

export interface MicrophoneLevelState {
  /** Normalized RMS audio level from 0 (silence) to 1 (loud speech). */
  level: number;
  /** True whenever real speech audio is detected above ambient noise floor. */
  isSpeaking: boolean;
  /** True when the mic has been open > 2.6s with near-zero signal (hardware/OS mute warning). */
  isLikelyMuted: boolean;
  /** True once the browser Web Audio stream is connected and reading real levels. */
  hasAudioStream: boolean;
  /** Non-fatal error if getUserMedia is blocked or unavailable. */
  error: string | null;
}

const INITIAL_STATE: MicrophoneLevelState = {
  level: 0,
  isSpeaking: false,
  isLikelyMuted: false,
  hasAudioStream: false,
  error: null,
};

/**
 * Monitors real-time microphone volume using Web Audio API (`AnalyserNode`)
 * while `active` is true so users get instant visual green speaking feedback
 * and a clear warning if their mic is muted or producing zero signal.
 */
export function useMicrophoneLevel(active: boolean): MicrophoneLevelState {
  const [state, setState] = useState<MicrophoneLevelState>(INITIAL_STATE);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) {
      setState(INITIAL_STATE);
      return;
    }

    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setState({
        level: 0,
        isSpeaking: false,
        isLikelyMuted: false,
        hasAudioStream: false,
        error: null,
      });
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    const cleanup = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (stream) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors
          }
        }
        stream = null;
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    };

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });

        if (cancelled) {
          cleanup();
          return;
        }

        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;

        if (!AudioContextCtor) {
          setState({
            level: 0,
            isSpeaking: false,
            isLikelyMuted: false,
            hasAudioStream: false,
            error: null,
          });
          return;
        }

        audioCtx = new AudioContextCtor();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);

        const data = new Uint8Array(analyser.fftSize);
        const startedAt = performance.now();
        let lastSoundAt = 0;
        let smoothed = 0;
        let lastPaintAt = 0;

        const tick = (now: number) => {
          if (cancelled) return;
          analyser.getByteTimeDomainData(data);

          let sumSq = 0;
          for (let i = 0; i < data.length; i += 1) {
            const centered = (data[i]! - 128) / 128;
            sumSq += centered * centered;
          }
          const rms = Math.sqrt(sumSq / data.length);
          // Scale typical speech RMS (~0.02..0.28) cleanly into 0..1
          const normalized = Math.min(1, rms * 4.4);
          smoothed = smoothed * 0.55 + normalized * 0.45;

          const speakingNow = smoothed > 0.085;
          if (smoothed > 0.035) {
            lastSoundAt = now;
          }

          const openDuration = now - startedAt;
          const silentDuration = lastSoundAt > 0 ? now - lastSoundAt : openDuration;
          const trackMuted =
            stream?.getAudioTracks().some((t) => t.muted || !t.enabled) ?? false;
          const likelyMuted =
            trackMuted || (openDuration > 2600 && silentDuration > 2600);

          // Throttle React state updates to ~20fps for crisp, buttery UI performance
          if (now - lastPaintAt >= 50) {
            lastPaintAt = now;
            setState({
              level: smoothed,
              isSpeaking: speakingNow,
              isLikelyMuted: likelyMuted,
              hasAudioStream: true,
              error: null,
            });
          }

          rafRef.current = window.requestAnimationFrame(tick);
        };

        rafRef.current = window.requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setState({
            level: 0,
            isSpeaking: false,
            isLikelyMuted: false,
            hasAudioStream: false,
            error: "Mic level preview unavailable — check browser mic permission.",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [active]);

  return state;
}
