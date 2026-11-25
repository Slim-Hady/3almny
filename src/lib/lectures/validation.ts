import { z } from "zod";
import { ValidationError } from "@/lib/errors/app-error";

export const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB hard cap
export const MAX_PDF_SIZE_MB = 20;

// "%PDF-" in ASCII
export const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

export const ALLOWED_PDF_MIME_TYPES = new Set([
  "application/pdf",
  "application/x-pdf",
  "", // Some browsers omit MIME type for drag-and-drop; extension + magic bytes still enforced
]);

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PDF_MAGIC_BYTES.length) {
    return false;
  }

  // Allow optional UTF-8 BOM or leading whitespace before %PDF- (within first 16 bytes)
  const searchLimit = Math.min(bytes.byteLength - PDF_MAGIC_BYTES.length, 16);
  for (let offset = 0; offset <= searchLimit; offset++) {
    let matches = true;
    for (let i = 0; i < PDF_MAGIC_BYTES.length; i++) {
      if (bytes[offset + i] !== PDF_MAGIC_BYTES[i]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return true;
    }
  }

  return false;
}

export function sanitizeFileName(rawFileName: string): string {
  const baseName = rawFileName.split(/[\\/]/).pop() ?? "lecture.pdf";
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "lecture.pdf";
}

export function deriveLectureTitle(fileName: string): string {
  const cleaned = sanitizeFileName(fileName)
    .replace(/\.pdf$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return "Untitled Lecture";
  }

  return cleaned.slice(0, 120);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export const presignedUploadRequestSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, "File name is required.")
    .max(255, "File name is too long.")
    .refine((name) => name.toLowerCase().endsWith(".pdf"), {
      message: "Only .pdf lecture files are supported.",
    }),
  mimeType: z
    .string()
    .trim()
    .refine(
      (mime) =>
        mime === "" ||
        mime.toLowerCase() === "application/pdf" ||
        mime.toLowerCase() === "application/x-pdf",
      {
        message: "Only PDF documents (application/pdf) are accepted.",
      }
    ),
  fileSizeBytes: z
    .number()
    .int("File size must be a whole number of bytes.")
    .min(1, "The PDF file appears to be empty.")
    .max(
      MAX_PDF_SIZE_BYTES,
      `PDF files must be ${MAX_PDF_SIZE_MB} MB or smaller.`
    ),
  title: z.string().trim().min(1).max(120).optional(),
});

export function assertValidPdfUpload(params: {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  headerBytes?: Uint8Array;
}): void {
  const normalizedName = sanitizeFileName(params.fileName);

  if (!normalizedName.toLowerCase().endsWith(".pdf")) {
    throw new ValidationError("Only .pdf lecture files are supported.", {
      file: ["Please upload a file with a .pdf extension."],
    });
  }

  const normalizedMime = params.mimeType.trim().toLowerCase();
  if (!ALLOWED_PDF_MIME_TYPES.has(normalizedMime)) {
    throw new ValidationError(
      "Only valid PDF documents (application/pdf) are accepted.",
      {
        file: [`Unsupported file type "${params.mimeType}".`],
      }
    );
  }

  if (!Number.isFinite(params.fileSizeBytes) || params.fileSizeBytes <= 0) {
    throw new ValidationError("This PDF file is empty.", {
      file: ["Choose a non-empty PDF file."],
    });
  }

  if (params.fileSizeBytes > MAX_PDF_SIZE_BYTES) {
    throw new ValidationError(
      `PDF exceeds the ${MAX_PDF_SIZE_MB} MB maximum size limit (${formatFileSize(params.fileSizeBytes)}).`,
      {
        file: [`Maximum supported PDF size is ${MAX_PDF_SIZE_MB} MB.`],
      }
    );
  }

  if (params.headerBytes && !hasPdfMagicBytes(params.headerBytes)) {
    throw new ValidationError(
      "This file is not a valid PDF document (missing %PDF- signature).",
      {
        file: [
          "The uploaded file failed PDF magic-byte verification. Please upload an uncorrupted .pdf file.",
        ],
      }
    );
  }
}
