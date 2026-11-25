"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Cloud,
  FileText,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { LectureUploadZone } from "@/components/lectures/LectureUploadZone";
import {
  deleteLecture,
  fetchLectures,
  LectureApiError,
  retryLectureProcessing,
} from "@/lib/lectures/client";
import type { LectureSummary, R2StorageStatus } from "@/lib/lectures/types";
import { formatFileSize } from "@/lib/lectures/validation";

const STUDIO_TABS = [
  "1. Visual Lesson",
  "2. Excalidraw Tutor",
  "3. Summary",
  "4. Cheat Sheet",
  "5. Slide Chatbot",
] as const;

function formatRelativeDate(isoDate: string): string {
  const timestamp = new Date(isoDate).getTime();
  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

export function LectureLibraryWorkspace() {
  const router = useRouter();
  const [lectures, setLectures] = useState<LectureSummary[]>([]);
  const [storage, setStorage] = useState<R2StorageStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyLectureIds, setBusyLectureIds] = useState<Record<string, boolean>>(
    {}
  );

  const loadLibrary = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const response = await fetchLectures();
      setLectures(response.lectures);
      setStorage(response.storage);
      setLoadError(null);
    } catch (error) {
      if (!silent) {
        setLoadError(
          error instanceof LectureApiError
            ? error.message
            : "Could not load your lectures."
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadLibrary(false);
  }, [loadLibrary]);

  const hasActiveProcessing = useMemo(
    () =>
      lectures.some(
        (lecture) =>
          lecture.processingStatus === "extracting" ||
          lecture.processingStatus === "pending"
      ),
    [lectures]
  );

  // Poll every 2 seconds while any lecture is still extracting slides
  useEffect(() => {
    if (!hasActiveProcessing) return;
    const timer = window.setInterval(() => {
      void loadLibrary(true);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasActiveProcessing, loadLibrary]);

  function handleLectureUploaded(newLecture: LectureSummary) {
    setLectures((prev) => [
      newLecture,
      ...prev.filter((item) => item.id !== newLecture.id),
    ]);
  }

  function toggleSelect(lectureId: string) {
    setSelectedIds((prev) =>
      prev.includes(lectureId)
        ? prev.filter((id) => id !== lectureId)
        : [...prev, lectureId]
    );
  }

  async function handleRetry(lectureId: string) {
    setActionError(null);
    setBusyLectureIds((prev) => ({ ...prev, [lectureId]: true }));
    try {
      const result = await retryLectureProcessing(lectureId);
      setLectures((prev) =>
        prev.map((item) => (item.id === lectureId ? result.lecture : item))
      );
    } catch (error) {
      setActionError(
        error instanceof LectureApiError
          ? error.message
          : "Unable to retry processing."
      );
    } finally {
      setBusyLectureIds((prev) => ({ ...prev, [lectureId]: false }));
    }
  }

  async function handleDelete(lectureId: string) {
    setActionError(null);
    setBusyLectureIds((prev) => ({ ...prev, [lectureId]: true }));
    try {
      await deleteLecture(lectureId);
      setLectures((prev) => prev.filter((item) => item.id !== lectureId));
      setSelectedIds((prev) => prev.filter((id) => id !== lectureId));
      setConfirmDeleteId(null);
    } catch (error) {
      setActionError(
        error instanceof LectureApiError
          ? error.message
          : "Unable to delete this lecture."
      );
    } finally {
      setBusyLectureIds((prev) => ({ ...prev, [lectureId]: false }));
    }
  }

  function handleStartSequentialStudy() {
    if (selectedIds.length === 0) return;
    const [first, ...rest] = selectedIds;
    const query =
      rest.length > 0 ? `?queue=${encodeURIComponent(rest.join(","))}` : "";
    router.push(`/lectures/${encodeURIComponent(first)}${query}`);
  }

  const selectedLectures = useMemo(
    () =>
      selectedIds
        .map((id) => lectures.find((l) => l.id === id))
        .filter((l): l is LectureSummary => Boolean(l)),
    [selectedIds, lectures]
  );

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-24 sm:px-6">
        <section aria-labelledby="library-heading">
          {/* Header Strip */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1
                id="library-heading"
                className="font-display text-3xl font-bold tracking-tight text-[#18181B]"
              >
                Your Lecture Library
              </h1>
              <p className="mt-1 text-sm text-[#57534E]">
                Upload PDF slide decks to Cloudflare R2 — each file becomes an
                isolated 5-tab visual study workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {storage ? (
                <span
                  data-testid="r2-status-pill"
                  className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#18181B] px-3 py-1 font-mono text-xs font-bold text-[#18181B] ${
                    storage.configured ? "bg-[#B8E0A8]" : "bg-[#F4D37B]"
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>
                    R2 · {storage.bucket}
                    {storage.configured ? "" : " (Keys Needed)"}
                  </span>
                </span>
              ) : null}

              <span
                data-testid="lecture-count-pill"
                className="rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-xs font-bold text-[#18181B]"
              >
                {lectures.length}{" "}
                {lectures.length === 1 ? "lecture" : "lectures"}
              </span>
            </div>
          </div>

          {/* Interactive PDF Upload Drop-Zone */}
          <div className="mt-5">
            <LectureUploadZone
              storage={storage}
              onLectureUploaded={handleLectureUploaded}
            />
          </div>

          {/* Global Action Error Banner */}
          {actionError ? (
            <div
              role="alert"
              className="mt-4 flex items-center justify-between gap-3 rounded-xl border-2 border-[#18181B] bg-[#E86F51]/15 px-4 py-3 text-sm text-[#18181B]"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#B91C1C]" />
                {actionError}
              </span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="cursor-pointer font-mono text-xs font-bold underline"
              >
                Dismiss
              </button>
            </div>
          ) : null}

          {/* Multi-Select Sequential Queue Bar */}
          {selectedLectures.length > 0 ? (
            <div
              data-testid="multi-select-bar"
              className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#18181B] bg-[#DDD6FE] px-4 py-3 shadow-[4px_4px_0px_#18181B]"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#18181B]">
                <span className="rounded-md border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-mono">
                  {selectedLectures.length} SELECTED
                </span>
                <span className="font-mono text-[#18181B]/85">
                  Sequential Queue:{" "}
                  {selectedLectures
                    .map((lec, i) => `PDF ${i + 1}: ${lec.title}`)
                    .join(" → ")}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-1.5 text-xs font-bold text-[#18181B]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleStartSequentialStudy}
                  className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-1.5 text-xs font-bold text-[#FFFDF8]"
                >
                  <span>Open Sequential Study</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Lecture Cards Grid / Loading / Empty State */}
          <div className="mt-7">
            {loading ? (
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((slot) => (
                  <div
                    key={slot}
                    className="h-56 animate-pulse rounded-xl border-2 border-[#D8CFC0] bg-[#FFFDF8]"
                  />
                ))}
              </div>
            ) : loadError ? (
              <div className="panel-calm p-8 text-center">
                <p className="text-sm font-medium text-[#B91C1C]">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadLibrary(false)}
                  className="btn-tactile mt-4 rounded-lg bg-[#F4D37B] px-4 py-2 text-xs font-bold text-[#18181B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Try Again
                </button>
              </div>
            ) : lectures.length === 0 ? (
              <div
                data-testid="library-empty-state"
                className="panel-calm p-8 text-center"
              >
                <div className="mx-auto max-w-lg">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#18181B] bg-[#FAF6EE]">
                    <BookOpen className="h-5 w-5 text-[#E86F51]" />
                  </div>
                  <h3 className="font-display mt-4 text-xl font-bold text-[#18181B]">
                    No lecture PDFs uploaded yet
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                    Drop your first university deck above. Every uploaded PDF
                    stays neatly isolated in your library with all 5 study tools:
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {STUDIO_TABS.map((tab) => (
                      <span
                        key={tab}
                        className="rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-1 font-mono text-[11px] font-medium text-[#57534E]"
                      >
                        {tab}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div
                data-testid="lecture-library-grid"
                className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
              >
                {lectures.map((lecture) => (
                  <LectureCard
                    key={lecture.id}
                    lecture={lecture}
                    selected={selectedIds.includes(lecture.id)}
                    busy={Boolean(busyLectureIds[lecture.id])}
                    confirmingDelete={confirmDeleteId === lecture.id}
                    onToggleSelect={() => toggleSelect(lecture.id)}
                    onRetry={() => void handleRetry(lecture.id)}
                    onRequestDelete={() => setConfirmDeleteId(lecture.id)}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                    onConfirmDelete={() => void handleDelete(lecture.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

function LectureCard({
  lecture,
  selected,
  busy,
  confirmingDelete,
  onToggleSelect,
  onRetry,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  lecture: LectureSummary;
  selected: boolean;
  busy: boolean;
  confirmingDelete: boolean;
  onToggleSelect: () => void;
  onRetry: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const isExtracting =
    lecture.processingStatus === "extracting" ||
    lecture.processingStatus === "pending";
  const isReady = lecture.processingStatus === "ready";
  const isFailed =
    lecture.processingStatus === "failed" || lecture.uploadStatus === "failed";

  const extractionPercent =
    lecture.totalSlides > 0
      ? Math.min(
          100,
          Math.round((lecture.processedSlides / lecture.totalSlides) * 100)
        )
      : 15;

  return (
    <article
      data-testid={`lecture-card-${lecture.id}`}
      className={`card-brutal flex flex-col justify-between rounded-xl p-5 transition-colors ${
        selected ? "ring-2 ring-[#18181B] ring-offset-2 ring-offset-[#FAF6EE]" : ""
      }`}
    >
      <div>
        {/* Top Row: Select Checkbox + Two-Stage Status Pills */}
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onToggleSelect}
            disabled={!isReady}
            aria-label={`Select ${lecture.title}`}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] font-bold transition-colors ${
              isReady
                ? "cursor-pointer border-[#D8CFC0] bg-[#FAF6EE] text-[#18181B] hover:border-[#18181B]"
                : "cursor-not-allowed border-[#E8E0D0] bg-[#FAF6EE]/60 text-[#A8A29E]"
            }`}
          >
            {selected ? (
              <CheckSquare className="h-3.5 w-3.5 text-[#E86F51]" />
            ) : (
              <Square className="h-3.5 w-3.5" />
            )}
            <span>Queue</span>
          </button>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {/* Stage 1 Badge */}
            <span
              className={`rounded-full border border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold ${
                lecture.uploadStatus === "uploaded"
                  ? "bg-[#FAF6EE] text-[#18181B]"
                  : lecture.uploadStatus === "failed"
                    ? "bg-[#E86F51] text-[#FFFDF8]"
                    : "bg-[#F4D37B] text-[#18181B]"
              }`}
            >
              {lecture.uploadStatus === "uploaded"
                ? "R2 Uploaded"
                : lecture.uploadStatus === "failed"
                  ? "Upload Failed"
                  : "Uploading"}
            </span>

            {/* Stage 2 Badge */}
            {isReady ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                <CheckCircle2 className="h-3 w-3" />
                Ready
              </span>
            ) : isExtracting ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                <Loader2 className="h-3 w-3 animate-spin" />
                {lecture.totalSlides > 0
                  ? `Extracting ${lecture.processedSlides}/${lecture.totalSlides}`
                  : "Extracting Slides"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E86F51] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#FFFDF8]">
                <AlertCircle className="h-3 w-3" />
                Failed
              </span>
            )}
          </div>
        </div>

        {/* Title & Original Filename */}
        <h3 className="font-display mt-3.5 line-clamp-2 text-lg font-bold tracking-tight text-[#18181B]">
          {lecture.title}
        </h3>
        <p className="mt-1 flex items-center gap-1.5 truncate font-mono text-[11px] text-[#57534E]">
          <FileText className="h-3 w-3 shrink-0 text-[#E86F51]" />
          <span className="truncate">{lecture.originalFileName}</span>
        </p>

        {/* Live Slide Extraction Progress Bar */}
        {isExtracting ? (
          <div className="mt-3.5">
            <div className="h-2 w-full overflow-hidden rounded-full border border-[#18181B] bg-[#FAF6EE]">
              <div
                className="h-full bg-[#F4D37B] transition-all duration-300"
                style={{ width: `${Math.max(10, extractionPercent)}%` }}
              />
            </div>
            <p className="mt-1 font-mono text-[10px] text-[#57534E]">
              Parsing slides locally &amp; running Vision OCR on diagrams...
            </p>
          </div>
        ) : null}

        {/* Metadata Chips */}
        <div className="mt-4 flex flex-wrap gap-1.5 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 text-[#18181B]">
            <Layers className="h-3 w-3 text-[#E86F51]" />
            {lecture.totalSlides > 0 ? `${lecture.totalSlides} slides` : "Pending"}
          </span>

          {lecture.skippedLogisticsSlides > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#B8E0A8]/45 px-2 py-0.5 font-bold text-[#18181B]">
              <Sparkles className="h-3 w-3" />
              {lecture.skippedLogisticsSlides} logistics skipped
            </span>
          ) : null}

          <span className="rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 text-[#57534E]">
            {formatFileSize(lecture.fileSizeBytes)}
          </span>
        </div>

        {/* Failure Reason Callout */}
        {isFailed && lecture.errorMessage ? (
          <div className="mt-3 rounded-lg border border-[#18181B] bg-[#E86F51]/15 p-2.5 text-xs text-[#991B1B]">
            {lecture.errorMessage}
          </div>
        ) : null}
      </div>

      {/* Card Footer Actions */}
      <div className="mt-5 border-t border-[#E8E0D0] pt-3">
        {confirmingDelete ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-bold text-[#B91C1C]">
              Delete PDF &amp; slides?
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={onCancelDelete}
                className="cursor-pointer rounded-md border border-[#18181B] bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                data-testid={`confirm-delete-${lecture.id}`}
                onClick={onConfirmDelete}
                className="cursor-pointer rounded-md border border-[#18181B] bg-[#E86F51] px-2.5 py-1 font-mono text-[11px] font-bold text-[#FFFDF8]"
              >
                {busy ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-[#57534E]">
              {formatRelativeDate(lecture.createdAt)}
            </span>

            <div className="flex items-center gap-1.5">
              {isFailed && lecture.uploadStatus === "uploaded" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRetry}
                  className="btn-tactile rounded-lg bg-[#F4D37B] px-3 py-1.5 text-xs font-bold text-[#18181B]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{busy ? "Retrying..." : "Retry"}</span>
                </button>
              ) : (
                <Link
                  href={`/lectures/${encodeURIComponent(lecture.id)}`}
                  data-testid={`open-lecture-${lecture.id}`}
                  className="btn-tactile rounded-lg bg-[#F4D37B] px-3 py-1.5 text-xs font-bold text-[#18181B]"
                >
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}

              <button
                type="button"
                disabled={busy}
                aria-label={`Delete ${lecture.title}`}
                data-testid={`delete-lecture-${lecture.id}`}
                onClick={onRequestDelete}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE] text-[#57534E] transition-colors hover:border-[#18181B] hover:bg-[#E86F51]/15 hover:text-[#B91C1C]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
