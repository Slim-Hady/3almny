"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Info,
  Layers,
  Maximize2,
  RefreshCw,
  Sigma,
  Sparkles,
  Star,
  X,
  Zap,
} from "lucide-react";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import {
  AlmyInlineLoader,
  AlmyPixelDeskLoader,
  AlmySlideImage,
} from "@/components/mascot/AlmyPixelLoader";
import { MathBlock, RichMathText } from "@/components/math/MathRenderer";
import type { SlideDetail } from "@/lib/lectures/types";
import type {
  DetailedSummaryBundle,
  DetailedSummarySection,
  FastSummaryBundle,
  SummaryModeKey,
} from "@/lib/summary/types";

export type SummaryModePhase =
  | "idle"
  | "checking"
  | "ready"
  | "generating"
  | "error";

export interface SummaryStudioProps {
  lectureId: string;
  lectureTitle: string;
  slides: SlideDetail[];
  lectureReady: boolean;
  isPreparing: boolean;
  isDemoMode: boolean;
  detailedBundle: DetailedSummaryBundle | null;
  fastBundle: FastSummaryBundle | null;
  detailedPhase: SummaryModePhase;
  fastPhase: SummaryModePhase;
  detailedError: string | null;
  fastError: string | null;
  onGenerateMode: (mode: SummaryModeKey, forceRegenerate?: boolean) => void;
  onRequestRebuild: (mode: SummaryModeKey) => void;
  onDownloadPdf: (mode: SummaryModeKey) => Promise<void>;
  onSwitchToSlides: () => void;
}

const DETAILED_LOADING_MESSAGES = [
  "Reading every slide carefully so nothing important gets missed...",
  "Pairing the professor's slides with clear plain-English explanations...",
  "Breaking down diagrams, formulas, and exam tips...",
  "Polishing your Detailed Summary & print-ready layout...",
] as const;

const FAST_LOADING_MESSAGES = [
  "Scanning the whole deck for the biggest exam ideas...",
  "Distilling each topic into crisp 3-minute takeaways...",
  "Pulling out must-know formulas and exam signals...",
  "Finalizing your rapid pre-exam scan...",
] as const;

function formatSlideRange(slideNumbers: number[]): string {
  if (slideNumbers.length === 0) return "Lecture";
  const sorted = [...new Set(slideNumbers)].sort((a, b) => a - b);
  if (sorted.length === 1) return `Slide ${sorted[0]}`;
  const isContiguous = sorted[sorted.length - 1] - sorted[0] === sorted.length - 1;
  if (isContiguous) {
    return `Slides ${sorted[0]}–${sorted[sorted.length - 1]}`;
  }
  return `Slides ${sorted.join(", ")}`;
}

/**
 * High-clarity structured slide preview card used when a slide has no rendered
 * PNG image (such as Demo Mode or text-only decks) so slides always appear
 * crisp, spacious, and immediately readable.
 */
