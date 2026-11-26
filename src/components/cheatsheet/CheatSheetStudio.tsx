"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookMarked,
  Check,
  CheckCircle2,
  Columns2,
  Download,
  ListChecks,
  ListOrdered,
  RefreshCw,
  RotateCcw,
  Sigma,
  Sparkles,
} from "lucide-react";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import {
  AlmyInlineLoader,
  AlmyPixelDeskLoader,
} from "@/components/mascot/AlmyPixelLoader";
import { MathBlock, RichMathText } from "@/components/math/MathRenderer";
import {
  CHEAT_SHEET_CATEGORY_META,
  type CheatSheetCard,
  type CheatSheetCategory,
  type CheatSheetContent,
  type CheatSheetMeta,
} from "@/lib/cheatsheet/types";

export type CheatSheetPhase =
  | "idle"
  | "checking"
  | "not_generated"
  | "generating"
  | "ready"
  | "error";

export interface CheatSheetStudioProps {
  lectureId: string;
  lectureTitle: string;
  lectureReady: boolean;
  isPreparing: boolean;
  isDemoMode: boolean;
  phase: CheatSheetPhase;
  cheatSheet: CheatSheetContent | null;
  meta: CheatSheetMeta | null;
  error: string | null;
  regenerating: boolean;
  onRequestBuild: () => void;
  onRequestRebuild: () => void;
  onDownloadPdf: () => Promise<void>;
  onSwitchToSlides: () => void;
}

const CATEGORY_ORDER: readonly CheatSheetCategory[] = [
  "formula",
  "definition",
  "exam_trap",
  "steps",
  "comparison",
];

const CATEGORY_FILTER_LABELS: Record<CheatSheetCategory, string> = {
  formula: "Formulas",
  definition: "Definitions",
  exam_trap: "Exam Traps",
  steps: "Steps",
  comparison: "Comparisons",
};

const CATEGORY_PREVIEW_DESCRIPTIONS: Record<CheatSheetCategory, string> = {
  formula: "Key laws, equations, and what each variable means.",
  definition: "Crisp one-line definitions ready for short answers.",
  exam_trap: "Common sign errors, edge cases, and professor tricks.",
  steps: "Fast numbered recipes for solving problem-set questions.",
  comparison: "Side-by-side tables contrasting look-alike concepts.",
};

const GENERATING_MESSAGES = [
  "Sorting your lecture into color-coded study cards...",
  "Pulling out high-yield formulas and crisp definitions...",
  "Flagging common exam traps and side-by-side comparisons...",
  "Finishing your night-before rapid checklist...",
] as const;

function getCategoryIcon(category: CheatSheetCategory) {
  switch (category) {
    case "formula":
      return Sigma;
    case "definition":
      return BookMarked;
    case "exam_trap":
      return AlertTriangle;
    case "steps":
      return ListOrdered;
    case "comparison":
      return Columns2;
  }
}

function getChecklistStorageKey(lectureId: string): string {
  return `3almny_cheatsheet_checklist_v1_${lectureId}`;
}

