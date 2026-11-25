export type UploadStatus = "uploading" | "uploaded" | "failed";
export type ProcessingStatus = "pending" | "extracting" | "ready" | "failed";
export type SlideCategory = "study_content" | "logistics";

export interface R2StorageStatus {
  configured: boolean;
  bucket: string;
  hasEndpoint: boolean;
  missingKeys: string[];
}

export interface LectureSummary {
  id: string;
  title: string;
  originalFileName: string;
  fileSizeBytes: number;
  uploadStatus: UploadStatus;
  processingStatus: ProcessingStatus;
  totalSlides: number;
  processedSlides: number;
  skippedLogisticsSlides: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SlideDetail {
  id: string;
  slideNumber: number;
  rawText: string;
  slideCategory: SlideCategory;
  isBlank: boolean;
  hasEmbeddedVisual: boolean;
  isIncrementalReveal: boolean;
  ocrUsed: boolean;
  equationsLatex: string[];
  tablesMarkdown: string[];
  diagramDescription: string;
  imageUrl: string | null;
}

export interface LectureListResponse {
  lectures: LectureSummary[];
  storage: R2StorageStatus;
}

export interface LectureDetailResponse {
  lecture: LectureSummary;
  pdfUrl: string | null;
  slides: SlideDetail[];
}

export interface UploadLectureResponse {
  lecture: LectureSummary;
}

export interface PresignedUploadResponse {
  lecture: LectureSummary;
  uploadUrl: string;
  expiresInSeconds: number;
}

interface LectureRecordLike {
  id: string;
  title: string;
  originalFileName: string;
  fileSizeBytes: number;
  uploadStatus: UploadStatus;
  processingStatus: ProcessingStatus;
  totalSlides: number;
  processedSlides: number;
  skippedLogisticsSlides: number;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface SlideRecordLike {
  id: string;
  slideNumber: number;
  rawText: string;
  slideCategory: SlideCategory;
  isBlank: boolean;
  hasEmbeddedVisual: boolean;
  isIncrementalReveal: boolean;
  ocrUsed: boolean;
  equationsLatex: unknown;
  tablesMarkdown: unknown;
  diagramDescription: string;
}

export function serializeLectureSummary(
  lecture: LectureRecordLike
): LectureSummary {
  return {
    id: lecture.id,
    title: lecture.title,
    originalFileName: lecture.originalFileName,
    fileSizeBytes: lecture.fileSizeBytes,
    uploadStatus: lecture.uploadStatus,
    processingStatus: lecture.processingStatus,
    totalSlides: lecture.totalSlides,
    processedSlides: lecture.processedSlides,
    skippedLogisticsSlides: lecture.skippedLogisticsSlides,
    errorMessage: lecture.errorMessage,
    createdAt: lecture.createdAt.toISOString(),
    updatedAt: lecture.updatedAt.toISOString(),
  };
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function serializeSlideDetail(
  slide: SlideRecordLike,
  imageUrl: string | null
): SlideDetail {
  return {
    id: slide.id,
    slideNumber: slide.slideNumber,
    rawText: slide.rawText,
    slideCategory: slide.slideCategory,
    isBlank: slide.isBlank,
    hasEmbeddedVisual: slide.hasEmbeddedVisual,
    isIncrementalReveal: slide.isIncrementalReveal,
    ocrUsed: slide.ocrUsed,
    equationsLatex: toStringArray(slide.equationsLatex),
    tablesMarkdown: toStringArray(slide.tablesMarkdown),
    diagramDescription: slide.diagramDescription,
    imageUrl,
  };
}
