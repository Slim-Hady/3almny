"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Code2,
  Eye,
  Lightbulb,
  Sparkles,
  X,
} from "lucide-react";
import { AlmySlideImage } from "@/components/mascot/AlmyPixelLoader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import { RichMathText } from "@/components/math/MathRenderer";
import type { SlideDetail } from "@/lib/lectures/types";
import type {
  StepCalloutType,
  VisualModule,
  VisualStep,
  VisualStepBadge,
} from "@/lib/visual-lesson/types";

const BADGE_COLORS: Record<VisualStepBadge, string> = {
  PROBLEM: "bg-[#F09AA0] text-[#18181B]",
  READ: "bg-[#E86F51] text-[#FFFDF8]",
  STEP: "bg-[#F4D37B] text-[#18181B]",
  "KEY IDEA": "bg-[#DDD6FE] text-[#18181B]",
  COST: "bg-[#E86F51] text-[#FFFDF8]",
  COMPARE: "bg-[#E09A52] text-[#18181B]",
  FORMULA: "bg-[#B8E0A8] text-[#18181B]",
};

const CALLOUT_STYLES: Record<
  StepCalloutType,
  { bg: string; label: string; icon: "idea" | "warn" | "tip" }
> = {
  "KEY IDEA": { bg: "bg-[#DDD6FE]/65", label: "KEY IDEA", icon: "idea" },
  COST: { bg: "bg-[#FAD2C6]/75", label: "COST / TRADE-OFF", icon: "warn" },
  TIP: { bg: "bg-[#F4D37B]/55", label: "STUDY TIP", icon: "tip" },
  TRAP: { bg: "bg-[#F09AA0]/60", label: "EXAM TRAP", icon: "warn" },
};

interface StepDetailPanelProps {
  module: VisualModule;
  step: VisualStep | null;
  stepIndex: number;
  totalSteps: number;
  slidesByNumber: Map<number, SlideDetail>;
  isDemoMode?: boolean;
}