function StructuredSlidePreview({
  slide,
  slideNumber,
  large = false,
}: {
  slide: SlideDetail | undefined;
  slideNumber: number;
  large?: boolean;
}) {
  const rawLines = useMemo(() => {
    if (!slide?.rawText) return [];
    return slide.rawText
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
  }, [slide]);

  const headline = rawLines[0] ?? `Lecture Slide ${slideNumber}`;
  const bodyLines = rawLines.slice(1, large ? 16 : 8);

  return (
    <div
      className={`flex w-full flex-col overflow-hidden rounded-lg border-2 border-[#18181B] bg-[#FAF6EE] text-left shadow-[2px_2px_0px_#18181B] ${
        large ? "min-h-[340px]" : "min-h-[240px]"
      }`}
    >
      {/* Chalkboard Slide Header */}
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#232326] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded-[4px] border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
            SLIDE {slideNumber}
          </span>
          <span className="truncate font-display text-xs font-bold text-[#FAF6EE] sm:text-sm">
            {headline.replace(/\*\*/g, "")}
          </span>
        </div>
        {slide?.slideCategory === "logistics" ? (
          <span className="shrink-0 rounded border border-[#57534E] bg-[#18181B] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#F4D37B]">
            INTRO
          </span>
        ) : null}
      </div>

      {/* Warm Paper Slide Body */}
      <div className={`flex-1 space-y-2.5 ${large ? "p-5" : "p-4"}`}>
        {bodyLines.length > 0 ? (
          <div className="space-y-1.5">
            {bodyLines.map((line, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 text-xs leading-relaxed text-[#18181B] sm:text-[13px]"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-[2px] bg-[#E86F51]"
                />
                <div className="min-w-0 flex-1">
                  <RichMathText text={line} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-[#57534E]">
            {slide?.diagramDescription
              ? slide.diagramDescription
              : "Visual lecture slide content."}
          </p>
        )}

        {slide && slide.equationsLatex.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            {slide.equationsLatex.slice(0, large ? 4 : 2).map((eq, idx) => (
              <MathBlock key={idx} latex={eq} className="bg-[#FFFDF8]" />
            ))}
          </div>
        ) : null}

        {slide?.diagramDescription ? (
          <div className="rounded-md border border-[#18181B]/20 bg-[#DDD6FE]/45 px-2.5 py-1.5 font-mono text-[11px] leading-snug text-[#18181B]">
            <span className="font-bold">Visual: </span>
            <RichMathText text={slide.diagramDescription} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DetailedSectionCard({
  section,
  index,
  slideMap,
  activeSlideNum,
  onSelectSlide,
  onOpenLightbox,
}: {
  section: DetailedSummarySection;
  index: number;
  slideMap: Map<number, SlideDetail>;
  activeSlideNum: number;
  onSelectSlide: (slideNum: number) => void;
  onOpenLightbox: (slideNum: number) => void;
}) {
  const uniqueSlides = useMemo(() => {
    const list =
      section.slideNumbers.length > 0
        ? [...new Set(section.slideNumbers)]
        : [section.primaryImageSlide];
    return list.sort((a, b) => a - b);
  }, [section.primaryImageSlide, section.slideNumbers]);

  const currentSlide = slideMap.get(activeSlideNum);
  const sectionNumberLabel = String(index + 1).padStart(2, "0");

  return (
    <article
      id={`summary-section-${index + 1}`}
      data-testid="summary-section-card"
      className="card-brutal overflow-hidden rounded-2xl bg-[#FFFDF8]"
    >
      {/* Card Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#FAF6EE] px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-[#18181B] bg-[#F4D37B] font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]">
            {sectionNumberLabel}
          </span>
          <h3 className="font-display min-w-0 text-base font-bold tracking-tight text-[#18181B] sm:text-lg">
            <RichMathText text={section.heading} />
          </h3>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
          <Layers className="h-3 w-3 text-[#E86F51]" />
          {formatSlideRange(uniqueSlides)}
        </span>
      </div>

      {/* Main 2-Column Body: Large Crisp Slide Visual (Left) + Detailed Breakdown (Right) */}
      <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-[minmax(360px,46%)_1fr]">
        {/* Left: Slide Visual Panel */}
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FAF6EE]">
                PROFESSOR&apos;S SLIDE {activeSlideNum}
              </span>
              {currentSlide?.hasEmbeddedVisual ? (
                <span className="rounded-md border border-[#18181B]/30 bg-[#DDD6FE] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  Visual
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onOpenLightbox(activeSlideNum)}
              className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
            >
              <Maximize2 className="h-3.5 w-3.5 text-[#E86F51]" />
              <span>Zoom Slide</span>
            </button>
          </div>

          <div
            role="button"
            tabIndex={0}
            aria-label={`Zoom Slide ${activeSlideNum}`}
            onClick={() => onOpenLightbox(activeSlideNum)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenLightbox(activeSlideNum);
              }
            }}
            className="group relative cursor-zoom-in rounded-xl transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E86F51]"
          >
            {currentSlide?.imageUrl ? (
              <div className="[&_img]:max-h-[420px]">
                <AlmySlideImage
                  src={currentSlide.imageUrl}
                  slideNumber={activeSlideNum}
                  loadingSentence={`Loading Slide ${activeSlideNum} in high clarity...`}
                />
              </div>
            ) : (
              <StructuredSlidePreview
                slide={currentSlide}
                slideNumber={activeSlideNum}
              />
            )}
          </div>

          {/* Multi-slide switcher pills when section spans >1 slide */}
          {uniqueSlides.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] p-2">
              <span className="mr-1 font-mono text-[10px] font-bold uppercase tracking-wide text-[#57534E]">
                Slides in section:
              </span>
              {uniqueSlides.map((num) => {
                const isSelected = num === activeSlideNum;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => onSelectSlide(num)}
                    aria-pressed={isSelected}
                    className={`cursor-pointer rounded-md border-[1.5px] px-2.5 py-1 font-mono text-[11px] font-bold transition-all ${
                      isSelected
                        ? "border-[#18181B] bg-[#F4D37B] text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                        : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                    }`}
                  >
                    Slide {num}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Right: Detailed Study Breakdown */}
        <div className="flex min-w-0 flex-col gap-4">
          {/* Plain-English Explanation */}
          <div className="space-y-1.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
              In Plain English
            </span>
            <div className="text-sm leading-relaxed text-[#18181B] [&_p]:text-[13.5px] [&_p]:leading-relaxed">
              <RichMathText text={section.simpleExplanation} />
            </div>
          </div>

          {/* Soft Lavender Diagram Walkthrough Callout */}
          {section.diagramWalkthrough?.trim() ? (
            <div className="rounded-xl border-2 border-[#18181B] bg-[#F3F0FF] p-3.5 shadow-[2px_2px_0px_#18181B]">
              <div className="mb-1.5 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-[#18181B]">
                  <Sparkles className="h-3 w-3" />
                  Diagram Walkthrough
                </span>
              </div>
              <RichMathText text={section.diagramWalkthrough} />
            </div>
          ) : null}

          {/* Structured Key Points */}
          {section.keyBullets.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-[#D8CFC0] bg-[#FAF6EE]/80 p-3.5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                Key Points to Remember
              </span>
              <ul className="space-y-2">
                {section.keyBullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-[#18181B]"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-[2px] border border-[#18181B] bg-[#E86F51]"
                    />
                    <div className="min-w-0 flex-1">
                      <RichMathText text={bullet} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Dedicated Equations Block */}
          {section.equationsLatex.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                <Sigma className="h-3.5 w-3.5 text-[#E86F51]" />
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                  Key Equations
                </span>
              </div>
              <div className="space-y-2">
                {section.equationsLatex.map((eq, idx) => (
                  <MathBlock
                    key={idx}
                    latex={eq}
                    className="border-[1.5px] border-[#18181B]/25 bg-[#FAF6EE]"
                  />
                ))}
              </div>
            </div>
          ) : null}

          {/* Butter Yellow Exam Tip Strip */}
          {section.examTip?.trim() ? (
            <div className="mt-auto rounded-xl border-2 border-[#18181B] bg-[#FEF6DF] px-3.5 py-3 shadow-[2px_2px_0px_#18181B]">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-[#18181B]">
                  <Star className="h-3 w-3 fill-[#18181B]" />
                  Exam Tip
                </span>
                <div className="min-w-0 flex-1">
                  <RichMathText text={section.examTip} />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function SummaryStudio({
  lectureTitle,
  slides,
  lectureReady,
  isPreparing,
  isDemoMode,
  detailedBundle,
  fastBundle,
  detailedPhase,
  fastPhase,
  detailedError,
  fastError,
  onGenerateMode,
  onRequestRebuild,
  onDownloadPdf,
  onSwitchToSlides,
}: SummaryStudioProps) {
  const [selectedChooserMode, setSelectedChooserMode] =
    useState<SummaryModeKey>("DETAILED");
  const [activeViewMode, setActiveViewMode] = useState<SummaryModeKey | null>(
    null
  );
  const [downloadingMode, setDownloadingMode] = useState<SummaryModeKey | null>(
    null
  );
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [pendingSwitchMode, setPendingSwitchMode] =
    useState<SummaryModeKey | null>(null);
  const [sectionSlideSelections, setSectionSlideSelections] = useState<
    Record<number, number>
  >({});
  const [lightboxSlideNumber, setLightboxSlideNumber] = useState<number | null>(
    null
  );

  const slideMap = useMemo(() => {
    const map = new Map<number, SlideDetail>();
    for (const s of slides) {
      map.set(s.slideNumber, s);
    }
    return map;
  }, [slides]);

  const sortedSlideNumbers = useMemo(
    () => slides.map((s) => s.slideNumber).sort((a, b) => a - b),
    [slides]
  );

  // Lightbox keyboard handling (Escape, Left, Right)
  useEffect(() => {
    if (lightboxSlideNumber === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLightboxSlideNumber(null);
        return;
      }
      if (sortedSlideNumbers.length <= 1) return;
      const idx = sortedSlideNumbers.indexOf(lightboxSlideNumber!);
      if (idx === -1) return;
      if (e.key === "ArrowLeft" && idx > 0) {
        e.preventDefault();
        setLightboxSlideNumber(sortedSlideNumbers[idx - 1]);
      } else if (
        e.key === "ArrowRight" &&
        idx < sortedSlideNumbers.length - 1
      ) {
        e.preventDefault();
        setLightboxSlideNumber(sortedSlideNumbers[idx + 1]);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxSlideNumber, sortedSlideNumbers]);

  const handleConfirmChooser = useCallback(() => {
    setDownloadError(null);
    setPendingSwitchMode(null);
    setActiveViewMode(selectedChooserMode);

    const hasBundle =
      selectedChooserMode === "DETAILED"
        ? Boolean(detailedBundle)
        : Boolean(fastBundle);
    const phase =
      selectedChooserMode === "DETAILED" ? detailedPhase : fastPhase;

    if (!hasBundle && phase !== "generating" && phase !== "checking") {
      onGenerateMode(selectedChooserMode, false);
    }
  }, [
    detailedBundle,
    detailedPhase,
    fastBundle,
    fastPhase,
    onGenerateMode,
    selectedChooserMode,
  ]);

  const handleModePillClick = useCallback(
    (targetMode: SummaryModeKey) => {
      if (targetMode === activeViewMode) {
        setPendingSwitchMode(null);
        return;
      }
      setDownloadError(null);
      const hasTarget =
        targetMode === "DETAILED" ? Boolean(detailedBundle) : Boolean(fastBundle);
      const targetPhase = targetMode === "DETAILED" ? detailedPhase : fastPhase;

      if (hasTarget || targetPhase === "generating" || targetPhase === "checking") {
        setPendingSwitchMode(null);
        setActiveViewMode(targetMode);
      } else {
        setPendingSwitchMode(targetMode);
      }
    },
    [activeViewMode, detailedBundle, detailedPhase, fastBundle, fastPhase]
  );

  const handleConfirmPendingSwitch = useCallback(() => {
    if (!pendingSwitchMode) return;
    const mode = pendingSwitchMode;
    setPendingSwitchMode(null);
    setActiveViewMode(mode);
    onGenerateMode(mode, false);
  }, [onGenerateMode, pendingSwitchMode]);

  const handleDownload = useCallback(
    async (mode: SummaryModeKey) => {
      if (downloadingMode) return;
      setDownloadError(null);
      setDownloadingMode(mode);
      try {
        await onDownloadPdf(mode);
      } catch (err) {
        setDownloadError(
          err instanceof Error
            ? err.message
            : "Could not download the PDF right now. Please try again."
        );
      } finally {
        setDownloadingMode(null);
      }
    },
    [downloadingMode, onDownloadPdf]
  );

  const scrollToSection = useCallback((sectionIndex: number) => {
    const el = document.getElementById(`summary-section-${sectionIndex}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  // 1. Preparing / Lecture not ready
  if (isPreparing || !lectureReady) {
    return (
      <section className="mt-5">
        <AlmyPixelDeskLoader
          title="Preparing your lecture slides first..."
          sentence="Once your slides finish preparing, 3almny can build your Detailed and Fast summaries!"
        />
      </section>
    );
  }

  // 2. Initial checking state before chooser can show Saved badges
  if (
    activeViewMode === null &&
    detailedPhase === "checking" &&
    fastPhase === "checking"
  ) {
    return (
      <section className="mt-5">
        <AlmyPixelDeskLoader
          title="Opening your Summary Studio..."
          sentence="Checking for your saved Detailed and Fast summaries..."
        />
      </section>
    );
  }

  // 3. Mode-First Chooser + Confirm
  if (activeViewMode === null) {
    const selectedIsSaved =
      selectedChooserMode === "DETAILED"
        ? Boolean(detailedBundle)
        : Boolean(fastBundle);
    const selectedLabel =
      selectedChooserMode === "DETAILED" ? "Detailed Summary" : "Fast Summary";

    return (
      <section
        data-testid="summary-mode-chooser"
        className="card-brutal mt-5 overflow-hidden rounded-2xl bg-[#FFFDF8]"
      >
        {/* Top Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#18181B] bg-[#FAF6EE] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B] shadow-[3px_3px_0px_#18181B]">
              <AlmyPixelSprite size={42} mood="studying" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  LECTURE SUMMARY · CHOOSE YOUR MODE
                </span>
                {isDemoMode ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    Demo Deck
                  </span>
                ) : null}
              </div>
              <h2 className="font-display mt-1 text-lg font-bold text-[#18181B] sm:text-xl">
                Pick how you want to summarize{" "}
                <span className="text-[#E86F51]">{lectureTitle}</span>
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToSlides}
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            Back to Slides
          </button>
        </div>

        {/* Two Rich Mode Cards */}
        <div className="grid gap-4 p-5 sm:p-6 md:grid-cols-2">
          {/* Card 1: Detailed Summary */}
          <button
            type="button"
            data-testid="summary-choose-DETAILED"
            aria-pressed={selectedChooserMode === "DETAILED"}
            onClick={() => setSelectedChooserMode("DETAILED")}
            className={`group relative flex cursor-pointer flex-col rounded-xl border-2 border-[#18181B] p-5 text-left transition-all ${
              selectedChooserMode === "DETAILED"
                ? "-translate-y-0.5 bg-[#FFFDF8] shadow-[5px_5px_0px_#18181B] ring-2 ring-[#E86F51] ring-offset-2 ring-offset-[#FFFDF8]"
                : "bg-[#FAF6EE]/85 shadow-[2px_2px_0px_#18181B] hover:-translate-y-0.5 hover:bg-[#FFFDF8] hover:shadow-[4px_4px_0px_#18181B]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#F4D37B] shadow-[2px_2px_0px_#18181B]">
                <BookOpen className="h-5 w-5 text-[#18181B]" />
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {detailedBundle ? (
                  <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    <CheckCircle2 className="h-3 w-3" />
                    Saved
                  </span>
                ) : null}
                {selectedChooserMode === "DETAILED" ? (
                  <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FAF6EE]">
                    <Check className="h-3 w-3 text-[#B8E0A8]" />
                    SELECTED
                  </span>
                ) : (
                  <span className="rounded-full border border-[#D8CFC0] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                    DEEP STUDY
                  </span>
                )}
              </div>
            </div>

            <h3 className="font-display mt-3.5 text-lg font-bold text-[#18181B]">
              Detailed Summary
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
              Deep slide-by-slide plain-English breakdown with your professor&apos;s{" "}
              <strong className="text-[#18181B]">
                real lecture slides shown large &amp; clear
              </strong>{" "}
              right beside each section, plus diagram walkthroughs, formulas, and exam tips.
            </p>

            <ul className="mt-4 space-y-1.5 border-t border-[#E8E0D0] pt-3">
              {[
                "Real professor slides displayed big & zoomable beside notes",
                "Step-by-step diagram walkthroughs & formatted equations",
                "Exam tips + print-ready Detailed PDF download",
              ].map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2 font-mono text-[11px] font-medium text-[#18181B]"
                >
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-[2px] border border-[#18181B] bg-[#F4D37B]" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </button>

          {/* Card 2: Fast Summary */}
          <button
            type="button"
            data-testid="summary-choose-FAST"
            aria-pressed={selectedChooserMode === "FAST"}
            onClick={() => setSelectedChooserMode("FAST")}
            className={`group relative flex cursor-pointer flex-col rounded-xl border-2 border-[#18181B] p-5 text-left transition-all ${
              selectedChooserMode === "FAST"
                ? "-translate-y-0.5 bg-[#FFFDF8] shadow-[5px_5px_0px_#18181B] ring-2 ring-[#E86F51] ring-offset-2 ring-offset-[#FFFDF8]"
                : "bg-[#FAF6EE]/85 shadow-[2px_2px_0px_#18181B] hover:-translate-y-0.5 hover:bg-[#FFFDF8] hover:shadow-[4px_4px_0px_#18181B]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#B8E0A8] shadow-[2px_2px_0px_#18181B]">
                <Zap className="h-5 w-5 text-[#18181B]" />
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {fastBundle ? (
                  <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    <CheckCircle2 className="h-3 w-3" />
                    Saved
                  </span>
                ) : null}
                {selectedChooserMode === "FAST" ? (
                  <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FAF6EE]">
                    <Check className="h-3 w-3 text-[#B8E0A8]" />
                    SELECTED
                  </span>
                ) : (
                  <span className="rounded-full border border-[#D8CFC0] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                    3-MIN SCAN
                  </span>
                )}
              </div>
            </div>

            <h3 className="font-display mt-3.5 text-lg font-bold text-[#18181B]">
              Fast Summary
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
              3-minute pre-exam rapid scan with numbered topics, ultra-short
              takeaways, slide ranges, key equations, and high-yield exam signals.
            </p>

            <ul className="mt-4 space-y-1.5 border-t border-[#E8E0D0] pt-3">
              {[
                "Compact 2-column scannable topic grid",
                "Slide ranges + crisp must-know equations",
                "Instant exam signals + Fast PDF download",
              ].map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2 font-mono text-[11px] font-medium text-[#18181B]"
                >
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-[2px] border border-[#18181B] bg-[#B8E0A8]" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </button>
        </div>

        {/* Confirm Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#18181B] bg-[#FAF6EE] px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xs font-bold text-[#18181B]">
              Selected:{" "}
              <span
                className="rounded px-1.5 py-0.5"
                style={{
                  backgroundColor:
                    selectedChooserMode === "DETAILED" ? "#F4D37B" : "#B8E0A8",
                }}
              >
                {selectedLabel}
              </span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[#57534E]">
              {selectedIsSaved
                ? "Already saved for this lecture — opens instantly, and you can switch modes anytime."
                : "Builds once and saves permanently so future opens and PDF downloads are instant."}
            </p>
          </div>

          <button
            type="button"
            data-testid="summary-confirm-mode"
            onClick={handleConfirmChooser}
            className="btn-tactile rounded-xl bg-[#E86F51] px-5 py-2.5 font-mono text-xs font-bold text-[#FFFDF8] sm:text-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {selectedIsSaved
                ? `Open ${selectedLabel}`
                : `Confirm & Build ${selectedLabel}`}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  // 4. Active View Mode (DETAILED or FAST)
  const activePhase =
    activeViewMode === "DETAILED" ? detailedPhase : fastPhase;
  const activeError =
    activeViewMode === "DETAILED" ? detailedError : fastError;
  const activeBundle =
    activeViewMode === "DETAILED" ? detailedBundle : fastBundle;

  // Loading / Generating state for active mode
  if (activePhase === "generating" || activePhase === "checking") {
    return (
      <section className="mt-5 space-y-4">
        <AlmyPixelDeskLoader
          title={
            activePhase === "checking"
              ? `Opening your ${activeViewMode === "DETAILED" ? "Detailed" : "Fast"} Summary...`
              : `Building your ${activeViewMode === "DETAILED" ? "Detailed Summary" : "Fast Summary"}...`
          }
          messages={
            activeViewMode === "DETAILED"
              ? DETAILED_LOADING_MESSAGES
              : FAST_LOADING_MESSAGES
          }
        />
        <div className="panel-calm flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <p className="font-mono text-xs text-[#57534E]">
            3almny is crafting your notes and saving them permanently — you can
            browse Slides while waiting.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveViewMode(null)}
              className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              Change Mode
            </button>
            <button
              type="button"
              onClick={onSwitchToSlides}
              className="btn-tactile rounded-lg bg-[#FAF6EE] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              Read Slides Meanwhile
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Error state when no bundle exists
  if (activePhase === "error" && !activeBundle) {
    return (
      <section className="card-brutal mt-5 rounded-2xl p-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
          <AlmyPixelSprite size={40} mood="thinking" />
        </div>
        <h2 className="font-display text-lg font-bold text-[#18181B]">
          Summary hit a quick snag
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#57534E]">
          {activeError ??
            "3almny couldn't finish building this summary right now. Let's try again!"}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveViewMode(null)}
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            Change Mode
          </button>
          <button
            type="button"
            onClick={() => onGenerateMode(activeViewMode, false)}
            className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
          >
            Try Again
          </button>
        </div>
      </section>
    );
  }

  // Fallback if idle and bundle somehow null
  if (!activeBundle) {
    return (
      <section className="card-brutal mt-5 rounded-2xl p-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
          <AlmyPixelSprite size={40} mood="studying" />
        </div>
        <h2 className="font-display text-lg font-bold text-[#18181B]">
          Ready to build your{" "}
          {activeViewMode === "DETAILED" ? "Detailed Summary" : "Fast Summary"}
        </h2>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveViewMode(null)}
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            Change Mode
          </button>
          <button
            type="button"
            onClick={() => onGenerateMode(activeViewMode, false)}
            className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
          >
            Build Now
          </button>
        </div>
      </section>
    );
  }

  // Lightbox slide info
  const lightboxSlide =
    lightboxSlideNumber !== null ? slideMap.get(lightboxSlideNumber) : undefined;
  const lightboxIdx =
    lightboxSlideNumber !== null
      ? sortedSlideNumbers.indexOf(lightboxSlideNumber)
      : -1;

  // Shared Top Bar for Detailed & Fast Views
  const topToolbar = (
    <div className="card-brutal overflow-hidden rounded-2xl bg-[#FFFDF8]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#18181B] bg-[#FAF6EE] px-4 py-3.5 sm:px-5">
        {/* Left: Mode Toggle Pills + Read Time */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border-2 border-[#18181B] bg-[#FFFDF8] p-0.5 shadow-[2px_2px_0px_#18181B]">
            <button
              type="button"
              onClick={() => handleModePillClick("DETAILED")}
              aria-pressed={activeViewMode === "DETAILED"}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                activeViewMode === "DETAILED"
                  ? "bg-[#F4D37B] text-[#18181B]"
                  : "text-[#57534E] hover:text-[#18181B]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Detailed</span>
              {detailedBundle ? (
                <span
                  aria-label="Saved"
                  className="h-2 w-2 rounded-full border border-[#18181B] bg-[#B8E0A8]"
                />
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => handleModePillClick("FAST")}
              aria-pressed={activeViewMode === "FAST"}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                activeViewMode === "FAST"
                  ? "bg-[#B8E0A8] text-[#18181B]"
                  : "text-[#57534E] hover:text-[#18181B]"
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Fast</span>
              {fastBundle ? (
                <span
                  aria-label="Saved"
                  className="h-2 w-2 rounded-full border border-[#18181B] bg-[#B8E0A8]"
                />
              ) : null}
            </button>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B]/30 bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]">
            {activeViewMode === "DETAILED"
              ? `~${detailedBundle?.summary.estimatedReadMinutes ?? 8} min deep read`
              : `~${fastBundle?.summary.estimatedReadMinutes ?? 3} min exam scan`}
          </span>

          <button
            type="button"
            onClick={() => {
              setSelectedChooserMode(activeViewMode);
              setActiveViewMode(null);
            }}
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
          >
            Change Mode
          </button>
        </div>

        {/* Right: Download PDF + Rebuild */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="summary-download-pdf"
            disabled={downloadingMode !== null}
            onClick={() => void handleDownload(activeViewMode)}
            className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
          >
            {downloadingMode === activeViewMode ? (
              <AlmyInlineLoader
                size="xs"
                sentence="Preparing PDF..."
                className="text-[#FFFDF8]"
              />
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>
                  {activeViewMode === "DETAILED"
                    ? "Download Detailed PDF"
                    : "Download Fast PDF"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onRequestRebuild(activeViewMode)}
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-2 font-mono text-xs font-bold text-[#18181B]"
            title="Rebuild this summary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Rebuild</span>
          </button>
        </div>
      </div>

      {/* Inline confirm banner when switching to an unbuilt mode */}
      {pendingSwitchMode ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E0D0] bg-[#FEF6DF] px-4 py-2.5 sm:px-5">
          <p className="font-mono text-xs font-medium text-[#18181B]">
            Your{" "}
            <strong>
              {pendingSwitchMode === "DETAILED"
                ? "Detailed Summary"
                : "Fast Summary"}
            </strong>{" "}
            hasn&apos;t been built yet. Build and save it now?
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingSwitchMode(null)}
              className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
            >
              Not now
            </button>
            <button
              type="button"
              onClick={handleConfirmPendingSwitch}
              className="btn-tactile rounded-md bg-[#E86F51] px-3 py-1 font-mono text-[11px] font-bold text-[#FFFDF8]"
            >
              Build{" "}
              {pendingSwitchMode === "DETAILED" ? "Detailed" : "Fast"} Summary
            </button>
          </div>
        </div>
      ) : null}

      {/* Inline error notice for PDF download */}
      {downloadError ? (
        <div className="flex items-center justify-between gap-2 border-b border-[#E8E0D0] bg-[#FDECE7] px-4 py-2 font-mono text-xs text-[#18181B]">
          <span>{downloadError}</span>
          <button
            type="button"
            onClick={() => setDownloadError(null)}
            className="font-bold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Detailed Mode Horizontal Table-of-Contents Jump Strip */}
      {activeViewMode === "DETAILED" &&
      detailedBundle &&
      detailedBundle.summary.sections.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto bg-[#FFFDF8] px-4 py-2.5 sm:px-5">
          <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
            Jump to:
          </span>
          {detailedBundle.summary.sections.map((sec, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToSection(idx + 1)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#18181B]/35 bg-[#FAF6EE] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#18181B] transition-colors hover:border-[#18181B] hover:bg-[#F4D37B]"
            >
              <span className="font-bold text-[#E86F51]">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span className="max-w-[170px] truncate">{sec.heading}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="mt-5 space-y-5">
      {topToolbar}

      {/* DETAILED SUMMARY VIEW */}
      {activeViewMode === "DETAILED" && detailedBundle ? (
        <section
          data-testid="summary-detailed-view"
          className="space-y-5"
        >
          {/* Overview + Compact Logistics Banner */}
          <div className="panel-calm space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E86F51]">
                  Detailed Study Guide
                </span>
                <h2 className="font-display mt-0.5 text-xl font-bold tracking-tight text-[#18181B] sm:text-2xl">
                  {detailedBundle.summary.title || lectureTitle}
                </h2>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                <FileText className="h-3 w-3" />
                {detailedBundle.summary.sections.length} Sections
              </span>
            </div>

            {detailedBundle.summary.overview?.trim() ? (
              <div className="text-sm leading-relaxed text-[#18181B] [&_p]:text-[13.5px]">
                <RichMathText text={detailedBundle.summary.overview} />
              </div>
            ) : null}

            {detailedBundle.summary.logisticsNote?.trim() ? (
              <div className="flex items-start gap-2 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-3 py-2 text-xs text-[#57534E]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#18181B]" />
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wide text-[#18181B]">
                    Logistics Note:{" "}
                  </span>
                  <span>{detailedBundle.summary.logisticsNote}</span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Section Cards */}
          <div className="space-y-5">
            {detailedBundle.summary.sections.map((section, idx) => {
              const defaultSlide =
                section.primaryImageSlide || section.slideNumbers[0] || 1;
              const activeSlideNum =
                sectionSlideSelections[idx] ?? defaultSlide;

              return (
                <DetailedSectionCard
                  key={`${idx}-${section.heading}`}
                  section={section}
                  index={idx}
                  slideMap={slideMap}
                  activeSlideNum={activeSlideNum}
                  onSelectSlide={(num) =>
                    setSectionSlideSelections((prev) => ({
                      ...prev,
                      [idx]: num,
                    }))
                  }
                  onOpenLightbox={(num) => setLightboxSlideNumber(num)}
                />
              );
            })}
          </div>
        </section>
      ) : null}

      {/* FAST SUMMARY VIEW */}
      {activeViewMode === "FAST" && fastBundle ? (
        <section data-testid="summary-fast-view" className="space-y-4">
          <div className="panel-calm space-y-2.5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#18181B]">
                  Rapid Pre-Exam Scan
                </span>
                <h2 className="font-display mt-0.5 text-xl font-bold tracking-tight text-[#18181B] sm:text-2xl">
                  {fastBundle.summary.title || lectureTitle}
                </h2>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                <Zap className="h-3 w-3" />
                {fastBundle.summary.topics.length} Key Topics
              </span>
            </div>

            {fastBundle.summary.logisticsNote?.trim() ? (
              <div className="flex items-start gap-2 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-3 py-2 text-xs text-[#57534E]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#18181B]" />
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wide text-[#18181B]">
                    Logistics Note:{" "}
                  </span>
                  <span>{fastBundle.summary.logisticsNote}</span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {fastBundle.summary.topics.map((topic, idx) => (
              <article
                key={`${topic.topicNumber}-${idx}`}
                className="flex flex-col rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] p-4 shadow-[3px_3px_0px_#18181B]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-[#18181B] bg-[#B8E0A8] font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]">
                      {String(topic.topicNumber || idx + 1).padStart(2, "0")}
                    </span>
                    <h3 className="font-display min-w-0 text-base font-bold leading-snug text-[#18181B]">
                      <RichMathText text={topic.headline} />
                    </h3>
                  </div>
                  {topic.slideRange ? (
                    <span className="shrink-0 rounded-full border border-[#18181B]/35 bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                      {topic.slideRange}
                    </span>
                  ) : null}
                </div>

                {topic.takeaways.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {topic.takeaways.map((item, tIdx) => (
                      <li
                        key={tIdx}
                        className="flex items-start gap-2 text-xs leading-relaxed text-[#18181B]"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E86F51]"
                        />
                        <div className="min-w-0 flex-1">
                          <RichMathText text={item} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {topic.equationsLatex.length > 0 ? (
                  <div className="mt-3 space-y-1.5">
                    {topic.equationsLatex.map((eq, eqIdx) => (
                      <MathBlock
                        key={eqIdx}
                        latex={eq}
                        className="bg-[#FAF6EE]"
                      />
                    ))}
                  </div>
                ) : null}

                {topic.examSignal?.trim() ? (
                  <div className="mt-3 pt-2">
                    <span className="inline-flex items-start gap-1.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FDECE7] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]">
                      <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[#E86F51]" />
                      <span className="min-w-0">
                        Exam Signal: <RichMathText text={topic.examSignal} />
                      </span>
                    </span>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* HIGH-RES SLIDE LIGHTBOX MODAL */}
      {lightboxSlideNumber !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Slide ${lightboxSlideNumber} zoom preview`}
          data-testid="summary-slide-lightbox"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxSlideNumber(null);
          }}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#18181B]/75 p-3 backdrop-blur-xs sm:p-6"
        >
          <div className="card-brutal flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[#FFFDF8]">
            {/* Lightbox Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#FAF6EE] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-xs font-bold text-[#18181B]">
                  Slide {lightboxSlideNumber}
                  {sortedSlideNumbers.length > 0
                    ? ` of ${sortedSlideNumbers.length}`
                    : ""}
                </span>
                <span className="hidden font-mono text-xs text-[#57534E] sm:inline">
                  Use arrow keys to flip slides · Esc to close
                </span>
              </div>

              <div className="flex items-center gap-2">
                {sortedSlideNumbers.length > 1 ? (
                  <>
                    <button
                      type="button"
                      disabled={lightboxIdx <= 0}
                      onClick={() => {
                        if (lightboxIdx > 0) {
                          setLightboxSlideNumber(
                            sortedSlideNumbers[lightboxIdx - 1]
                          );
                        }
                      }}
                      className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1 font-mono text-xs font-bold text-[#18181B]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span className="hidden sm:inline">Prev</span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        lightboxIdx === -1 ||
                        lightboxIdx >= sortedSlideNumbers.length - 1
                      }
                      onClick={() => {
                        if (
                          lightboxIdx !== -1 &&
                          lightboxIdx < sortedSlideNumbers.length - 1
                        ) {
                          setLightboxSlideNumber(
                            sortedSlideNumbers[lightboxIdx + 1]
                          );
                        }
                      }}
                      className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1 font-mono text-xs font-bold text-[#18181B]"
                    >
                      <span className="hidden sm:inline">Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                ) : null}

                <button
                  type="button"
                  onClick={() => setLightboxSlideNumber(null)}
                  aria-label="Close slide zoom"
                  className="btn-tactile rounded-md bg-[#E86F51] px-2.5 py-1 font-mono text-xs font-bold text-[#FFFDF8]"
                >
                  <X className="h-4 w-4" />
                  <span>Close</span>
                </button>
              </div>
            </div>

            {/* Lightbox Slide Content */}
            <div className="flex-1 overflow-y-auto bg-[#FAF6EE] p-4 sm:p-6">
              {lightboxSlide?.imageUrl ? (
                <div className="flex items-center justify-center">
                  <img
                    src={lightboxSlide.imageUrl}
                    alt={`Slide ${lightboxSlideNumber} full size`}
                    className="max-h-[74vh] w-auto max-w-full rounded-lg border-2 border-[#18181B] bg-white object-contain shadow-[4px_4px_0px_#18181B]"
                  />
                </div>
              ) : (
                <div className="mx-auto max-w-3xl">
                  <StructuredSlidePreview
                    slide={lightboxSlide}
                    slideNumber={lightboxSlideNumber}
                    large
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
