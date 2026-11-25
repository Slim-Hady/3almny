"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import {
  fetchLectureDetail,
  LectureApiError,
  retryLectureProcessing,
} from "@/lib/lectures/client";
import type { LectureDetailResponse, SlideDetail } from "@/lib/lectures/types";
import { formatFileSize } from "@/lib/lectures/validation";

const STUDIO_TABS = [
  { id: "slides", label: "Extracted Slides", ready: true },
  { id: "visual", label: "1. Visual Lesson", ready: false },
  { id: "excalidraw", label: "2. Excalidraw Tutor", ready: false },
  { id: "summary", label: "3. Summary", ready: false },
  { id: "cheatsheet", label: "4. Cheat Sheet", ready: false },
  { id: "chat", label: "5. Slide Chatbot", ready: false },
] as const;

type SlideFilter = "all" | "study_content" | "logistics";

export default function LectureWorkspacePage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user, status } = useAuth();

  const lectureId = params?.id ?? "";
  const queueIds = useMemo(() => {
    const raw = searchParams.get("queue");
    if (!raw) return [];
    return raw
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
  }, [searchParams]);

  const [detail, setDetail] = useState<LectureDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [filter, setFilter] = useState<SlideFilter>("all");
  const [activeTab, setActiveTab] = useState<string>("slides");

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    } else if (status === "demo") {
      router.replace("/library");
    }
  }, [status, router]);

  const loadDetail = useCallback(
    async (silent = false) => {
      if (!lectureId) return;
      if (!silent) setLoading(true);
      try {
        const data = await fetchLectureDetail(lectureId);
        setDetail(data);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof LectureApiError
              ? err.message
              : "Could not load this lecture workspace."
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [lectureId]
  );

  useEffect(() => {
    if (status === "authenticated" && user && !user.isDemo) {
      void loadDetail(false);
    }
  }, [status, user, loadDetail]);

  const isExtracting =
    detail?.lecture.processingStatus === "extracting" ||
    detail?.lecture.processingStatus === "pending";

  useEffect(() => {
    if (!isExtracting) return;
    const timer = window.setInterval(() => {
      void loadDetail(true);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isExtracting, loadDetail]);

  async function handleRetry() {
    if (!lectureId) return;
    setRetrying(true);
    try {
      await retryLectureProcessing(lectureId);
      await loadDetail(true);
    } catch (err) {
      setError(
        err instanceof LectureApiError
          ? err.message
          : "Unable to retry slide extraction."
      );
    } finally {
      setRetrying(false);
    }
  }

  const filteredSlides = useMemo(() => {
    const slides = detail?.slides ?? [];
    if (filter === "all") return slides;
    return slides.filter((slide) => slide.slideCategory === filter);
  }, [detail, filter]);

  const nextQueueLectureId = queueIds[0];
  const remainingQueue = queueIds.slice(1);

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6">
        {/* Top Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B] transition-transform hover:-translate-y-0.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Library</span>
          </Link>

          {nextQueueLectureId ? (
            <Link
              href={`/lectures/${encodeURIComponent(nextQueueLectureId)}${
                remainingQueue.length > 0
                  ? `?queue=${encodeURIComponent(remainingQueue.join(","))}`
                  : ""
              }`}
              className="btn-tactile rounded-lg bg-[#DDD6FE] px-3.5 py-1.5 text-xs font-bold text-[#18181B]"
            >
              <span>
                Next Queued PDF ({queueIds.length} remaining)
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>

        {loading ? (
          <div className="panel-calm mt-6 p-8">
            <div className="flex items-center gap-3 font-mono text-sm text-[#57534E]">
              <Loader2 className="h-4 w-4 animate-spin text-[#E86F51]" />
              <span>Loading lecture workspace...</span>
            </div>
          </div>
        ) : error || !detail ? (
          <div className="panel-calm mt-6 p-8 text-center">
            <p className="text-sm font-semibold text-[#B91C1C]">
              {error ?? "Lecture not found."}
            </p>
            <Link
              href="/library"
              className="btn-tactile mt-4 inline-flex rounded-lg bg-[#F4D37B] px-4 py-2 text-xs font-bold text-[#18181B]"
            >
              Return to Library
            </Link>
          </div>
        ) : (
          <>
            {/* Lecture Header Card */}
            <section className="card-brutal mt-5 rounded-xl p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.lecture.processingStatus === "ready" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        <CheckCircle2 className="h-3 w-3" />
                        Ready
                      </span>
                    ) : isExtracting ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Extracting {detail.lecture.processedSlides}/
                        {detail.lecture.totalSlides || "?"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E86F51] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FFFDF8]">
                        <AlertCircle className="h-3 w-3" />
                        Failed
                      </span>
                    )}

                    <span className="rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[11px] text-[#57534E]">
                      {formatFileSize(detail.lecture.fileSizeBytes)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[11px] text-[#18181B]">
                      <Layers className="h-3 w-3 text-[#E86F51]" />
                      {detail.lecture.totalSlides} slides
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#B8E0A8]/45 px-2 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                      <Sparkles className="h-3 w-3" />
                      {detail.lecture.skippedLogisticsSlides} logistics skipped
                    </span>
                  </div>

                  <h1 className="font-display mt-3 text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl">
                    {detail.lecture.title}
                  </h1>
                  <p className="mt-1 flex items-center gap-1.5 font-mono text-xs text-[#57534E]">
                    <FileText className="h-3.5 w-3.5 text-[#E86F51]" />
                    <span>{detail.lecture.originalFileName}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {detail.pdfUrl ? (
                    <a
                      href={detail.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-tactile rounded-lg bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Original PDF</span>
                    </a>
                  ) : null}

                  {detail.lecture.processingStatus === "failed" ? (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => void handleRetry()}
                      className="btn-tactile rounded-lg bg-[#F4D37B] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{retrying ? "Retrying..." : "Retry Extraction"}</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {detail.lecture.errorMessage ? (
                <div className="mt-4 rounded-lg border border-[#18181B] bg-[#E86F51]/15 p-3 text-xs text-[#991B1B]">
                  {detail.lecture.errorMessage}
                </div>
              ) : null}
            </section>

            {/* Studio Tabs Bar */}
            <nav
              aria-label="Lecture Studio Tabs"
              className="mt-6 flex flex-wrap gap-2"
            >
              {STUDIO_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`cursor-pointer rounded-lg border-[1.5px] px-3.5 py-2 font-mono text-xs font-bold transition-all ${
                      isActive
                        ? "border-[#18181B] bg-[#F4D37B] text-[#18181B] shadow-[3px_3px_0px_#18181B]"
                        : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {activeTab !== "slides" ? (
              <section className="panel-calm mt-5 p-8 text-center">
                <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#DDD6FE] px-3 py-1 font-mono text-[11px] font-bold text-[#18181B]">
                  SLIDES READY FOR NEXT MILESTONE
                </span>
                <h2 className="font-display mt-4 text-xl font-bold text-[#18181B]">
                  {STUDIO_TABS.find((t) => t.id === activeTab)?.label}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-[#57534E]">
                  Your lecture slides are extracted, stored in Cloudflare R2,
                  and filtered for study content. This AI studio tab will plug
                  directly into these {detail.slides.length} parsed slides next.
                </p>
              </section>
            ) : (
              <section className="mt-5">
                {/* Filter Chips */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: "all", label: `All (${detail.slides.length})` },
                        {
                          id: "study_content",
                          label: `Study Content (${
                            detail.slides.filter(
                              (s) => s.slideCategory === "study_content"
                            ).length
                          })`,
                        },
                        {
                          id: "logistics",
                          label: `Logistics Auto-Skipped (${
                            detail.slides.filter(
                              (s) => s.slideCategory === "logistics"
                            ).length
                          })`,
                        },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setFilter(option.id)}
                        className={`cursor-pointer rounded-full border-[1.5px] px-3 py-1 font-mono text-xs font-bold ${
                          filter === option.id
                            ? "border-[#18181B] bg-[#18181B] text-[#FAF6EE]"
                            : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E] hover:border-[#18181B]"
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Slide Cards */}
                {filteredSlides.length === 0 ? (
                  <div className="panel-calm mt-4 p-8 text-center font-mono text-xs text-[#57534E]">
                    {isExtracting
                      ? "Extracting slides from your PDF right now..."
                      : "No slides match this filter."}
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    {filteredSlides.map((slide) => (
                      <SlideInspectorCard key={slide.id} slide={slide} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function SlideInspectorCard({ slide }: { slide: SlideDetail }) {
  return (
    <article className="panel-calm overflow-hidden p-4 sm:p-5">
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        {/* Slide PNG Preview */}
        <div className="overflow-hidden rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE]">
          {slide.imageUrl ? (
            <img
              src={slide.imageUrl}
              alt={`Slide ${slide.slideNumber}`}
              loading="lazy"
              className="block h-auto w-full object-contain"
            />
          ) : (
            <div className="flex aspect-[16/10] items-center justify-center font-mono text-xs text-[#57534E]">
              Slide {slide.slideNumber} preview
            </div>
          )}
        </div>

        {/* Extracted Structured Content */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-xs font-bold text-[#18181B]">
              Slide {slide.slideNumber}
            </span>
            <span
              className={`rounded-full border border-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                slide.slideCategory === "logistics"
                  ? "bg-[#E8E0D0] text-[#57534E]"
                  : "bg-[#B8E0A8] text-[#18181B]"
              }`}
            >
              {slide.slideCategory === "logistics"
                ? "Logistics (Auto-Skipped)"
                : "Study Content"}
            </span>
            {slide.ocrUsed ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#DDD6FE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                <Eye className="h-3 w-3" />
                Vision OCR
              </span>
            ) : null}
            {slide.hasEmbeddedVisual ? (
              <span className="rounded-full border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                Diagram / Visual
              </span>
            ) : null}
            {slide.isIncrementalReveal ? (
              <span className="rounded-full border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                Incremental Reveal
              </span>
            ) : null}
          </div>

          {slide.rawText ? (
            <pre className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-[#E8E0D0] bg-[#FAF6EE] p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap text-[#18181B]">
              {slide.rawText}
            </pre>
          ) : (
            <p className="mt-3 font-mono text-xs text-[#57534E]">
              {slide.isBlank ? "Blank slide." : "No text extracted."}
            </p>
          )}

          {slide.diagramDescription ? (
            <div className="mt-3 rounded-lg border-[1.5px] border-[#18181B] bg-[#DDD6FE]/40 p-3">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase">
                Diagram Description (Vision OCR)
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#18181B]">
                {slide.diagramDescription}
              </p>
            </div>
          ) : null}

          {slide.equationsLatex.length > 0 ? (
            <div className="mt-3 rounded-lg border border-[#D8CFC0] bg-[#FFFDF8] p-3">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                Extracted Equations (LaTeX)
              </div>
              <ul className="mt-1.5 space-y-1 font-mono text-xs text-[#18181B]">
                {slide.equationsLatex.map((eq, idx) => (
                  <li key={idx}>{eq}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