export function StepDetailPanel({
  module,
  step,
  stepIndex,
  totalSteps,
  slidesByNumber,
  isDemoMode = false,
}: StepDetailPanelProps) {
  const [peekSlideNumber, setPeekSlideNumber] = useState<number | null>(null);

  const relevantSlideNumbers = Array.from(
    new Set([
      ...(step?.checkpoint?.slideNumber ? [step.checkpoint.slideNumber] : []),
      ...module.slideNumbers,
    ])
  )
    .filter((n) => n > 0)
    .slice(0, 4);

  const peekSlide =
    peekSlideNumber !== null ? slidesByNumber.get(peekSlideNumber) ?? null : null;

  // Flashcard module side notes panel
  if (module.visualType === "flashcard_deck" || !step) {
    return (
      <aside className="panel-calm flex flex-col justify-between p-4 sm:p-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
              ACTIVE RECALL
            </span>
            <span className="font-mono text-[11px] font-bold text-[#57534E]">
              {module.flashcards.length} cards
            </span>
          </div>

          <h3 className="font-display mt-3 text-lg font-bold tracking-tight text-[#18181B]">
            {module.title}
          </h3>
          <div className="mt-2 text-sm leading-relaxed text-[#57534E]">
            <RichMathText text={module.summary} />
          </div>

          <div className="mt-4 rounded-xl border-[1.5px] border-[#18181B] bg-[#DDD6FE]/50 p-3.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
              <Lightbulb className="h-3.5 w-3.5 text-[#E86F51]" />
              <span>How to Ace This Deck</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[#18181B]">
              <li>• Try answering out loud before flipping with Space.</li>
              <li>• Mark tricky cards as Review Again so you can filter them.</li>
              <li>• Aim for 100% Got It before moving to the next topic.</li>
            </ul>
          </div>
        </div>

        {relevantSlideNumbers.length > 0 ? (
          <div className="mt-5 border-t border-[#E8E0D0] pt-3">
            <div className="mb-2 font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
              Source Slides
            </div>
            <div className="flex flex-wrap gap-1.5">
              {relevantSlideNumbers.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPeekSlideNumber(num)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-transform hover:-translate-y-0.5"
                >
                  <Eye className="h-3 w-3 text-[#E86F51]" />
                  <span>View Slide {num}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {peekSlideNumber !== null ? (
          <SlidePeekModal
            slideNumber={peekSlideNumber}
            slide={peekSlide}
            isDemoMode={isDemoMode}
            onClose={() => setPeekSlideNumber(null)}
          />
        ) : null}
      </aside>
    );
  }

  const badgeClass = BADGE_COLORS[step.badge] ?? BADGE_COLORS.STEP;
  const calloutStyle = step.callout
    ? CALLOUT_STYLES[step.callout.type] ?? CALLOUT_STYLES["KEY IDEA"]
    : null;

  return (
    <aside
      data-testid="step-detail-panel"
      className="panel-calm flex flex-col justify-between p-4 sm:p-5"
    >
      <div>
        {/* Step Badge + Counter */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`rounded-md border-[1.5px] border-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase shadow-[2px_2px_0px_#18181B] ${badgeClass}`}
          >
            {step.badge}
          </span>
          <span className="font-mono text-[11px] font-bold text-[#57534E]">
            Step {stepIndex + 1} / {Math.max(1, totalSteps)}
          </span>
        </div>

        {/* Step Heading */}
        <h3 className="font-display mt-3 text-lg font-bold tracking-tight text-[#18181B] sm:text-xl">
          {step.heading}
        </h3>

        {/* Plain-English KaTeX-Enabled Private-TA Explanation */}
        <div className="mt-2.5 text-sm leading-relaxed text-[#18181B] [&_p]:text-[13.5px] [&_p]:leading-relaxed">
          <RichMathText text={step.explanation} />
        </div>

        {/* Real-World Picture / Analogy Card */}
        {step.realWorldAnalogy && step.realWorldAnalogy.trim().length > 0 ? (
          <div className="mt-3.5 rounded-xl border-[1.5px] border-[#18181B] bg-[#FCF4D6] p-3 shadow-[2px_2px_0px_#18181B]">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
              <Lightbulb className="h-3.5 w-3.5 text-[#E86F51]" />
              <span>Real-World Picture</span>
            </div>
            <div className="mt-1 text-xs leading-relaxed text-[#18181B]">
              <RichMathText text={step.realWorldAnalogy} />
            </div>
          </div>
        ) : null}

        {/* Synchronized Callout Box */}
        {step.callout && calloutStyle ? (
          <div
            className={`mt-4 rounded-xl border-[1.5px] border-[#18181B] p-3 shadow-[2px_2px_0px_#18181B] ${calloutStyle.bg}`}
          >
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
              {calloutStyle.icon === "warn" ? (
                <AlertTriangle className="h-3.5 w-3.5 text-[#18181B]" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-[#18181B]" />
              )}
              <span>{calloutStyle.label}</span>
            </div>
            <div className="mt-1">
              <RichMathText text={step.callout.text} />
            </div>
          </div>
        ) : null}

        {/* Dark Chalkboard Slate Synced Code / State Trace */}
        {step.codeLines.length > 0 ? (
          <div className="mt-4 overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#232326] shadow-[3px_3px_0px_#18181B]">
            <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#FAF6EE]/75 uppercase">
                <Code2 className="h-3 w-3 text-[#F4D37B]" />
                <span>Synced Trace</span>
              </span>
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#E86F51]" />
                <span className="h-2 w-2 rounded-full bg-[#F4D37B]" />
                <span className="h-2 w-2 rounded-full bg-[#B8E0A8]" />
              </div>
            </div>

            <div className="space-y-0.5 px-2 py-2.5 font-mono text-xs">
              {step.codeLines.map((line, idx) => {
                const isActive = step.activeCodeLine === idx;
                return (
                  <div
                    key={idx}
                    data-testid={isActive ? "active-code-line" : undefined}
                    className={`flex items-start gap-2 rounded-md px-2 py-1 transition-colors ${
                      isActive
                        ? "border-l-[3px] border-[#E86F51] bg-[#F4D37B]/20 font-bold text-[#FAF6EE]"
                        : "border-l-[3px] border-transparent text-[#FAF6EE]/70"
                    }`}
                  >
                    <span className="w-4 shrink-0 text-right text-[10px] text-[#FAF6EE]/40">
                      {isActive ? "▸" : idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 break-words whitespace-pre-wrap">
                      {line}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Source Slide Peek Bar */}
      {relevantSlideNumbers.length > 0 ? (
        <div className="mt-5 border-t border-[#E8E0D0] pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
              <BookOpen className="h-3 w-3 text-[#E86F51]" />
              <span>Original Slide</span>
            </span>
            <span className="font-mono text-[10px] text-[#8C857B]">
              Verify against professor deck
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {relevantSlideNumbers.map((num) => (
              <button
                key={num}
                type="button"
                data-testid={`peek-slide-${num}`}
                onClick={() => setPeekSlideNumber(num)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-transform hover:-translate-y-0.5 hover:bg-[#F4D37B]/40"
              >
                <Eye className="h-3 w-3 text-[#E86F51]" />
                <span>View Slide {num}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Original Slide Preview Popover Modal */}
      {peekSlideNumber !== null ? (
        <SlidePeekModal
          slideNumber={peekSlideNumber}
          slide={peekSlide}
          isDemoMode={isDemoMode}
          onClose={() => setPeekSlideNumber(null)}
        />
      ) : null}
    </aside>
  );
}

function SlidePeekModal({
  slideNumber,
  slide,
  isDemoMode,
  onClose,
}: {
  slideNumber: number;
  slide: SlideDetail | null;
  isDemoMode: boolean;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Slide ${slideNumber} preview`}
      data-testid="slide-peek-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="card-brutal max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E8E0D0] pb-3">
          <div className="flex items-center gap-2">
            <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#18181B]">
              Slide {slideNumber}
            </span>
            <span className="font-mono text-xs text-[#57534E]">
              Original Lecture Reference
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close slide preview"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] hover:bg-[#F09AA0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          {slide?.imageUrl ? (
            <AlmySlideImage
              src={slide.imageUrl}
              slideNumber={slideNumber}
              loadingSentence={`Sketching Slide ${slideNumber}...`}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                <AlmyPixelSprite size={34} mood="studying" />
              </div>
              <p className="font-mono text-xs font-bold text-[#18181B]">
                {isDemoMode
                  ? `Demo Mode sample — Slide ${slideNumber} preview`
                  : `Slide ${slideNumber} image isn't available`}
              </p>
              <p className="max-w-md text-xs text-[#57534E]">
                {isDemoMode
                  ? "Upload your own lecture PDF to see your professor's actual slide pages right alongside every visual step."
                  : "You can still inspect the extracted study notes for this slide below."}
              </p>
            </div>
          )}

          {slide?.rawText ? (
            <div className="mt-4 rounded-xl border border-[#D8CFC0] bg-[#FAF6EE] p-3.5">
              <div className="mb-1.5 font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                Slide Notes
              </div>
              <RichMathText text={slide.rawText} />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
