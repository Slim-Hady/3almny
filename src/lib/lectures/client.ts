import { apiPath } from "@/lib/api/config";
import type {
  LectureDetailResponse,
  LectureListResponse,
  UploadLectureResponse,
} from "@/lib/lectures/types";
import {
  ALLOWED_PDF_MIME_TYPES,
  formatFileSize,
  hasPdfMagicBytes,
  MAX_PDF_SIZE_BYTES,
  MAX_PDF_SIZE_MB,
} from "@/lib/lectures/validation";

export class LectureApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = "REQUEST_FAILED") {
    super(message);
    this.name = "LectureApiError";
    this.status = status;
    this.code = code;
  }
}

interface ErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
  };
}

function parseErrorEnvelope(
  payload: unknown,
  fallbackMessage: string
): { code: string; message: string } {
  const envelope = payload as ErrorEnvelope | null;
  return {
    code: envelope?.error?.code ?? "REQUEST_FAILED",
    message: envelope?.error?.message ?? fallbackMessage,
  };
}

/**
 * Fast client-side PDF validation before sending bytes over the network:
 * enforces `.pdf` extension, MIME type, 20 MB cap, and `%PDF-` magic bytes.
 */
export async function validateClientPdfFile(
  file: File
): Promise<{ valid: true } | { valid: false; reason: string }> {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return {
      valid: false,
      reason: `"${file.name}" is not a .pdf file. Only PDF lecture decks are supported.`,
    };
  }

  const normalizedMime = file.type.trim().toLowerCase();
  if (!ALLOWED_PDF_MIME_TYPES.has(normalizedMime)) {
    return {
      valid: false,
      reason: `"${file.name}" has unsupported file type (${file.type}).`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      reason: `"${file.name}" is empty (0 bytes).`,
    };
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    return {
      valid: false,
      reason: `"${file.name}" is ${formatFileSize(file.size)}, which exceeds the ${MAX_PDF_SIZE_MB} MB limit.`,
    };
  }

  const headerSlice = await file.slice(0, 32).arrayBuffer();
  if (!hasPdfMagicBytes(new Uint8Array(headerSlice))) {
    return {
      valid: false,
      reason: `"${file.name}" is not a valid PDF document (missing %PDF- signature).`,
    };
  }

  return { valid: true };
}

export async function fetchLectures(): Promise<LectureListResponse> {
  const response = await fetch(apiPath("/lectures"), {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(data, "Unable to load your lecture library.");
    throw new LectureApiError(err.message, response.status, err.code);
  }

  return data as LectureListResponse;
}

export async function fetchLectureDetail(
  lectureId: string
): Promise<LectureDetailResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}`),
    {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(data, "Unable to load this lecture.");
    throw new LectureApiError(err.message, response.status, err.code);
  }

  return data as LectureDetailResponse;
}

/**
 * Uploads a PDF via XMLHttpRequest multipart POST so the UI receives real-time
 * byte-level upload progress (0% -> 100%) without requiring R2 bucket CORS.
 */
export function uploadLecturePdf(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadLectureResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", apiPath("/lectures/upload"), true);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsed) {
        onProgress?.(100);
        resolve(parsed as UploadLectureResponse);
        return;
      }

      const err = parseErrorEnvelope(
        parsed,
        `Upload failed (HTTP ${xhr.status}). Please try again.`
      );
      reject(new LectureApiError(err.message, xhr.status, err.code));
    };

    xhr.onerror = () => {
      reject(
        new LectureApiError(
          "Network error while uploading PDF. Check your connection and try again.",
          0,
          "NETWORK_ERROR"
        )
      );
    };

    xhr.ontimeout = () => {
      reject(
        new LectureApiError(
          "Upload timed out. Please try again.",
          408,
          "UPLOAD_TIMEOUT"
        )
      );
    };

    const formData = new FormData();
    formData.append("file", file);
    xhr.send(formData);
  });
}

export async function retryLectureProcessing(
  lectureId: string
): Promise<UploadLectureResponse> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}/retry`),
    {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const err = parseErrorEnvelope(data, "Unable to retry slide extraction.");
    throw new LectureApiError(err.message, response.status, err.code);
  }

  return data as UploadLectureResponse;
}

export async function deleteLecture(lectureId: string): Promise<void> {
  const response = await fetch(
    apiPath(`/lectures/${encodeURIComponent(lectureId)}`),
    {
      method: "DELETE",
      credentials: "include",
      cache: "no-store",
    }
  );

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const err = parseErrorEnvelope(data, "Unable to delete this lecture.");
    throw new LectureApiError(err.message, response.status, err.code);
  }
}
