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
  FileText,
  Layers,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import {
  AlmyInlineLoader,
  AlmyPixelDeskLoader,
  AlmySlideImage,
} from "@/components/mascot/AlmyPixelLoader";
import {
  AlmyInteractiveStage,
  AlmyLectureCompanion,
  AlmySlideNoteBadge,
} from "@/components/mascot/InteractiveAlmyCompanion";
import {
  MarkdownTableBlock,
  MathBlock,
  RichMathText,
} from "@/components/math/MathRenderer";
import { VisualLessonStudio } from "@/components/visual-lesson/VisualLessonStudio";
import {
  getDemoLectureDetail,
  isDemoLectureId,
} from "@/lib/demo/demo-visual-lessons";
import {
  fetchLectureDetail,
  LectureApiError,
  retryLectureProcessing,
} from "@/lib/lectures/client";
import type { LectureDetailResponse, SlideDetail } from "@/lib/lectures/types";
import { formatFileSize } from "@/lib/lectures/validation";

const STUDIO_TABS = [
  { id: "visual", label: "1. Visual Lesson", ready: true },
  { id: "slides", label: "Slides", ready: true },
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
  const isDemoLecture = isDemoLectureId(lectureId);
  const initialTab = searchParams.get("tab") === "slides" ? "slides" : "visual";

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
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  useEffect(() => {
    if (isDemoLecture) return;
    if (status === "unauthenticated") {
      router.replace("/login");
    } else if (status === "demo") {
      router.replace("/library");
    }
  }, [status, router, isDemoLecture]);

  const loadDetail = useCallback(
    async (silent = false) => {
      if (!lectureId) return;
      if (isDemoLecture) {
        const demoDetail = getDemoLectureDetail(lectureId);
        if (demoDetail) {
          setDetail(demoDetail);
          setError(null);
        } else {
          setError("Demo lecture not found.");
        }
        setLoading(false);
        return;
      }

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
              : "Could not load this lecture."
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [lectureId, isDemoLecture]
  );

  useEffect(() => {
    if (isDemoLecture) {
      void loadDetail(false);
      return;
    }
    if (status === "authenticated" && user && !user.isDemo) {
      void loadDetail(false);
    }
  }, [status, user, loadDetail, isDemoLecture]);

  const isPreparing =
    !isDemoLecture &&
    (detail?.lecture.processingStatus === "extracting" ||
      detail?.lecture.processingStatus === "pending");

  useEffect(() => {
    if (!isPreparing) return;
    const timer = window.setInterval(() => {
      void loadDetail(true);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [isPreparing, loadDetail]);

  async function handleRetry() {
    if (!lectureId || isDemoLecture) return;
    setRetrying(true);
    try {
      await retryLectureProcessing(lectureId);
      await loadDetail(true);
    } catch (err) {
      setError(
        err instanceof LectureApiError
          ? err.message
          : "Unable to re-scan right now."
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

  const lectureStats = useMemo(() => {
    const slides = detail?.slides ?? [];
    return {
      studySlides: slides.filter((s) => s.slideCategory === "study_content")
        .length,
      equations: slides.reduce((sum, s) => sum + s.equationsLatex.length, 0),
      visuals: slides.filter((s) => Boolean(s.diagramDescription.trim()))
        .length,
    };
  }, [detail]);

  const nextQueueLectureId = queueIds[0];
  const remainingQueue = queueIds.slice(1);

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main
        className={`mx-auto w-full flex-1 px-4 pt-6 pb-24 sm:px-6 ${
          activeTab === "visual" ? "max-w-[1360px]" : "max-w-6xl"
        }`}
      >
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
              <span>Next Lecture ({queueIds.length} remaining)</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </div>

        {loading ? (
          <div className="mt-6 space-y-4">
            <AlmyPixelDeskLoader title="Opening your lecture..." />
            <div className="grid gap-4 lg:grid-cols-2">
              {[0, 1].map((slot) => (
                <div
                  key={slot}
                  className="panel-calm flex items-center gap-4 p-4 opacity-70"
                >
                  <div className="h-24 w-32 shrink-0 animate-pulse rounded-lg border border-[#D8CFC0] bg-[#FAF6EE]" />
                  <div className="flex-1 space-y-2.5">
                    <div className="h-4 w-24 animate-pulse rounded bg-[#E8E0D0]" />
                    <div className="h-3 w-full animate-pulse rounded bg-[#FAF6EE]" />
                    <div className="h-3 w-4/5 animate-pulse rounded bg-[#FAF6EE]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : error || !detail ? (
          <div className="panel-calm mt-6 p-8 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#F4D37B]">
              <AlmyPixelSprite size={40} mood="thinking" />
            </div>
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
                    ) : isPreparing ? (
                      <span className="inline-flex items-center rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        <AlmyInlineLoader
                          sentence={`Preparing ${detail.lecture.processedSlides}/${detail.lecture.totalSlides || "?"}`}
                          size="xs"
                          showDots={false}
                        />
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
                  {isDemoLecture ? (
                    <Link
                      href="/signup"
                      className="btn-tactile rounded-lg bg-[#E86F51] px-3.5 py-2 text-xs font-bold text-[#FFFDF8]"
                    >
                      <span>Create Free Account to Upload Your PDF</span>
                    </Link>
                  ) : null}

                  {detail.pdfUrl ? (
                    <a
                      href={detail.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-tactile rounded-lg bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open PDF</span>
                    </a>
                  ) : null}

                  {!isDemoLecture &&
                  detail.lecture.processingStatus === "ready" &&
                  detail.lecture.uploadStatus === "uploaded" ? (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => void handleRetry()}
                      title="Re-scan slides for updated visual notes and formulas"
                      className="btn-tactile rounded-lg bg-[#FAF6EE] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      {retrying ? (
                        <AlmyInlineLoader
                          sentence="Scanning slides..."
                          size="xs"
                          showDots={false}
                        />
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Re-scan Slides</span>
                        </>
                      )}
                    </button>
                  ) : null}

                  {!isDemoLecture &&
                  detail.lecture.processingStatus === "failed" ? (
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => void handleRetry()}
                      className="btn-tactile rounded-lg bg-[#F4D37B] px-3.5 py-2 text-xs font-bold text-[#18181B]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{retrying ? "Retrying..." : "Try Again"}</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {detail.lecture.errorMessage ? (
                <div className="mt-4 rounded-lg border border-[#18181B] bg-[#E86F51]/15 p-3 text-xs text-[#991B1B]">
                  {detail.lecture.errorMessage}
                </div>
              ) : null}

              {/* Interactive 3almny Study Companion */}
              <AlmyLectureCompanion
                status={
                  isPreparing
                    ? "preparing"
                    : detail.lecture.processingStatus === "failed"
                      ? "failed"
                      : "ready"
                }
                studySlideCount={lectureStats.studySlides}
                equationCount={lectureStats.equations}
                visualCount={lectureStats.visuals}
              />
            </section>

            {/* Studio Tabs Bar */}
            <nav
              aria-label="Lecture Study Tools"
              className="mt-6 flex flex-wrap gap-2"
            >
              {STUDIO_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`studio-tab-${tab.id}`}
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

            {activeTab === "visual" ? (
              <VisualLessonStudio
                lectureId={lectureId}
                lectureReady={detail.lecture.processingStatus === "ready"}
                isPreparing={isPreparing}
                slides={detail.slides}
                isDemoMode={isDemoLecture}
              />
            ) : activeTab !== "slides" ? (
              <section className="panel-calm mt-5 p-8">
                <AlmyInteractiveStage
                  badge="COMING SOON"
                  title={
                    STUDIO_TABS.find((t) => t.id === activeTab)?.label ??
                    "Study Tool"
                  }
                  description={`Your ${detail.slides.length} slides are ready and saved. This study mode is up next.`}
                />
              </section>
            ) : (
              <section className="mt-5">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "all", label: `All (${detail.slides.length})` },
                      {
                        id: "study_content",
                        label: `Study Slides (${
                          detail.slides.filter(
                            (s) => s.slideCategory === "study_content"
                          ).length
                        })`,
                      },
                      {
                        id: "logistics",
                        label: `Intro & Admin (${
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

                {filteredSlides.length === 0 ? (
                  <div className="panel-calm mt-4 p-8 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                      <AlmyPixelSprite
                        size={34}
                        mood={isPreparing ? "studying" : "idle"}
                      />
                    </div>
                    <p className="font-mono text-xs text-[#57534E]">
                      {isPreparing
                        ? "3almny is reading your slides, diagrams, and equations..."
                        : "No slides in this section."}
                    </p>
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
    <article
      data-testid={`slide-card-${slide.slideNumber}`}
      className="panel-calm overflow-hidden p-4 sm:p-5"
    >
      <div className="grid items-start gap-5 lg:grid-cols-[300px_1fr]">
        {slide.imageUrl ? (
          <AlmySlideImage
            src={slide.imageUrl}
            slideNumber={slide.slideNumber}
          />
        ) : (
          <div className="flex aspect-[16/10] w-full flex-col items-center justify-center gap-2 rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] font-mono text-xs text-[#57534E]">
            <AlmyPixelSprite size={32} mood="studying" />
            <span>Slide {slide.slideNumber}</span>
          </div>
        )}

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
                ? "Intro / Admin"
                : "Study Slide"}
            </span>
          </div>

          {slide.rawText ? (
            <div className="mt-3 max-h-60 overflow-y-auto rounded-lg border border-[#E8E0D0] bg-[#FAF6EE] p-3">
              <RichMathText text={slide.rawText} />
            </div>
          ) : (
            <p className="mt-3 font-mono text-xs text-[#57534E]">
              {slide.isBlank ? "Blank slide." : "No text found on this slide."}
            </p>
          )}

          {slide.diagramDescription ? (
            <div className="mt-3 rounded-lg border-[1.5px] border-[#18181B] bg-[#DDD6FE]/35 p-3.5">
              <AlmySlideNoteBadge />
              <div className="mt-2">
                <RichMathText text={slide.diagramDescription} />
              </div>
            </div>
          ) : null}

          {slide.equationsLatex.length > 0 ? (
            <div className="mt-3 rounded-lg border-[1.5px] border-[#18181B]/20 bg-[#FFFDF8] p-3">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                Equations
              </div>
              <div className="mt-2 space-y-2">
                {slide.equationsLatex.map((eq, idx) => (
                  <MathBlock key={idx} latex={eq} />
                ))}
              </div>
            </div>
          ) : null}

          {slide.tablesMarkdown.length > 0 ? (
            <div className="mt-3 space-y-2">
              <div className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                Tables
              </div>
              {slide.tablesMarkdown.map((table, idx) => (
                <MarkdownTableBlock key={idx} markdown={table} />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
