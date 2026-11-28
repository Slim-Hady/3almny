import { z } from "zod";
import { ValidationError } from "@/lib/errors/app-error";

export type LectureFileFormat = "pdf" | "pptx";

export const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB hard cap for PDF
export const MAX_PDF_SIZE_MB = 20;

export const MAX_PPTX_SIZE_BYTES = 40 * 1024 * 1024; // 40 MB hard cap for PPTX
export const MAX_PPTX_SIZE_MB = 40;

const MAX_PPTX_UNCOMPRESSED_BYTES = 250 * 1024 * 1024; // 250 MB ZIP-bomb guard
const MAX_PPTX_ZIP_ENTRIES = 3000;

export const PDF_MIME_TYPE = "application/pdf";
export const PPTX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

// "%PDF-" in ASCII
export const PDF_MAGIC_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

// "PK\x03\x04" ZIP local file header (OOXML container for .pptx)
export const PPTX_MAGIC_BYTES = [0x50, 0x4b, 0x03, 0x04] as const;

export const ALLOWED_PDF_MIME_TYPES = new Set([
  PDF_MIME_TYPE,
  "application/x-pdf",
  "", // Some browsers omit MIME type for drag-and-drop; extension + magic bytes still enforced
]);

export const ALLOWED_PPTX_MIME_TYPES = new Set([
  PPTX_MIME_TYPE,
  "application/zip",
  "application/x-zip-compressed",
  "application/octet-stream",
  "", // Some browsers/OSes omit MIME type on drag-and-drop; extension + magic bytes + ZIP structure still enforced
]);

export function detectLectureFileFormat(
  fileName: string
): LectureFileFormat | null {
  const lower = sanitizeFileName(fileName).toLowerCase();
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".pptx")) return "pptx";
  return null;
}

export function getMaxLectureFileSize(format: LectureFileFormat): {
  bytes: number;
  mb: number;
} {
  return format === "pptx"
    ? { bytes: MAX_PPTX_SIZE_BYTES, mb: MAX_PPTX_SIZE_MB }
    : { bytes: MAX_PDF_SIZE_BYTES, mb: MAX_PDF_SIZE_MB };
}

export function getLectureContentType(format: LectureFileFormat): string {
  return format === "pptx" ? PPTX_MIME_TYPE : PDF_MIME_TYPE;
}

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

export function hasPptxMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PPTX_MAGIC_BYTES.length) {
    return false;
  }

  for (let i = 0; i < PPTX_MAGIC_BYTES.length; i++) {
    if (bytes[i] !== PPTX_MAGIC_BYTES[i]) {
      return false;
    }
  }

  return true;
}

export function hasValidLectureMagicBytes(
  format: LectureFileFormat,
  bytes: Uint8Array
): boolean {
  return format === "pptx" ? hasPptxMagicBytes(bytes) : hasPdfMagicBytes(bytes);
}

/**
 * Inspects a `.pptx` ZIP Central Directory without decompressing any entries.
 * Verifies it is a genuine PowerPoint OOXML package (`ppt/presentation.xml` +
 * `[Content_Types].xml`), blocks macro payloads (`vbaProject.bin`), and guards
 * against ZIP-bomb decompression attacks.
 */
