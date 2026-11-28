"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  CloudUpload,
  FileText,
  RotateCcw,
  X,
} from "lucide-react";
import {
  AlmyPixelSprite,
  type MascotMood,
} from "@/components/mascot/AlmyMascot";
import { AlmyInlineLoader } from "@/components/mascot/AlmyPixelLoader";
import {
  LectureApiError,
  uploadLecturePdf,
  validateClientLectureFile,
} from "@/lib/lectures/client";
import type { LectureSummary } from "@/lib/lectures/types";
import {
  detectLectureFileFormat,
  formatFileSize,
  MAX_PDF_SIZE_MB,
  MAX_PPTX_SIZE_MB,
  PPTX_MIME_TYPE,
} from "@/lib/lectures/validation";

export interface UploadQueueItem {
  localId: string;
  file: File;
  fileName: string;
  fileSizeBytes: number;
  progress: number;
  stage: "uploading" | "uploaded" | "failed";
  errorMessage?: string;
}

interface LectureUploadZoneProps {
  onLectureUploaded: (lecture: LectureSummary) => void;
}

export function LectureUploadZone({
  onLectureUploaded,
}: LectureUploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [buddyBoops, setBuddyBoops] = useState(0);
  const [buddyHopping, setBuddyHopping] = useState(false);

  const isUploading = queue.some((item) => item.stage === "uploading");
  const buddyMood: MascotMood = isDragging
    ? "cheering"
    : isUploading
      ? "studying"
      : buddyBoops % 3 === 1
        ? "booped"
        : buddyBoops % 3 === 2
          ? "coffee"
          : "idle";

  async function startUpload(item: UploadQueueItem) {
    setQueue((prev) =>
      prev.map((entry) =>
        entry.localId === item.localId
          ? {
              ...entry,
              stage: "uploading",
              progress: 2,
              errorMessage: undefined,
            }
          : entry
      )
    );

    try {
      const result = await uploadLecturePdf(item.file, (percent) => {
        setQueue((prev) =>
          prev.map((entry) =>
            entry.localId === item.localId
              ? { ...entry, progress: percent }
              : entry
          )
        );
      });

      setQueue((prev) =>
        prev.map((entry) =>
          entry.localId === item.localId
            ? { ...entry, stage: "uploaded", progress: 100 }
            : entry
        )
      );

      onLectureUploaded(result.lecture);

      window.setTimeout(() => {
        setQueue((prev) =>
          prev.filter((entry) => entry.localId !== item.localId)
        );
      }, 2500);
    } catch (error) {
      const message =
        error instanceof LectureApiError
          ? error.message
          : "Upload failed. Please try again.";

      setQueue((prev) =>
        prev.map((entry) =>
          entry.localId === item.localId
            ? { ...entry, stage: "failed", errorMessage: message }
            : entry
        )
      );
    }
  }

  async function handleFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const errors: string[] = [];
    const validItems: UploadQueueItem[] = [];

    for (const file of files) {
      const check = await validateClientLectureFile(file);
      if (!check.valid) {
        errors.push(check.reason);
        continue;
      }

      validItems.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        fileName: file.name,
        fileSizeBytes: file.size,
        progress: 0,
        stage: "uploading",
      });
    }

    setValidationErrors(errors);

    if (validItems.length > 0) {
      setQueue((prev) => [...validItems, ...prev]);
      for (const item of validItems) {
        await startUpload(item);
      }
    }
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) {
      void handleFiles(event.dataTransfer.files);
    }
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (event.target.files?.length) {
      void handleFiles(event.target.files);
      event.target.value = "";
    }
  }

  return (
    <div
      data-testid="lecture-upload-dropzone"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={handleDrop}
      className={`panel-calm relative overflow-hidden p-6 transition-all sm:p-8 ${
        isDragging
          ? "border-[#18181B] bg-[#F4D37B]/20 ring-2 ring-[#18181B]"
          : ""
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={`.pdf,.pptx,application/pdf,${PPTX_MIME_TYPE}`}
        multiple
        data-testid="lecture-file-input"
        onChange={handleInputChange}
        className="hidden"
      />

      <div className="flex flex-col items-center justify-between gap-5 sm:flex-row sm:text-left">
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              setBuddyBoops((prev) => prev + 1);
              setBuddyHopping(true);
              window.setTimeout(() => setBuddyHopping(false), 380);
            }}
            aria-label="Boop 3almny upload buddy"
            title="Drop a PDF or PPTX, or tap 3almny!"
            className={`pill-tactile flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform hover:-translate-y-0.5 ${
              isDragging ? "scale-105 bg-[#B8E0A8]" : "bg-[#F4D37B]"
            } ${buddyHopping ? "animate-pixel-hop" : ""}`}
          >
            <AlmyPixelSprite size={42} mood={buddyMood} />
          </button>

          <div className="text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h2 className="font-display text-xl font-bold text-[#18181B]">
                Upload Slides
              </h2>
              <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                PDF ≤ {MAX_PDF_SIZE_MB} MB
              </span>
              <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#DDD6FE] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                PPTX ≤ {MAX_PPTX_SIZE_MB} MB
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E] sm:text-sm">
              {isDragging
                ? "Drop it right here — 3almny is ready!"
                : "Drag and drop your lecture PDF or PowerPoint (.pptx) slides here, or choose files from your device."}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="choose-pdf-button"
          onClick={() => fileInputRef.current?.click()}
          className="btn-tactile shrink-0 rounded-lg bg-[#E86F51] px-5 py-2.5 text-sm font-bold text-[#FFFDF8]"
        >
          <CloudUpload className="h-4 w-4" />
          <span>Choose PDF / PPTX</span>
        </button>
      </div>

      {/* Validation Error Alerts */}
      {validationErrors.length > 0 ? (
        <div
          role="alert"
          data-testid="upload-validation-error"
          className="mt-4 rounded-lg border-2 border-[#18181B] bg-[#E86F51]/15 p-3.5 text-xs text-[#18181B]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="font-mono font-bold text-[#B91C1C]">
                Could not upload{" "}
                {validationErrors.length === 1 ? "file" : "some files"}:
              </p>
              <ul className="list-disc space-y-0.5 pl-4">
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              aria-label="Dismiss validation error"
              onClick={() => setValidationErrors([])}
              className="cursor-pointer rounded p-1 text-[#57534E] hover:bg-[#18181B]/10 hover:text-[#18181B]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Active Upload Queue */}
      {queue.length > 0 ? (
        <div
          data-testid="upload-queue"
          className="mt-5 space-y-2.5 border-t border-[#E8E0D0] pt-4"
        >
          <div className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
            Uploading
          </div>
          {queue.map((item) => (
            <div
              key={item.localId}
              data-testid={`upload-queue-item-${item.stage}`}
              className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-[#E86F51]" />
                  <span className="truncate font-mono text-xs font-bold text-[#18181B]">
                    {item.fileName}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-[#57534E]">
                    ({formatFileSize(item.fileSizeBytes)})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {item.stage === "uploading" ? (
                    <span className="inline-flex items-center rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                      <AlmyInlineLoader
                        sentence={`Uploading · ${item.progress}%`}
                        size="xs"
                        showDots={false}
                      />
                    </span>
                  ) : null}

                  {item.stage === "uploaded" ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                      <CheckCircle2 className="h-3 w-3" />
                      {detectLectureFileFormat(item.fileName) === "pptx"
                        ? "Uploaded · Converting slides..."
                        : "Uploaded · Preparing slides..."}
                    </span>
                  ) : null}

                  {item.stage === "failed" ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#E86F51] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FFFDF8]">
                        Upload Failed
                      </span>
                      <button
                        type="button"
                        onClick={() => void startUpload(item)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[11px] font-bold text-[#18181B] hover:bg-[#F4D37B]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry
                      </button>
                      <button
                        type="button"
                        aria-label="Dismiss failed upload"
                        onClick={() =>
                          setQueue((prev) =>
                            prev.filter((q) => q.localId !== item.localId)
                          )
                        }
                        className="cursor-pointer rounded p-1 text-[#57534E] hover:text-[#18181B]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              {item.stage === "uploading" ? (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-[#18181B] bg-[#FFFDF8]">
                  <div
                    className="h-full bg-[#F4D37B] transition-all duration-150"
                    style={{ width: `${Math.max(4, item.progress)}%` }}
                  />
                </div>
              ) : null}

              {item.stage === "failed" && item.errorMessage ? (
                <p className="mt-2 text-xs text-[#B91C1C]">
                  {item.errorMessage}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
