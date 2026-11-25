"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  FileText,
  FileUp,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import type { LectureSummary, R2StorageStatus } from "@/lib/lectures/types";
import {
  LectureApiError,
  uploadLecturePdf,
  validateClientPdfFile,
} from "@/lib/lectures/client";
import { formatFileSize, MAX_PDF_SIZE_MB } from "@/lib/lectures/validation";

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
  storage: R2StorageStatus | null;
  onLectureUploaded: (lecture: LectureSummary) => void;
}

export function LectureUploadZone({
  storage,
  onLectureUploaded,
}: LectureUploadZoneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);

  async function startUpload(item: UploadQueueItem) {
    setQueue((prev) =>
      prev.map((entry) =>
        entry.localId === item.localId
          ? { ...entry, stage: "uploading", progress: 2, errorMessage: undefined }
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

      // Clear completed queue pill smoothly after 2.5s since it now appears in the library list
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
      const check = await validateClientPdfFile(file);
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
      // Upload selected PDFs sequentially so progress bars & R2 bandwidth stay crisp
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
    <div className="space-y-4">
      {/* Cloudflare R2 Missing Credentials Guidance Banner */}
      {storage && !storage.configured ? (
        <div
          role="alert"
          data-testid="r2-setup-banner"
          className="rounded-xl border-2 border-[#18181B] bg-[#F4D37B]/45 p-4 shadow-[3px_3px_0px_#18181B]"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8]">
              <AlertTriangle className="h-4 w-4 text-[#E86F51]" />
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-display font-bold text-[#18181B]">
                Add Cloudflare R2 API Token keys to finish wiring bucket{" "}
                <code className="rounded bg-[#FFFDF8] px-1.5 py-0.5 font-mono text-xs">
                  {storage.bucket}
                </code>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#18181B]/85">
                Missing in <code className="font-mono font-bold">.env</code>:{" "}
                <code className="rounded bg-[#FFFDF8] px-1.5 py-0.5 font-mono font-bold">
                  {storage.missingKeys.join(", ")}
                </code>
                . In Cloudflare Dashboard → R2 →{" "}
                <strong>Manage R2 API Tokens</strong> → Create API Token
                (Object Read &amp; Write), paste them into{" "}
                <code className="font-mono">.env</code>, and restart{" "}
                <code className="font-mono">npm run dev</code>.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Tactile Drop-Zone */}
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
          accept=".pdf,application/pdf"
          multiple
          data-testid="lecture-file-input"
          onChange={handleInputChange}
          className="hidden"
        />

        <div className="flex flex-col items-center justify-between gap-5 sm:flex-row sm:text-left">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div
              className={`pill-tactile flex h-14 w-14 shrink-0 items-center justify-center rounded-xl transition-transform ${
                isDragging ? "scale-105 bg-[#B8E0A8]" : "bg-[#F4D37B]"
              }`}
            >
              <FileUp className="h-6 w-6 text-[#18181B]" />
            </div>

            <div className="text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <h2 className="font-display text-xl font-bold text-[#18181B]">
                  Drop university lecture PDFs here
                </h2>
                <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  CLOUDFLARE R2 · MAX {MAX_PDF_SIZE_MB} MB
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#57534E] sm:text-sm">
                Upload one or multiple{" "}
                <code className="font-mono font-semibold text-[#18181B]">
                  .pdf
                </code>{" "}
                slide decks. Digital text extracts locally, diagrams get free
                Vision OCR, and syllabus/logistics pages are auto-skipped.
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
            <span>Choose PDF(s)</span>
          </button>
        </div>

        {/* Client-side Validation Error Alerts */}
        {validationErrors.length > 0 ? (
          <div
            role="alert"
            data-testid="upload-validation-error"
            className="mt-4 rounded-lg border-2 border-[#18181B] bg-[#E86F51]/15 p-3.5 text-xs text-[#18181B]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <p className="font-mono font-bold text-[#B91C1C]">
                  Could not queue {validationErrors.length === 1 ? "file" : "some files"}:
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

        {/* Active Stage-1 Upload Progress Queue */}
        {queue.length > 0 ? (
          <div
            data-testid="upload-queue"
            className="mt-5 space-y-2.5 border-t border-[#E8E0D0] pt-4"
          >
            <div className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
              Stage 1 · Uploading to Cloudflare R2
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
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#18181B] bg-[#F4D37B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Uploading · {item.progress}%
                      </span>
                    ) : null}

                    {item.stage === "uploaded" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#18181B] bg-[#B8E0A8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                        <CheckCircle2 className="h-3 w-3" />
                        Uploaded · Extracting slides...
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
    </div>
  );
}