export function validatePptxZipBuffer(buffer: Buffer): void {
  if (!hasPptxMagicBytes(buffer) || buffer.byteLength < 22) {
    throw new ValidationError(
      "This file is not a valid PowerPoint (.pptx) presentation.",
      {
        file: [
          "The uploaded file failed PPTX signature verification. Please upload an uncorrupted .pptx file.",
        ],
      }
    );
  }

  // Locate ZIP End of Central Directory (EOCD) record: 0x06054b50
  const maxCommentLength = 65535;
  const minEocdOffset = Math.max(0, buffer.byteLength - 22 - maxCommentLength);
  let eocdOffset = -1;

  for (let pos = buffer.byteLength - 22; pos >= minEocdOffset; pos--) {
    if (buffer.readUInt32LE(pos) === 0x06054b50) {
      eocdOffset = pos;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new ValidationError(
      "This PowerPoint (.pptx) file appears corrupted or incomplete.",
      {
        file: ["Could not read the ZIP directory of this .pptx archive."],
      }
    );
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (
    totalEntries === 0 ||
    totalEntries > MAX_PPTX_ZIP_ENTRIES ||
    centralDirOffset + centralDirSize > eocdOffset
  ) {
    throw new ValidationError(
      "This PowerPoint (.pptx) file is too complex or appears corrupted.",
      {
        file: [
          "The .pptx archive exceeded safe structure limits. Try exporting it as a PDF instead.",
        ],
      }
    );
  }

  let offset = centralDirOffset;
  let totalUncompressedBytes = 0;
  let hasContentTypes = false;
  let hasPresentationXml = false;

  for (let i = 0; i < totalEntries; i++) {
    if (offset + 46 > centralDirOffset + centralDirSize) {
      throw new ValidationError(
        "This PowerPoint (.pptx) file appears corrupted.",
        {
          file: ["Truncated ZIP central directory entry in .pptx file."],
        }
      );
    }

    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new ValidationError(
        "This PowerPoint (.pptx) file appears corrupted.",
        {
          file: ["Invalid ZIP central directory signature in .pptx file."],
        }
      );
    }

    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);

    const nameStart = offset + 46;
    const nameEnd = nameStart + fileNameLen;
    if (nameEnd > centralDirOffset + centralDirSize) {
      throw new ValidationError(
        "This PowerPoint (.pptx) file appears corrupted.",
        {
          file: ["Invalid entry length in .pptx archive."],
        }
      );
    }

    // Guard against ZIP64 huge entries (0xffffffff sentinel) or cumulative ZIP bombs
    if (uncompressedSize === 0xffffffff) {
      throw new ValidationError(
        "This PowerPoint (.pptx) file exceeds safe size limits.",
        {
          file: ["Please compress embedded media or export the slides as PDF."],
        }
      );
    }

    totalUncompressedBytes += uncompressedSize;
    if (totalUncompressedBytes > MAX_PPTX_UNCOMPRESSED_BYTES) {
      throw new ValidationError(
        "This PowerPoint (.pptx) file expands beyond safe processing limits.",
        {
          file: [
            "Please compress large embedded images/videos or export the deck as a PDF.",
          ],
        }
      );
    }

    const entryName = buffer
      .subarray(nameStart, nameEnd)
      .toString("utf8")
      .toLowerCase();

    if (entryName === "[content_types].xml") {
      hasContentTypes = true;
    } else if (entryName === "ppt/presentation.xml") {
      hasPresentationXml = true;
    } else if (
      entryName.endsWith("vbaproject.bin") ||
      entryName.includes("/vbaproject")
    ) {
      throw new ValidationError(
        "Macro-enabled PowerPoint files are not allowed for security reasons.",
        {
          file: [
            "Please save the deck as a standard macro-free .pptx or export it as a .pdf.",
          ],
        }
      );
    }

    offset = nameEnd + extraLen + commentLen;
  }

  if (!hasContentTypes || !hasPresentationXml) {
    throw new ValidationError(
      "This file is not a valid PowerPoint (.pptx) presentation.",
      {
        file: [
          "The archive is missing required PowerPoint slide metadata (ppt/presentation.xml).",
        ],
      }
    );
  }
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
    .replace(/\.(pdf|pptx)$/i, "")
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

export const presignedUploadRequestSchema = z
  .object({
    fileName: z
      .string()
      .trim()
      .min(1, "File name is required.")
      .max(255, "File name is too long."),
    mimeType: z.string().trim(),
    fileSizeBytes: z
      .number()
      .int("File size must be a whole number of bytes.")
      .min(1, "The lecture file appears to be empty."),
    title: z.string().trim().min(1).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    const format = detectLectureFileFormat(data.fileName);
    if (!format) {
      const lower = data.fileName.toLowerCase();
      const message = lower.endsWith(".ppt")
        ? "Legacy .ppt files are not supported. Save as .pptx or export as .pdf."
        : lower.endsWith(".pptm")
          ? "Macro-enabled .pptm files are not supported. Save as .pptx or .pdf."
          : "Only .pdf and .pptx lecture files are supported.";
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fileName"],
        message,
      });
      return;
    }

    const normalizedMime = data.mimeType.toLowerCase();
    const allowedMimes =
      format === "pptx" ? ALLOWED_PPTX_MIME_TYPES : ALLOWED_PDF_MIME_TYPES;
    if (!allowedMimes.has(normalizedMime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mimeType"],
        message:
          format === "pptx"
            ? "Only valid PowerPoint (.pptx) presentations are accepted."
            : "Only PDF documents (application/pdf) are accepted.",
      });
    }

    const { bytes: maxBytes, mb: maxMb } = getMaxLectureFileSize(format);
    if (data.fileSizeBytes > maxBytes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fileSizeBytes"],
        message: `${format.toUpperCase()} files must be ${maxMb} MB or smaller.`,
      });
    }
  });

