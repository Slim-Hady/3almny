"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hand,
  HelpCircle,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { TutorVoiceStatus } from "@/components/excalidraw/AlmyLiveTutorOverlay";
import {
  TUTOR_VOICES,
  type SpeechPlaybackRate,
  type TutorVoiceId,
} from "@/lib/excalidraw/speech";
import {
  buildCaptionCueTimeline,
  splitCaptionCues,
} from "@/lib/excalidraw/caption";

export interface ExcalidrawCaptionBarProps {
  mode: "LIVE_TUTOR" | "GUIDED_CHECK";
  captionText: string;
  topicNumber: number;
  topicTitle: string;
  stepIndex: number;
  totalStepsInTopic: number;
  isPlaying: boolean;
  voiceStatus?: TutorVoiceStatus;
  /** 0..1 playback progress synced directly to Andrew's live audio for word highlighting. */
  speechProgress?: number;
  /** 0..1 progress INSIDE the current beat (drives cue splitting + karaoke). */
  beatSpeechProgress?: number;
  /** Live pen activity label shown alongside SPEAKING (e.g. "Drawing lecture sketch..."). */
  penPhaseLabel?: string;
  /** Live beat counter synced 1-to-1 with whiteboard drawing beats (e.g. Beat 2/5). */
  beatProgress?: { current: number; total: number } | null;
  isMuted: boolean;
  showCaptions: boolean;
  rate: SpeechPlaybackRate;
  voiceId: TutorVoiceId;
  canPrev: boolean;
  canNext: boolean;
  onTogglePlay: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onReplayStep: () => void;
  onToggleMute: () => void;
  onToggleCaptions: () => void;
  onRateChange: (rate: SpeechPlaybackRate) => void;
  onVoiceChange: (voiceId: TutorVoiceId) => void;
  onPauseAndAsk: () => void;
  onOpenGuidedCheck?: () => void;
}

