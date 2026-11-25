"use client";

import { useState, type FormEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  Lock,
  MousePointerClick,
  Send,
  Sparkles,
} from "lucide-react";
import { AlmyInlineLoader } from "@/components/mascot/AlmyPixelLoader";
import { RichMathText } from "@/components/math/MathRenderer";
import {
  MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL,
  type SubmitCheckpointResponse,
  type VisualCheckpoint,
} from "@/lib/visual-lesson/types";

interface CheckpointOverlayProps {
  checkpoint: VisualCheckpoint;
  unlocked: boolean;
  attempts: number;
  submitting: boolean;
  lastResult: SubmitCheckpointResponse | null;
  errorMessage: string | null;
  onSubmitOption: (optionIndex: number) => void;
  onSubmitShortAnswer: (answerText: string) => void;
  onRevealSolution: () => void;
  onContinueNext: () => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

export function CheckpointOverlay({
  checkpoint,
  unlocked,
  attempts,
  submitting,
  lastResult,
  errorMessage,
  onSubmitOption,
  onSubmitShortAnswer,
  onRevealSolution,
  onContinueNext,
}: CheckpointOverlayProps) {
  const shouldReduceMotion = useReducedMotion();
  const [answerText, setAnswerText] = useState("");
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const canReveal =
    !unlocked &&
    (lastResult?.canRevealSolution ||
      attempts >= MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL);

  const showHint = !unlocked && attempts > 0;
  const activeHint = lastResult?.hint?.trim() || checkpoint.hint;
  const revealedExplanation =
    lastResult?.explanation?.trim() || checkpoint.explanationOnReveal;

  function handleShortSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = answerText.trim();
    if (!cleaned || submitting) return;
    onSubmitShortAnswer(cleaned);
  }

