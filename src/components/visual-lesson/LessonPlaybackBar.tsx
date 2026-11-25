"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import type { PlaybackSpeed } from "@/components/visual-lesson/engines/types";
import {
  makeVisualStepKey,
  type VisualModule,
} from "@/lib/visual-lesson/types";

interface LessonPlaybackBarProps {
  module: VisualModule;
  stepIndex: number;
  isPlaying: boolean;
  playbackSpeed: PlaybackSpeed;
  completedStepKeys: ReadonlySet<string>;
  unlockedCheckpoints: ReadonlySet<string>;
  hasNextModule: boolean;
  hasPrevModule: boolean;
  onTogglePlay: () => void;
  onReplay: () => void;
  onChangeSpeed: (speed: PlaybackSpeed) => void;
  onSelectStep: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
}

const SPEEDS: readonly PlaybackSpeed[] = [0.75, 1, 1.5];

export function LessonPlaybackBar({
  module,
  stepIndex,
  isPlaying,
  playbackSpeed,
  completedStepKeys,
  unlockedCheckpoints,
  hasNextModule,
  hasPrevModule,
  onTogglePlay,
  onReplay,
  onChangeSpeed,
  onSelectStep,
  onPrev,
  onNext,
}: LessonPlaybackBarProps) {
  const isFlashcard = module.visualType === "flashcard_deck";
  const steps = module.steps;
  const activeStep = steps[stepIndex] ?? null;

  const isCurrentCheckpointLocked = Boolean(
    activeStep?.checkpoint &&
      !unlockedCheckpoints.has(makeVisualStepKey(module.moduleId, stepIndex))
  );

  // Determine the highest step index the student can jump to without bypassing a locked checkpoint
  let maxReachableIndex = Math.max(0, steps.length - 1);
  for (let i = 0; i < steps.length; i += 1) {
    const s = steps[i];
    if (
      s.checkpoint &&
      !unlockedCheckpoints.has(makeVisualStepKey(module.moduleId, i))
    ) {
      maxReachableIndex = i;
      break;
    }
  }

  const isFirstStepOfLesson = stepIndex === 0 && !hasPrevModule;
  const isLastStepOfModule = isFlashcard || stepIndex >= steps.length - 1;
  const isLastStepOfLesson = isLastStepOfModule && !hasNextModule;

  return (
    <div
      data-testid="lesson-playback-bar"
      className="card-brutal mt-4 flex flex-col gap-3 rounded-xl px-4 py-3 lg:flex-row lg:items-center lg:justify-between"
    >
      {/* Left: Play/Pause, Replay, Speed (for 2.5D animated modules) */}
      {!isFlashcard ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="playback-toggle"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause animation" : "Play animation"}
            className={`btn-tactile rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B] ${
              isPlaying ? "bg-[#F4D37B]" : "bg-[#B8E0A8]"
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="playback-replay"
            onClick={onReplay}
            title="Replay current step (R)"
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Replay</span>
            <kbd className="rounded border border-[#D8CFC0] bg-[#FAF6EE] px-1 text-[10px] text-[#57534E]">
              R
            </kbd>
          </button>

          <div
            role="group"
            aria-label="Animation speed"
            className="inline-flex items-center rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-0.5"
          >
            {SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[11px] font-bold transition-colors ${
                  playbackSpeed === spd
                    ? "bg-[#18181B] text-[#FAF6EE]"
                    : "text-[#57534E] hover:text-[#18181B]"
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2 font-mono text-xs text-[#57534E]">
          <span className="rounded-md border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-bold text-[#18181B]">
            SPACE
          </span>
          <span>Flip card</span>
          <span>·</span>
          <span className="rounded-md border border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-bold text-[#18181B]">
            ← →
          </span>
          <span>Switch card</span>
        </div>
      )}

      {/* Center: Clickable IN THIS LESSON Step Timeline */}
      {!isFlashcard && steps.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 hidden font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase xl:inline">
            In this lesson
          </span>
          {steps.map((s, idx) => {
            const key = makeVisualStepKey(module.moduleId, idx);
            const isActive = idx === stepIndex;
            const isCompleted = completedStepKeys.has(key);
            const hasCheckpoint = Boolean(s.checkpoint);
            const isCheckpointStillLocked =
              hasCheckpoint && !unlockedCheckpoints.has(key);
            const isBlocked = idx > maxReachableIndex;

            return (
              <button
                key={key}
                type="button"
                disabled={isBlocked}
                data-testid={`timeline-step-${idx}`}
                onClick={() => onSelectStep(idx)}
                title={
                  isBlocked
                    ? "Unlock the earlier checkpoint first"
                    : `Step ${idx + 1}: ${s.heading}`
                }
                className={`inline-flex h-8 min-w-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border-[1.5px] px-2 font-mono text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                  isActive
                    ? "border-[#18181B] bg-[#E86F51] text-[#FFFDF8] shadow-[2px_2px_0px_#18181B]"
                    : isCompleted
                      ? "border-[#18181B] bg-[#B8E0A8] text-[#18181B]"
                      : "border-[#D8CFC0] bg-[#FAF6EE] text-[#18181B] hover:border-[#18181B]"
                }`}
              >
                {isCheckpointStillLocked ? (
                  <Lock className="h-3 w-3" />
                ) : isCompleted && !isActive ? (
                  <Check className="h-3 w-3" />
                ) : null}
                <span>{idx + 1}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Right: Prev / Next (or Check to Unlock) */}
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          data-testid="step-prev-button"
          disabled={isFirstStepOfLesson}
          onClick={onPrev}
          className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Prev</span>
        </button>

        <button
          type="button"
          data-testid="step-next-button"
          disabled={isCurrentCheckpointLocked || isLastStepOfLesson}
          onClick={onNext}
          className={`btn-tactile rounded-lg px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B] ${
            isCurrentCheckpointLocked
              ? "bg-[#F4D37B]"
              : isLastStepOfModule && hasNextModule
                ? "bg-[#DDD6FE]"
                : "bg-[#B8E0A8]"
          }`}
        >
          {isCurrentCheckpointLocked ? (
            <>
              <Lock className="h-3.5 w-3.5" />
              <span>Check to Unlock</span>
            </>
          ) : isLastStepOfModule && hasNextModule ? (
            <>
              <span>Next Topic</span>
              <ChevronRight className="h-4 w-4" />
            </>
          ) : isLastStepOfLesson ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>Lesson Complete</span>
            </>
          ) : (
            <>
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
