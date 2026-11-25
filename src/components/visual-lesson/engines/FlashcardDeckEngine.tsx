"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import { RichMathText } from "@/components/math/MathRenderer";
import type { VisualEngineProps } from "@/components/visual-lesson/engines/types";
import type { FlashcardRecallState } from "@/lib/visual-lesson/types";

export function FlashcardDeckEngine({
  module,
  flashcardStates = {},
  onFlashcardRate,
  onCompanionReact,
}: VisualEngineProps) {
  const shouldReduceMotion = useReducedMotion();
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewMissedOnly, setReviewMissedOnly] = useState(false);

  const allCards = module.flashcards;

  const missedCards = useMemo(
    () => allCards.filter((c) => flashcardStates[c.cardId] === "review_again"),
    [allCards, flashcardStates]
  );

  const visibleCards = useMemo(() => {
    if (reviewMissedOnly && missedCards.length > 0) {
      return missedCards;
    }
    return allCards;
  }, [allCards, missedCards, reviewMissedOnly]);

  // Reset state when switching flashcard modules
  useEffect(() => {
    setCurrentIdx(0);
    setIsFlipped(false);
    setReviewMissedOnly(false);
  }, [module.moduleId]);

  // Auto-disable missed-only filter when all missed cards get mastered
  useEffect(() => {
    if (reviewMissedOnly && missedCards.length === 0) {
      setReviewMissedOnly(false);
      setCurrentIdx(0);
    }
  }, [reviewMissedOnly, missedCards.length]);

  const safeIdx = Math.min(currentIdx, Math.max(0, visibleCards.length - 1));
  const activeCard = visibleCards[safeIdx] ?? null;

  const masteredCount = useMemo(
    () => allCards.filter((c) => flashcardStates[c.cardId] === "got_it").length,
    [allCards, flashcardStates]
  );
  const masteryPct =
    allCards.length > 0 ? Math.round((masteredCount / allCards.length) * 100) : 0;

  const goPrev = useCallback(() => {
    setIsFlipped(false);
    setCurrentIdx((prev) =>
      prev > 0 ? prev - 1 : Math.max(0, visibleCards.length - 1)
    );
  }, [visibleCards.length]);

  const goNext = useCallback(() => {
    setIsFlipped(false);
    setCurrentIdx((prev) =>
      prev < visibleCards.length - 1 ? prev + 1 : 0
    );
  }, [visibleCards.length]);

  // Space to flip, Left/Right to navigate cards (ignored inside form inputs)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev]);

  function handleRate(state: FlashcardRecallState) {
    if (!activeCard) return;
    onFlashcardRate?.(activeCard.cardId, state);

    const nextMastered =
      state === "got_it" && flashcardStates[activeCard.cardId] !== "got_it"
        ? masteredCount + 1
        : masteredCount;

    if (state === "got_it") {
      if (nextMastered >= allCards.length) {
        onCompanionReact?.(
          "cheering",
          "Every single card mastered! You locked this topic down."
        );
      } else {
        onCompanionReact?.("cheering", "Nice recall! Onto the next card.");
      }
    } else {
      onCompanionReact?.(
        "thinking",
        "Saved to your Review Again pile — seeing it twice makes it stick!"
      );
    }

    setIsFlipped(false);
    if (safeIdx < visibleCards.length - 1) {
      setCurrentIdx(safeIdx + 1);
    }
  }

  if (!activeCard) {
    return (
      <div className="panel-calm p-8 text-center">
        <p className="font-mono text-xs text-[#57534E]">
          No flashcards in this deck yet.
        </p>
      </div>
    );
  }

  const cardState = flashcardStates[activeCard.cardId];

  return (
    <div
      data-testid="engine-flashcard-deck"
      className="flex flex-col gap-4 rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE] p-4 sm:p-6"
    >
      {/* Top Mastery Progress Bar & Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[190px] flex-1">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold text-[#18181B]">
            <span>
              Mastery: {masteredCount} / {allCards.length} cards
            </span>
            <span>{masteryPct}%</span>
          </div>
          <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8]">
            <div
              className="h-full bg-[#B8E0A8] transition-all duration-300"
              style={{ width: `${masteryPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={missedCards.length === 0}
          onClick={() => {
            setReviewMissedOnly((prev) => !prev);
            setCurrentIdx(0);
            setIsFlipped(false);
          }}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-[1.5px] px-3 py-1.5 font-mono text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            reviewMissedOnly
              ? "border-[#18181B] bg-[#F09AA0] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
              : "border-[#18181B] bg-[#FFFDF8] text-[#18181B] hover:bg-[#F4D37B]/40"
          }`}
        >
          <Filter className="h-3.5 w-3.5" />
          <span>Review Missed ({missedCards.length})</span>
        </button>
      </div>

      {/* All-Mastered Celebration Banner */}
      {masteredCount === allCards.length && allCards.length > 0 ? (
        <div className="flex items-center gap-3 rounded-xl border-2 border-[#18181B] bg-[#B8E0A8] px-4 py-2.5 shadow-[3px_3px_0px_#18181B]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B]">
            <AlmyPixelSprite size={28} mood="cheering" />
          </div>
          <div className="text-xs font-bold text-[#18181B]">
            Deck mastered! You can flip any card again for a quick refresher.
          </div>
        </div>
      ) : null}

      {/* 3D Perspective Flip Card */}
      <div
        className="mx-auto w-full max-w-2xl"
        style={{ perspective: "1200px" }}
      >
        <motion.div
          role="button"
          tabIndex={0}
          data-testid="flashcard-flip-surface"
          aria-pressed={isFlipped}
          aria-label={
            isFlipped
              ? "Flashcard answer side. Click or press Space to flip to question."
              : "Flashcard question side. Click or press Space to reveal answer."
          }
          onClick={() => setIsFlipped((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              setIsFlipped((prev) => !prev);
            }
          }}
          animate={{ rotateY: shouldReduceMotion ? 0 : isFlipped ? 180 : 0 }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 260, damping: 24 }
          }
          style={{ transformStyle: "preserve-3d" }}
          className="relative min-h-[290px] w-full cursor-pointer select-none focus:outline-none"
        >
          {/* FRONT FACE (Warm Cream) */}
          <div
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              display:
                shouldReduceMotion && isFlipped ? "none" : "flex",
            }}
            className="absolute inset-0 flex flex-col justify-between rounded-2xl border-2 border-[#18181B] bg-[#FFFDF8] p-6 shadow-[4px_4px_0px_#18181B]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#E86F51] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FFFDF8]">
                  QUESTION {safeIdx + 1} / {visibleCards.length}
                </span>
                {cardState === "got_it" ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    <CheckCircle2 className="h-3 w-3" />
                    Got It
                  </span>
                ) : cardState === "review_again" ? (
                  <span className="rounded-full border border-[#18181B] bg-[#F09AA0] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    Review Again
                  </span>
                ) : null}
              </div>

              <span className="rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[11px] font-bold text-[#57534E]">
                Slide {activeCard.slideNumber}
              </span>
            </div>

            <div className="my-6 flex flex-1 items-center justify-center text-center">
              <div className="max-w-lg text-base font-semibold text-[#18181B] sm:text-lg [&_p]:text-base [&_p]:font-semibold sm:[&_p]:text-lg">
                <RichMathText text={activeCard.frontQuestion} />
              </div>
            </div>

            <div className="flex items-center justify-center gap-1.5 font-mono text-[11px] font-bold text-[#57534E]">
              <RotateCw className="h-3.5 w-3.5 text-[#E86F51]" />
              <span>Click card or press Space to flip</span>
            </div>
          </div>

          {/* BACK FACE (Butter Yellow Studio Note) */}
          <div
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: shouldReduceMotion ? "none" : "rotateY(180deg)",
              display:
                shouldReduceMotion && !isFlipped ? "none" : "flex",
            }}
            className="absolute inset-0 flex flex-col justify-between rounded-2xl border-2 border-[#18181B] bg-[#FDF3D1] p-6 shadow-[4px_4px_0px_#18181B]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                ANSWER
              </span>
              <span className="rounded-md border border-[#18181B]/30 bg-[#FFFDF8] px-2 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                Slide {activeCard.slideNumber}
              </span>
            </div>

            <div className="my-4 flex-1 overflow-y-auto">
              <div className="text-sm leading-relaxed text-[#18181B] sm:text-base [&_p]:text-sm sm:[&_p]:text-base">
                <RichMathText text={activeCard.backAnswer} />
              </div>

              {activeCard.examTip ? (
                <div className="mt-4 rounded-lg border-[1.5px] border-[#18181B] bg-[#DDD6FE] p-3">
                  <div className="flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
                    <Sparkles className="h-3 w-3" />
                    <span>Exam Tip</span>
                  </div>
                  <div className="mt-1">
                    <RichMathText text={activeCard.examTip} />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-center gap-1.5 font-mono text-[11px] font-bold text-[#57534E]">
              <RotateCw className="h-3.5 w-3.5 text-[#18181B]" />
              <span>Rate your recall below or press Space to flip back</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Bottom Recall Rating & Card Navigation */}
      <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={goPrev}
          className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-2 font-mono text-xs font-bold text-[#18181B]"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Prev</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="flashcard-review-again"
            onClick={() => handleRate("review_again")}
            className="btn-tactile rounded-lg bg-[#F09AA0] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            Review Again
          </button>
          <button
            type="button"
            data-testid="flashcard-got-it"
            onClick={() => handleRate("got_it")}
            className="btn-tactile rounded-lg bg-[#B8E0A8] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Got It</span>
          </button>
        </div>

        <button
          type="button"
          onClick={goNext}
          className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-2 font-mono text-xs font-bold text-[#18181B]"
        >
          <span>Next</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Card Dot Indicators */}
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {visibleCards.map((card, idx) => {
          const st = flashcardStates[card.cardId];
          const isCurrent = idx === safeIdx;
          return (
            <button
              key={card.cardId}
              type="button"
              onClick={() => {
                setCurrentIdx(idx);
                setIsFlipped(false);
              }}
              aria-label={`Jump to card ${idx + 1}`}
              className={`h-2.5 cursor-pointer rounded-full border border-[#18181B] transition-all ${
                isCurrent ? "w-7" : "w-2.5"
              } ${
                st === "got_it"
                  ? "bg-[#B8E0A8]"
                  : st === "review_again"
                    ? "bg-[#F09AA0]"
                    : isCurrent
                      ? "bg-[#E86F51]"
                      : "bg-[#FFFDF8]"
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