export function assertValidLectureUpload(params: {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  headerBytes?: Uint8Array;
  fullBuffer?: Buffer;
}): LectureFileFormat {
  const normalizedName = sanitizeFileName(params.fileName);
  const lowerName = normalizedName.toLowerCase();
  const format = detectLectureFileFormat(normalizedName);

  if (!format) {
    if (lowerName.endsWith(".ppt")) {
      throw new ValidationError(
        "Legacy .ppt files are not supported. Please save your presentation as .pptx or export it as .pdf.",
        {
          file: [
            "Open the file in PowerPoint / Keynote / Google Slides and save it as .pptx or .pdf.",
          ],
        }
      );
    }

    if (lowerName.endsWith(".pptm")) {
      throw new ValidationError(
        "Macro-enabled .pptm files are not supported for security reasons.",
        {
          file: ["Please save as a standard .pptx or export as .pdf."],
        }
      );
    }

    throw new ValidationError(
      "Only .pdf and .pptx lecture files are supported.",
      {
        file: ["Please upload a file with a .pdf or .pptx extension."],
      }
    );
  }

  const normalizedMime = params.mimeType.trim().toLowerCase();
  const allowedMimes =
    format === "pptx" ? ALLOWED_PPTX_MIME_TYPES : ALLOWED_PDF_MIME_TYPES;
  if (!allowedMimes.has(normalizedMime)) {
    throw new ValidationError(
      format === "pptx"
        ? "Only valid PowerPoint (.pptx) presentations are accepted."
        : "Only valid PDF documents (application/pdf) are accepted.",
      {
        file: [`Unsupported file type "${params.mimeType}".`],
      }
    );
  }

  if (!Number.isFinite(params.fileSizeBytes) || params.fileSizeBytes <= 0) {
    throw new ValidationError(`This ${format.toUpperCase()} file is empty.`, {
      file: [`Choose a non-empty .${format} file.`],
    });
  }

  const { bytes: maxBytes, mb: maxMb } = getMaxLectureFileSize(format);
  if (params.fileSizeBytes > maxBytes) {
    throw new ValidationError(
      `${format.toUpperCase()} exceeds the ${maxMb} MB maximum size limit (${formatFileSize(params.fileSizeBytes)}).`,
      {
        file: [`Maximum supported ${format.toUpperCase()} size is ${maxMb} MB.`],
      }
    );
  }

  if (
    params.headerBytes &&
    !hasValidLectureMagicBytes(format, params.headerBytes)
  ) {
    if (format === "pptx") {
      throw new ValidationError(
        "This file is not a valid PowerPoint (.pptx) presentation.",
        {
          file: [
            "The uploaded file failed PPTX signature verification. Please upload an uncorrupted .pptx file.",
          ],
        }
      );
    }
    throw new ValidationError(
      "This file is not a valid PDF document (missing %PDF- signature).",
      {
        file: [
          "The uploaded file failed PDF magic-byte verification. Please upload an uncorrupted .pdf file.",
        ],
      }
    );
  }

  if (format === "pptx" && params.fullBuffer) {
    validatePptxZipBuffer(params.fullBuffer);
  }

  return format;
}

/**
 * Backwards-compatible alias for callers expecting the original function name.
 */
export const assertValidPdfUpload = assertValidLectureUpload;