  return (
    <motion.section
      data-testid="checkpoint-overlay"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className={`mt-3 rounded-xl border-2 border-[#18181B] p-4 shadow-[3px_3px_0px_#18181B] ${
        unlocked ? "bg-[#E6F5DF]" : "bg-[#FFFDF8]"
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-md border-[1.5px] border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase ${
              unlocked
                ? "bg-[#B8E0A8] text-[#18181B]"
                : "bg-[#F4D37B] text-[#18181B]"
            }`}
          >
            {unlocked ? (
              <>
                <CheckCircle2 className="h-3 w-3" />
                <span>Checkpoint Unlocked</span>
              </>
            ) : (
              <>
                <Lock className="h-3 w-3" />
                <span>Quick Check to Unlock</span>
              </>
            )}
          </span>
          <span className="rounded border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
            Slide {checkpoint.slideNumber}
          </span>
        </div>

        {!unlocked && attempts > 0 ? (
          <span className="font-mono text-[11px] font-bold text-[#57534E]">
            Attempt {attempts} of {MAX_CHECKPOINT_ATTEMPTS_BEFORE_REVEAL}
          </span>
        ) : null}
      </div>

      {/* Prompt */}
      <div className="mt-2.5 text-sm font-bold text-[#18181B] [&_p]:text-sm [&_p]:font-bold">
        <RichMathText text={checkpoint.prompt} />
      </div>

      {/* Unlocked Solution & Continue Banner */}
      {unlocked ? (
        <div className="mt-3 space-y-3">
          {lastResult?.feedback ? (
            <p className="font-mono text-xs font-bold text-[#27431D]">
              {lastResult.feedback}
            </p>
          ) : null}

          <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] p-3">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
              <Sparkles className="h-3 w-3 text-[#E86F51]" />
              <span>Why it works</span>
            </div>
            <div className="mt-1">
              <RichMathText text={revealedExplanation} />
            </div>
          </div>

          <button
            type="button"
            data-testid="checkpoint-continue-button"
            onClick={onContinueNext}
            className="btn-tactile rounded-lg bg-[#B8E0A8] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            <span>Continue</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {/* Kind 1: Click Node on 2.5D Stage */}
          {checkpoint.kind === "click_node" ? (
            <div className="flex items-center gap-2.5 rounded-lg border-[1.5px] border-dashed border-[#18181B] bg-[#FAF6EE] px-3.5 py-2.5">
              <MousePointerClick className="h-4 w-4 shrink-0 text-[#E86F51]" />
              <span className="font-mono text-xs font-medium text-[#18181B]">
                {submitting
                  ? "Checking your pick..."
                  : "Click the matching item directly on the stage above."}
              </span>
            </div>
          ) : null}

          {/* Kind 2: Multiple Choice */}
          {checkpoint.kind === "multiple_choice" &&
          checkpoint.options &&
          checkpoint.options.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {checkpoint.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={submitting}
                    data-testid={`checkpoint-option-${idx}`}
                    onClick={() => {
                      setSelectedOption(idx);
                      onSubmitOption(idx);
                    }}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border-[1.5px] border-[#18181B] px-3 py-2.5 text-left text-xs font-medium transition-all hover:-translate-y-0.5 disabled:opacity-60 ${
                      isSelected && lastResult && !lastResult.passed
                        ? "bg-[#F09AA0]/45 shadow-[2px_2px_0px_#18181B]"
                        : "bg-[#FAF6EE] shadow-[2px_2px_0px_#18181B] hover:bg-[#F4D37B]/40"
                    }`}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#18181B] bg-[#FFFDF8] font-mono text-[10px] font-bold text-[#18181B]">
                      {OPTION_LETTERS[idx] ?? idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-[#18181B]">
                      <RichMathText text={opt} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Kind 3: Short Answer */}
          {checkpoint.kind === "short_answer" ? (
            <form
              onSubmit={handleShortSubmit}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                disabled={submitting}
                data-testid="checkpoint-short-input"
                placeholder="Type your 1-sentence answer here..."
                className="input-tactile flex-1 py-2 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={submitting || !answerText.trim()}
                data-testid="checkpoint-short-submit"
                className="btn-tactile shrink-0 rounded-lg bg-[#B8E0A8] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
              >
                {submitting ? (
                  <AlmyInlineLoader
                    sentence="3almny is reading your answer..."
                    size="xs"
                    showDots={false}
                  />
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Check Answer</span>
                  </>
                )}
              </button>
            </form>
          ) : null}

          {/* Neutral Feedback & Concrete Hint After Missed Attempt */}
          {showHint ? (
            <div
              data-testid="checkpoint-hint-box"
              className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-3"
            >
              {lastResult?.feedback ? (
                <p className="text-xs font-semibold text-[#18181B]">
                  {lastResult.feedback}
                </p>
              ) : null}
              <div className="mt-1 flex items-start gap-1.5 text-xs text-[#57534E]">
                <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E86F51]" />
                <div>
                  <span className="font-mono text-[10px] font-bold text-[#18181B] uppercase">
                    Hint:{" "}
                  </span>
                  <RichMathText text={activeHint} className="inline" />
                </div>
              </div>
            </div>
          ) : null}

          {errorMessage ? (
            <p className="rounded-lg border border-[#18181B] bg-[#F09AA0]/35 px-3 py-2 font-mono text-xs text-[#18181B]">
              {errorMessage}
            </p>
          ) : null}

          {/* 3-Attempt Safety Valve */}
          {canReveal ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B]/45 px-3 py-2.5">
              <span className="font-mono text-[11px] font-medium text-[#18181B]">
                Want to see how this step clicks together and keep going?
              </span>
              <button
                type="button"
                disabled={submitting}
                data-testid="checkpoint-reveal-solution"
                onClick={onRevealSolution}
                className="btn-tactile rounded-lg bg-[#F4D37B] px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
              >
                Show Solution &amp; Continue
              </button>
            </div>
          ) : null}
        </div>
      )}
    </motion.section>
  );
}