export function ExcalidrawCaptionBar({
  mode,
  captionText,
  topicNumber,
  topicTitle,
  stepIndex,
  totalStepsInTopic,
  isPlaying,
  voiceStatus = "idle",
  speechProgress = 0,
  beatSpeechProgress,
  penPhaseLabel,
  beatProgress = null,
  isMuted,
  showCaptions,
  rate,
  voiceId,
  canPrev,
  canNext,
  onTogglePlay,
  onPrevStep,
  onNextStep,
  onReplayStep,
  onToggleMute,
  onToggleCaptions,
  onRateChange,
  onVoiceChange,
  onPauseAndAsk,
  onOpenGuidedCheck,
}: ExcalidrawCaptionBarProps) {
  const prefersReduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);

  // Always keep captions visible when muted so silent learners never miss an explanation
  const captionsVisible = showCaptions || isMuted;
  const topicCode = String(Math.max(1, topicNumber)).padStart(2, "0");

  // Split the FULL spoken beat into short cues — never hide words the tutor says.
  const cueTimeline = useMemo(() => {
    const cues = splitCaptionCues(captionText, 8);
    return buildCaptionCueTimeline(cues);
  }, [captionText]);

  const wordProgress = Math.max(
    0,
    Math.min(1, beatSpeechProgress ?? speechProgress)
  );

  const isLiveHighlight =
    voiceStatus === "speaking" &&
    wordProgress > 0 &&
    wordProgress < 0.995 &&
    cueTimeline.cues.length > 0;

  const activeCueIdx = useMemo(() => {
    const idx = cueTimeline.ends.findIndex((end) => wordProgress <= end);
    return idx === -1 ? Math.max(0, cueTimeline.cues.length - 1) : idx;
  }, [cueTimeline, wordProgress]);

  const activeCue = cueTimeline.cues[activeCueIdx] ?? "";
  const cueWords = activeCue.split(" ").filter(Boolean);
  const activeWordIdx = useMemo(() => {
    if (!isLiveHighlight || cueWords.length === 0) return -1;
    const cueStartFrac =
      activeCueIdx === 0 ? 0 : cueTimeline.ends[activeCueIdx - 1] ?? 0;
    const cueEndFrac = cueTimeline.ends[activeCueIdx] ?? 1;
    const span = Math.max(0.0001, cueEndFrac - cueStartFrac);
    const local = Math.max(0, Math.min(0.999, (wordProgress - cueStartFrac) / span));
    return Math.min(cueWords.length - 1, Math.floor(local * cueWords.length));
  }, [activeCueIdx, cueTimeline.ends, cueWords.length, isLiveHighlight, wordProgress]);

  const visibleCueIndices = useMemo(() => {
    if (expanded) return cueTimeline.cues.map((_, idx) => idx);
    if (cueTimeline.cues.length <= 3) {
      return cueTimeline.cues.map((_, idx) => idx);
    }
    const start = Math.max(
      0,
      Math.min(activeCueIdx - 1, cueTimeline.cues.length - 3)
    );
    return [start, start + 1, start + 2];
  }, [activeCueIdx, cueTimeline.cues, expanded]);

  // Smoothly keep the currently spoken cue/word visible inside the caption box
  useEffect(() => {
    if (!activeWordRef.current) return;
    activeWordRef.current.scrollIntoView({
      block: "nearest",
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, [activeCueIdx, activeWordIdx, prefersReduced]);

  const isLongCaption =
    cueTimeline.cues.length > 2 || captionText.length > 220;
  const clampedProgress = Math.max(0, Math.min(1, speechProgress));

  return (
    <div
      data-testid="excalidraw-caption-bar"
      className="flex flex-col gap-2 border-t-2 border-[#18181B] bg-[#FFFDF8] px-3 py-2.5 sm:px-4"
    >
      {/* Live Word-Highlighted Mentor Spoken Transcript Box */}
      <AnimatePresence mode="wait">
        {captionsVisible && captionText ? (
          <motion.div
            key={captionText}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            data-testid="excalidraw-cc-pill"
            className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-lg border-2 border-[#18181B] bg-[#232326] shadow-[2px_2px_0px_#18181B]"
          >
            {/* Status & Expand Header Strip */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#1B1B1E] px-3 py-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-block rounded-[3px] bg-[#F4D37B] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B]">
                  MENTOR TRANSCRIPT
                </span>
                {voiceStatus === "preparing" ? (
                  <span
                    data-testid="excalidraw-voice-status"
                    className="inline-flex items-center gap-1 rounded-[3px] bg-[#E86F51] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#FFFDF8]"
                  >
                    <span className="inline-block h-1.5 w-1.5 animate-ping rounded-full bg-[#F4D37B]" />
                    PREPARING VOICE...
                  </span>
                ) : voiceStatus === "speaking" ? (
                  <span
                    data-testid="excalidraw-voice-status"
                    className="inline-flex items-center gap-1 rounded-[3px] bg-[#B8E0A8] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B]"
                  >
                    <Volume2 className="h-2.5 w-2.5" />
                    SPEAKING
                  </span>
                ) : null}
                {beatProgress &&
                beatProgress.total > 1 &&
                voiceStatus === "speaking" ? (
                  <span
                    data-testid="excalidraw-beat-progress"
                    className="inline-flex items-center rounded-[3px] bg-[#DDD6FE] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B]"
                  >
                    BEAT {beatProgress.current}/{beatProgress.total}
                  </span>
                ) : null}
                {penPhaseLabel && voiceStatus === "speaking" ? (
                  <span className="hidden items-center gap-1 rounded-[3px] bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-[#F4D37B] sm:inline-flex">
                    <PenTool className="h-2.5 w-2.5" />
                    {penPhaseLabel}
                  </span>
                ) : null}
              </div>

              {isLongCaption ? (
                <button
                  type="button"
                  data-testid="excalidraw-cc-expand"
                  onClick={() => setExpanded((e) => !e)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F4D37B] transition-colors hover:bg-white/10"
                >
                  {expanded ? (
                    <>
                      <span>Compact</span>
                      <ChevronDown className="h-3 w-3" />
                    </>
                  ) : (
                    <>
                      <span>Expand</span>
                      <ChevronUp className="h-3 w-3" />
                    </>
                  )}
                </button>
              ) : null}
            </div>

            {/* Scrollable Spoken Explanation Text — split into short cues, word-highlighted live */}
            <div
              className={`${
                expanded ? "max-h-56" : "max-h-28"
              } overflow-y-auto px-3.5 py-2 text-left transition-[max-height] duration-200`}
            >
              <div className="space-y-1">
                {visibleCueIndices.map((idx) => {
                  const cue = cueTimeline.cues[idx] ?? "";
                  const isActive = idx === activeCueIdx;
                  const words = cue.split(" ").filter(Boolean);
                  return (
                    <p
                      key={`${idx}-${cue}`}
                      className={`font-sans text-[13px] leading-relaxed font-medium sm:text-[13.5px] ${
                        isActive ? "text-[#FAF6EE]" : "text-[#FAF6EE]/45"
                      }`}
                    >
                      {isActive && isLiveHighlight
                        ? words.map((word, wi) => {
                            const isCurrent = wi === activeWordIdx;
                            return (
                              <span
                                key={`${wi}-${word}`}
                                ref={isCurrent ? activeWordRef : undefined}
                                className={
                                  isCurrent
                                    ? "rounded-[3px] bg-[#F4D37B] px-1 py-0.5 font-semibold text-[#18181B]"
                                    : "text-[#FAF6EE]"
                                }
                              >
                                {word}
                                {wi < words.length - 1 ? " " : ""}
                              </span>
                            );
                          })
                        : cue}
                    </p>
                  );
                })}
              </div>
            </div>

            {/* Live Speech Progress Hairline */}
            {voiceStatus === "speaking" ? (
              <div className="h-1 w-full bg-white/10">
                <div
                  className="h-full bg-[#F4D37B] transition-[width] duration-100 ease-linear"
                  style={{ width: `${Math.round(clampedProgress * 100)}%` }}
                />
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Main Playback, Voice Picker & Pause-and-Ask Control Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Playback Transport */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="excalidraw-play-toggle"
            onClick={onTogglePlay}
            className={`btn-tactile rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold ${
              isPlaying
                ? "bg-[#F4D37B] text-[#18181B]"
                : "bg-[#B8E0A8] text-[#18181B]"
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="excalidraw-prev-step"
            disabled={!canPrev}
            onClick={onPrevStep}
            aria-label="Previous beat"
            title="Previous beat"
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Prev beat</span>
          </button>

          <button
            type="button"
            data-testid="excalidraw-next-step"
            disabled={!canNext}
            onClick={onNextStep}
            aria-label="Next beat"
            title="Next beat"
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            <span className="hidden sm:inline">Next beat</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-testid="excalidraw-replay-step"
            onClick={onReplayStep}
            aria-label="Replay current step"
            title="Replay this step"
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Replay</span>
          </button>

          {/* Topic & Step Progress Pill */}
          <span className="ml-1 hidden items-center gap-1.5 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B] xl:inline-flex">
            <span className="text-[#E86F51]">T{topicCode}</span>
            <span className="max-w-[160px] truncate font-medium text-[#57534E]">
              {topicTitle}
            </span>
            <span className="text-[#57534E]">·</span>
            <span>
              Step {stepIndex + 1}/{Math.max(1, totalStepsInTopic)}
            </span>
          </span>
        </div>

        {/* Right: Neural Voice Selector, Mute, CC, Speed, Guided Check & Pause & Ask */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Quick Neural Voice Select */}
          <label className="inline-flex items-center gap-1 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-2 py-1 font-mono text-[11px] font-bold text-[#18181B]">
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#E86F51]" />
            <span className="sr-only">Tutor Voice</span>
            <select
              data-testid="excalidraw-voice-select"
              value={voiceId}
              onChange={(e) => onVoiceChange(e.target.value as TutorVoiceId)}
              className="cursor-pointer bg-transparent pr-1 font-mono text-[11px] font-bold text-[#18181B] focus:outline-none"
            >
              {TUTOR_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            data-testid="excalidraw-mute-toggle"
            onClick={onToggleMute}
            aria-label={isMuted ? "Unmute tutor voice" : "Mute tutor voice"}
            title={isMuted ? "Unmute voice" : "Mute voice (CC stays on)"}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border-[1.5px] border-[#18181B] px-2.5 py-1.5 font-mono text-[11px] font-bold ${
              isMuted
                ? "bg-[#F09AA0]/45 text-[#18181B]"
                : "bg-[#FAF6EE] text-[#18181B]"
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {isMuted ? "Muted" : "Sound"}
            </span>
          </button>

          <button
            type="button"
            data-testid="excalidraw-cc-toggle"
            onClick={onToggleCaptions}
            aria-pressed={captionsVisible}
            title="Toggle captions"
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border-[1.5px] border-[#18181B] px-2.5 py-1.5 font-mono text-[11px] font-bold ${
              captionsVisible
                ? "bg-[#232326] text-[#F4D37B]"
                : "bg-[#FAF6EE] text-[#57534E]"
            }`}
          >
            <Captions className="h-3.5 w-3.5" />
            <span>CC</span>
          </button>

          <div
            role="group"
            aria-label="Narration speed"
            className="inline-flex items-center rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-0.5"
          >
            {([0.75, 1, 1.25] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRateChange(r)}
                className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[10.5px] font-bold transition-colors ${
                  rate === r
                    ? "bg-[#F4D37B] text-[#18181B]"
                    : "text-[#57534E] hover:text-[#18181B]"
                }`}
              >
                {r}×
              </button>
            ))}
          </div>

          {mode === "GUIDED_CHECK" && onOpenGuidedCheck ? (
            <button
              type="button"
              data-testid="excalidraw-pop-check-btn"
              onClick={onOpenGuidedCheck}
              className="btn-tactile rounded-lg bg-[#B8E0A8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span>Pop Question</span>
            </button>
          ) : null}

          <button
            type="button"
            data-testid="excalidraw-pause-ask-btn"
            onClick={onPauseAndAsk}
            className="btn-tactile rounded-lg bg-[#DDD6FE] px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            <Hand className="h-3.5 w-3.5" />
            <span>Pause &amp; Ask</span>
          </button>
        </div>
      </div>
    </div>
  );
}