function CheatSheetEditorialCard({ card }: { card: CheatSheetCard }) {
  const meta =
    CHEAT_SHEET_CATEGORY_META[card.category] ??
    CHEAT_SHEET_CATEGORY_META.definition;
  const Icon = getCategoryIcon(card.category);

  return (
    <article
      data-testid="cheatsheet-card"
      className="mb-4 break-inside-avoid overflow-hidden rounded-xl border-2 border-[#18181B] shadow-[3px_3px_0px_#18181B]"
      style={{ backgroundColor: meta.bgHex }}
    >
      {/* Top Category Accent Strip */}
      <div
        aria-hidden="true"
        className="h-1.5 w-full border-b border-[#18181B]"
        style={{ backgroundColor: meta.accentHex }}
      />

      <div className="space-y-3 p-4">
        {/* Badge Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide"
            style={{
              backgroundColor: meta.badgeBgHex,
              color: meta.badgeTextHex,
            }}
          >
            <Icon className="h-3 w-3" />
            {meta.shortLabel}
          </span>

          {card.slideRef ? (
            <span className="rounded-full border border-[#18181B]/35 bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
              {card.slideRef}
            </span>
          ) : null}
        </div>

        {/* Title */}
        <h3 className="font-display text-base font-bold leading-snug text-[#18181B]">
          <RichMathText text={card.title} />
        </h3>

        {/* Bullets */}
        {card.bullets.length > 0 ? (
          <ul className="space-y-1.5">
            {card.bullets.map((bullet, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs leading-relaxed text-[#18181B]"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-[2px] border border-[#18181B]"
                  style={{ backgroundColor: meta.badgeBgHex }}
                />
                <div className="min-w-0 flex-1">
                  <RichMathText text={bullet} />
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {/* Equations */}
        {card.equationsLatex.length > 0 ? (
          <div className="space-y-1.5">
            {card.equationsLatex.map((eq, idx) => (
              <MathBlock
                key={idx}
                latex={eq}
                className="border-[1.5px] border-[#18181B]/25 bg-[#FFFDF8]"
              />
            ))}
          </div>
        ) : null}

        {/* 3-Column Comparison Table */}
        {card.comparison && card.comparison.rows.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8]">
            <table className="w-full min-w-[280px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-[1.5px] border-[#18181B] bg-[#FAF6EE]">
                  <th className="px-2.5 py-2 font-mono text-[10px] font-bold uppercase tracking-wide text-[#57534E]">
                    Aspect
                  </th>
                  <th className="border-l border-[#E8E0D0] px-2.5 py-2 font-mono text-[10px] font-bold tracking-wide text-[#18181B]">
                    <RichMathText text={card.comparison.leftLabel} />
                  </th>
                  <th className="border-l border-[#E8E0D0] px-2.5 py-2 font-mono text-[10px] font-bold tracking-wide text-[#18181B]">
                    <RichMathText text={card.comparison.rightLabel} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {card.comparison.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-b border-[#E8E0D0] last:border-b-0 odd:bg-[#FFFDF8] even:bg-[#FAF6EE]/65"
                  >
                    <td className="px-2.5 py-2 font-mono text-[11px] font-bold text-[#18181B]">
                      <RichMathText text={row.aspect} />
                    </td>
                    <td className="border-l border-[#E8E0D0] px-2.5 py-2 text-[#18181B]">
                      <RichMathText text={row.left} />
                    </td>
                    <td className="border-l border-[#E8E0D0] px-2.5 py-2 text-[#18181B]">
                      <RichMathText text={row.right} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function CheatSheetStudio({
  lectureId,
  lectureTitle,
  lectureReady,
  isPreparing,
  isDemoMode,
  phase,
  cheatSheet,
  meta,
  error,
  regenerating,
  onRequestBuild,
  onRequestRebuild,
  onDownloadPdf,
  onSwitchToSlides,
}: CheatSheetStudioProps) {
  const [activeCategory, setActiveCategory] = useState<
    "all" | CheatSheetCategory
  >("all");
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [checkedIndices, setCheckedIndices] = useState<Record<number, boolean>>(
    {}
  );

  // Restore saved checklist progress per lecture
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(
        getChecklistStorageKey(lectureId)
      );
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object") {
          setCheckedIndices(parsed as Record<number, boolean>);
          return;
        }
      }
    } catch {
      // Ignore storage privacy restrictions
    }
    setCheckedIndices({});
  }, [lectureId]);

  const toggleChecklistItem = useCallback(
    (idx: number) => {
      setCheckedIndices((prev) => {
        const next = { ...prev, [idx]: !prev[idx] };
        try {
          window.localStorage.setItem(
            getChecklistStorageKey(lectureId),
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage restrictions
        }
        return next;
      });
    },
    [lectureId]
  );

  const resetChecklist = useCallback(() => {
    setCheckedIndices({});
    try {
      window.localStorage.removeItem(getChecklistStorageKey(lectureId));
    } catch {
      // Ignore storage restrictions
    }
  }, [lectureId]);

  const handleDownload = useCallback(async () => {
    if (downloadingPdf) return;
    setDownloadError(null);
    setDownloadingPdf(true);
    try {
      await onDownloadPdf();
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : "Could not download your Cheat Sheet PDF right now. Please try again."
      );
    } finally {
      setDownloadingPdf(false);
    }
  }, [downloadingPdf, onDownloadPdf]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CheatSheetCategory, number> = {
      formula: 0,
      definition: 0,
      exam_trap: 0,
      steps: 0,
      comparison: 0,
    };
    if (!cheatSheet) return counts;
    for (const card of cheatSheet.cards) {
      if (card.category in counts) {
        counts[card.category] += 1;
      }
    }
    return counts;
  }, [cheatSheet]);

  const visibleCards = useMemo(() => {
    if (!cheatSheet) return [];
    if (activeCategory === "all") return cheatSheet.cards;
    return cheatSheet.cards.filter((c) => c.category === activeCategory);
  }, [activeCategory, cheatSheet]);

  // 1. Preparing / Lecture not ready
  if (isPreparing || !lectureReady) {
    return (
      <section className="mt-5">
        <AlmyPixelDeskLoader
          title="Preparing your lecture slides first..."
          sentence="Once your slides finish preparing, 3almny can build your colorful 1–2 page cheat sheet!"
        />
      </section>
    );
  }

  // 2. Checking / Generating
  if (phase === "checking" || phase === "generating") {
    return (
      <section className="mt-5 space-y-4">
        <AlmyPixelDeskLoader
          title={
            phase === "checking"
              ? "Opening your Cheat Sheet desk..."
              : regenerating
                ? "Rebuilding your colorful cheat sheet..."
                : "3almny is distilling your 1–2 page colorful cheat sheet..."
          }
          messages={
            phase === "checking"
              ? ["Checking for your saved colorful cheat sheet..."]
              : GENERATING_MESSAGES
          }
        />
        {phase === "generating" ? (
          <div className="panel-calm flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="font-mono text-xs text-[#57534E]">
              Your cheat sheet will appear right on this screen first so you can
              study it interactively before downloading the PDF.
            </p>
            <button
              type="button"
              onClick={onSwitchToSlides}
              className="btn-tactile rounded-lg bg-[#FAF6EE] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              Read Slides Meanwhile
            </button>
          </div>
        ) : null}
      </section>
    );
  }

  // 3. Error
  if (phase === "error") {
    return (
      <section className="card-brutal mt-5 rounded-2xl p-6 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
          <AlmyPixelSprite size={40} mood="thinking" />
        </div>
        <h2 className="font-display text-lg font-bold text-[#18181B]">
          Cheat Sheet hit a quick snag
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-[#57534E]">
          {error ??
            "3almny couldn't build this cheat sheet right now. Let's try again!"}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onSwitchToSlides}
            className="btn-tactile rounded-lg bg-[#FAF6EE] px-4 py-2 font-mono text-xs font-bold text-[#18181B]"
          >
            Back to Slides
          </button>
          <button
            type="button"
            onClick={onRequestBuild}
            className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
          >
            Try Again
          </button>
        </div>
      </section>
    );
  }

  // 4. Not Generated Hero (shows color-coded category preview swatches + tactile Build CTA)
  if (phase === "not_generated" || phase === "idle" || !cheatSheet) {
    return (
      <section className="card-brutal mt-5 overflow-hidden rounded-2xl bg-[#FFFDF8]">
        {/* Top Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#18181B] bg-[#FAF6EE] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B] shadow-[3px_3px_0px_#18181B]">
              <AlmyPixelSprite size={42} mood="cheering" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  1–2 PAGE COLORFUL CHEAT SHEET
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  Interactive Board + Print PDF
                </span>
              </div>
              <h2 className="font-display mt-1 text-lg font-bold text-[#18181B] sm:text-xl">
                Distill{" "}
                <span className="text-[#E86F51]">{lectureTitle}</span> into a
                color-coded study sheet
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

        {/* 5 Color-Coded Category Preview Swatches */}
        <div className="p-5 sm:p-6">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
            5 Color-Coded Study Card Categories
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {CATEGORY_ORDER.map((cat) => {
              const catMeta = CHEAT_SHEET_CATEGORY_META[cat];
              const Icon = getCategoryIcon(cat);
              return (
                <div
                  key={cat}
                  className="flex flex-col rounded-xl border-2 border-[#18181B] p-3.5 shadow-[2px_2px_0px_#18181B]"
                  style={{ backgroundColor: catMeta.bgHex }}
                >
                  <span
                    className="inline-flex w-fit items-center gap-1.5 rounded-md border-[1.5px] border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide"
                    style={{
                      backgroundColor: catMeta.badgeBgHex,
                      color: catMeta.badgeTextHex,
                    }}
                  >
                    <Icon className="h-3 w-3" />
                    {CATEGORY_FILTER_LABELS[cat]}
                  </span>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#18181B]">
                    {CATEGORY_PREVIEW_DESCRIPTIONS[cat]}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Build Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#18181B] bg-[#FAF6EE] px-5 py-4 sm:px-6">
          <p className="min-w-0 flex-1 font-mono text-[11px] text-[#57534E]">
            Appears live on your screen first with category filters and a
            night-before checklist — then export a crisp print-ready PDF in one
            click.
          </p>
          <button
            type="button"
            data-testid="cheatsheet-build-btn"
            onClick={onRequestBuild}
            className="btn-tactile rounded-xl bg-[#E86F51] px-5 py-2.5 font-mono text-xs font-bold text-[#FFFDF8] sm:text-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span>Build Colorful Cheat Sheet</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    );
  }

  // 5. Ready Editorial Board (Appears FIRST on website!)
  const checklist = cheatSheet.quickChecklist ?? [];
  const checkedCount = checklist.reduce(
    (sum, _, idx) => sum + (checkedIndices[idx] ? 1 : 0),
    0
  );
  const allChecked = checklist.length > 0 && checkedCount === checklist.length;
  const totalCards = cheatSheet.cards.length;

  return (
    <section data-testid="cheatsheet-board" className="mt-5 space-y-5">
      {/* Editorial Header + Action Bar */}
      <div className="card-brutal overflow-hidden rounded-2xl bg-[#FFFDF8]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#18181B] bg-[#FAF6EE] px-5 py-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                COLORFUL CHEAT SHEET
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                <CheckCircle2 className="h-3 w-3" />
                {meta?.cardCount ?? totalCards} Study Cards
              </span>
              {isDemoMode ? (
                <span className="rounded-full border border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  Demo Sheet
                </span>
              ) : null}
            </div>

            <h2 className="font-display mt-1.5 text-xl font-bold tracking-tight text-[#18181B] sm:text-2xl">
              {cheatSheet.title || lectureTitle}
            </h2>
            {cheatSheet.subtitle?.trim() ? (
              <p className="mt-1 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                {cheatSheet.subtitle}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="cheatsheet-download-pdf"
              disabled={downloadingPdf}
              onClick={() => void handleDownload()}
              className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 font-mono text-xs font-bold text-[#FFFDF8]"
            >
              {downloadingPdf ? (
                <AlmyInlineLoader
                  size="xs"
                  sentence="Preparing PDF..."
                  className="text-[#FFFDF8]"
                />
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Cheat Sheet PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onRequestRebuild}
              className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-2 font-mono text-xs font-bold text-[#18181B]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Rebuild</span>
            </button>
          </div>
        </div>

        {downloadError ? (
          <div className="flex items-center justify-between gap-2 border-b border-[#E8E0D0] bg-[#FDECE7] px-5 py-2 font-mono text-xs text-[#18181B]">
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

        {/* Interactive Category Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 bg-[#FFFDF8] px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            aria-pressed={activeCategory === "all"}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 font-mono text-xs font-bold transition-all ${
              activeCategory === "all"
                ? "border-[#18181B] bg-[#18181B] text-[#FAF6EE] shadow-[2px_2px_0px_#E86F51]"
                : "border-[#D8CFC0] bg-[#FAF6EE] text-[#18181B] hover:border-[#18181B]"
            }`}
          >
            <span>All</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                activeCategory === "all"
                  ? "bg-[#FAF6EE]/20 text-[#FAF6EE]"
                  : "bg-[#FFFDF8] text-[#57534E]"
              }`}
            >
              {totalCards}
            </span>
          </button>

          {CATEGORY_ORDER.map((cat) => {
            const catMeta = CHEAT_SHEET_CATEGORY_META[cat];
            const count = categoryCounts[cat];
            const isSelected = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                aria-pressed={isSelected}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 font-mono text-xs font-bold transition-all ${
                  isSelected
                    ? "border-[#18181B] shadow-[2px_2px_0px_#18181B]"
                    : "border-[#18181B]/30 hover:border-[#18181B]"
                } ${count === 0 && !isSelected ? "opacity-60" : ""}`}
                style={{
                  backgroundColor: isSelected
                    ? catMeta.badgeBgHex
                    : catMeta.bgHex,
                  color: isSelected ? catMeta.badgeTextHex : "#18181B",
                }}
              >
                <span>{CATEGORY_FILTER_LABELS[cat]}</span>
                <span
                  className="rounded-full border border-[#18181B]/25 px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: isSelected
                      ? "rgba(255,253,248,0.88)"
                      : "#FFFDF8",
                    color: "#18181B",
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Colorful 2-Column Editorial Masonry Sheet */}
      {visibleCards.length > 0 ? (
        <div className="columns-1 gap-4 lg:columns-2">
          {visibleCards.map((card) => (
            <CheatSheetEditorialCard key={card.id} card={card} />
          ))}
        </div>
      ) : (
        <div className="panel-calm p-6 text-center">
          <p className="font-mono text-xs font-bold text-[#18181B]">
            No cards in this category for this lecture.
          </p>
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className="btn-tactile mt-3 rounded-lg bg-[#F4D37B] px-3.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
          >
            Show All {totalCards} Cards
          </button>
        </div>
      )}

      {/* Interactive Night-Before Rapid Checklist */}
      {checklist.length > 0 ? (
        <div className="card-brutal overflow-hidden rounded-2xl bg-[#FFFDF8]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#18181B] bg-[#FAF6EE] px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#B8E0A8] shadow-[2px_2px_0px_#18181B]">
                <ListChecks className="h-4.5 w-4.5 text-[#18181B]" />
              </span>
              <div>
                <h3 className="font-display text-base font-bold text-[#18181B]">
                  Night-Before Rapid Checklist
                </h3>
                <p className="font-mono text-[11px] text-[#57534E]">
                  Tap each item once you can recall it without peeking!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {allChecked ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#18181B] bg-[#B8E0A8] px-3 py-1 font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]">
                  <AlmyPixelSprite size={18} mood="cheering" portraitOnly />
                  <span>Exam Ready!</span>
                </span>
              ) : (
                <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#F4D37B] px-3 py-1 font-mono text-xs font-bold text-[#18181B]">
                  {checkedCount}/{checklist.length} Checked
                </span>
              )}

              {checkedCount > 0 ? (
                <button
                  type="button"
                  onClick={resetChecklist}
                  className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
                  title="Reset checklist"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Mini progress bar */}
          <div className="h-2 w-full border-b border-[#E8E0D0] bg-[#FAF6EE]">
            <div
              className="h-full bg-[#B8E0A8] transition-all duration-300"
              style={{
                width: `${
                  checklist.length > 0
                    ? Math.round((checkedCount / checklist.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>

          <ul className="divide-y divide-[#E8E0D0] p-2 sm:p-3">
            {checklist.map((item, idx) => {
              const isChecked = Boolean(checkedIndices[idx]);
              return (
                <li key={idx}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    onClick={() => toggleChecklistItem(idx)}
                    className={`flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      isChecked
                        ? "bg-[#EDF7E8]/80"
                        : "hover:bg-[#FAF6EE]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 border-[#18181B] transition-colors ${
                        isChecked
                          ? "bg-[#B8E0A8] shadow-[1px_1px_0px_#18181B]"
                          : "bg-[#FFFDF8]"
                      }`}
                    >
                      {isChecked ? (
                        <Check className="h-3.5 w-3.5 stroke-[3] text-[#18181B]" />
                      ) : null}
                    </span>
                    <div
                      className={`min-w-0 flex-1 text-xs leading-relaxed transition-opacity sm:text-sm ${
                        isChecked
                          ? "line-through opacity-65"
                          : "text-[#18181B]"
                      }`}
                    >
                      <RichMathText text={item} />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
