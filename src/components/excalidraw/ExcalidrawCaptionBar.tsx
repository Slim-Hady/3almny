"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Hand,
  HelpCircle,
  Pause,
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

export interface ExcalidrawCaptionBarProps {
  mode: "LIVE_TUTOR" | "GUIDED_CHECK";
  captionText: string;
  topicNumber: number;
  topicTitle: string;
  stepIndex: number;
  totalStepsInTopic: number;
  isPlaying: boolean;
  voiceStatus?: TutorVoiceStatus;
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
  // Always keep captions visible when muted so silent learners never miss an explanation
  const captionsVisible = showCaptions || isMuted;
  const topicCode = String(Math.max(1, topicNumber)).padStart(2, "0");

  return (
    <div
      data-testid="excalidraw-caption-bar"
      className="flex flex-col gap-2 border-t-2 border-[#18181B] bg-[#FFFDF8] px-3 py-2.5 sm:px-4"
    >
      {/* YouTube-Style High-Contrast CC Subtitle Box (supports rich 3-4 sentence explanations) */}
      <AnimatePresence mode="wait">
        {captionsVisible && captionText ? (
          <motion.div
            key={captionText}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            data-testid="excalidraw-cc-pill"
            className="mx-auto max-h-24 w-full max-w-5xl overflow-y-auto rounded-lg border-2 border-[#18181B] bg-[#232326] px-3.5 py-2 text-left shadow-[2px_2px_0px_#18181B] sm:text-center"
          >
            <p className="font-sans text-xs leading-relaxed font-medium text-[#FAF6EE] sm:text-[13px]">
              <span className="mr-2 inline-block rounded-[3px] bg-[#F4D37B] px-1.5 py-0.5 align-middle font-mono text-[9.5px] font-bold text-[#18181B]">
                CC
              </span>
              {voiceStatus === "preparing" ? (
                <span
                  data-testid="excalidraw-voice-status"
                  className="mr-2 inline-flex items-center gap-1 rounded-[3px] bg-[#E86F51] px-1.5 py-0.5 align-middle font-mono text-[9.5px] font-bold text-[#FFFDF8]"
                >
                  <span className="inline-block h-1.5 w-1.5 animate-ping rounded-full bg-[#F4D37B]" />
                  PREPARING VOICE...
                </span>
              ) : voiceStatus === "speaking" ? (
                <span
                  data-testid="excalidraw-voice-status"
                  className="mr-2 inline-flex items-center gap-1 rounded-[3px] bg-[#B8E0A8] px-1.5 py-0.5 align-middle font-mono text-[9.5px] font-bold text-[#18181B]"
                >
                  <Volume2 className="h-2.5 w-2.5" />
                  SPEAKING
                </span>
              ) : null}
              {captionText}
            </p>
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
            aria-label="Previous step"
            title="Previous step"
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </button>

          <button
            type="button"
            data-testid="excalidraw-next-step"
            disabled={!canNext}
            onClick={onNextStep}
            aria-label="Next step"
            title="Next step"
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            <span className="hidden sm:inline">Next</span>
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
