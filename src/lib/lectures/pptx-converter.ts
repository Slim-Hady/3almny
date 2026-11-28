import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import {
  hasPdfMagicBytes,
  PPTX_MIME_TYPE,
  validatePptxZipBuffer,
} from "@/lib/lectures/validation";

const execFileAsync = promisify(execFile);

const DEFAULT_GOTENBERG_URL = "http://127.0.0.1:3001";
const CONVERSION_TIMEOUT_MS = 60_000;
const MAX_CONCURRENT_CONVERSIONS = 2;

export type PptxConversionErrorCode =
  | "CONVERTER_UNAVAILABLE"
  | "CONVERSION_TIMEOUT"
  | "CORRUPTED_PPTX"
  | "CONVERSION_FAILED";

export class PptxConversionError extends Error {
  public readonly code: PptxConversionErrorCode;

  constructor(code: PptxConversionErrorCode, message: string) {
    super(message);
    this.name = "PptxConversionError";
    this.code = code;
  }
}

/**
 * Bounded in-process concurrency gate so simultaneous PPTX uploads queue
 * cleanly instead of spiking Gotenberg / LibreOffice RAM.
 */
let activeConversions = 0;
const conversionWaitQueue: Array<() => void> = [];

async function withConversionSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeConversions >= MAX_CONCURRENT_CONVERSIONS) {
    await new Promise<void>((resolve) => {
      conversionWaitQueue.push(resolve);
    });
  }

  activeConversions++;
  try {
    return await task();
  } finally {
    activeConversions--;
    const next = conversionWaitQueue.shift();
    if (next) {
      next();
    }
  }
}

export function resolveGotenbergUrl(): string {
  const configured = (process.env.GOTENBERG_URL ?? "").trim();
  const base = configured || DEFAULT_GOTENBERG_URL;
  return base.replace(/\/+$/, "");
}

function isConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  const causeCode = (
    error as Error & { cause?: { code?: string } }
  ).cause?.code?.toUpperCase();

  return (
    causeCode === "ECONNREFUSED" ||
    causeCode === "ENOTFOUND" ||
    causeCode === "EHOSTUNREACH" ||
    causeCode === "ECONNRESET" ||
    msg.includes("fetch failed") ||
    msg.includes("econnrefused") ||
    msg.includes("enotfound")
  );
}

async function convertViaGotenberg(
  pptxBuffer: Buffer,
  gotenbergUrl: string,
  timeoutMs: number
): Promise<Buffer> {
  const endpoint = `${gotenbergUrl}/forms/libreoffice/convert`;
  const formData = new FormData();
  // Always pass a clean ASCII filename to LibreOffice to avoid path/encoding edge cases.
  formData.append(
    "files",
    new Blob([new Uint8Array(pptxBuffer)], { type: PPTX_MIME_TYPE }),
    "lecture.pptx"
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new PptxConversionError(
        "CONVERSION_TIMEOUT",
        "Converting this PowerPoint took too long. Try a smaller .pptx or export it as a PDF."
      );
    }

    if (isConnectionError(error)) {
      throw new PptxConversionError(
        "CONVERTER_UNAVAILABLE",
        "PowerPoint converter service is temporarily unavailable. Please click Retry shortly or upload a PDF."
      );
    }

    throw new PptxConversionError(
      "CONVERSION_FAILED",
      "Could not convert this PowerPoint deck to PDF. Please click Retry or export it as a PDF."
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    console.warn(
      `[pptx-converter] Gotenberg returned HTTP ${response.status}: ${detail}`
    );

    if (response.status === 400 || response.status === 415) {
      throw new PptxConversionError(
        "CORRUPTED_PPTX",
        "This PowerPoint (.pptx) file appears corrupted or unsupported. Try re-saving it or exporting as PDF."
      );
    }

    if (response.status === 503 || response.status === 504) {
      throw new PptxConversionError(
        "CONVERSION_TIMEOUT",
        "The PowerPoint converter is busy or timed out. Please click Retry in a moment."
      );
    }

    throw new PptxConversionError(
      "CONVERSION_FAILED",
      "PowerPoint conversion failed. Please click Retry or export the slides as PDF."
    );
  }

  const pdfBuffer = Buffer.from(await response.arrayBuffer());
  if (!hasPdfMagicBytes(pdfBuffer)) {
    throw new PptxConversionError(
      "CONVERSION_FAILED",
      "PowerPoint conversion produced an invalid PDF output. Please retry or export as PDF."
    );
  }

  return pdfBuffer;
}

/**
 * Local development fallback ONLY (never used in NODE_ENV=production):
 * if Gotenberg isn't running locally yet, fall back to a host `soffice` binary
 * with an isolated UserInstallation profile directory so concurrent runs never lock.
 */
async function convertViaLocalLibreOfficeDevFallback(
  pptxBuffer: Buffer,
  timeoutMs: number
): Promise<Buffer> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "3almny-pptx-"));
  const profileDir = path.join(tempDir, `lo-profile-${crypto.randomUUID()}`);
  const inputPath = path.join(tempDir, "lecture.pptx");
  const outputPath = path.join(tempDir, "lecture.pdf");

  try {
    await fs.mkdir(profileDir, { recursive: true });
    await fs.writeFile(inputPath, pptxBuffer);

    await execFileAsync(
      "soffice",
      [
        "--headless",
        "--nologo",
        "--nodefault",
        "--nofirststartwizard",
        "--norestore",
        `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
        "--convert-to",
        "pdf",
        "--outdir",
        tempDir,
        inputPath,
      ],
      { timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 }
    );

    const pdfBuffer = await fs.readFile(outputPath);
    if (!hasPdfMagicBytes(pdfBuffer)) {
      throw new PptxConversionError(
        "CONVERSION_FAILED",
        "Local PowerPoint conversion did not produce a valid PDF."
      );
    }
    return pdfBuffer;
  } catch (error) {
    if (error instanceof PptxConversionError) {
      throw error;
    }

    const errCode = (error as NodeJS.ErrnoException)?.code;
    if (errCode === "ENOENT") {
      throw new PptxConversionError(
        "CONVERTER_UNAVAILABLE",
        "PowerPoint converter (Gotenberg) is not running. Start Docker Compose (`docker compose up -d gotenberg`) and click Retry."
      );
    }

    throw new PptxConversionError(
      "CONVERSION_FAILED",
      "Could not convert this PowerPoint (.pptx) file to PDF. Try re-saving it or exporting as PDF."
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Converts a validated `.pptx` buffer into a canonical `.pdf` buffer via the
 * Gotenberg sidecar (`POST /forms/libreoffice/convert`).
 */
export async function convertPptxToPdf(
  pptxBuffer: Buffer,
  options?: {
    gotenbergUrl?: string;
    timeoutMs?: number;
  }
): Promise<Buffer> {
  // Re-verify ZIP/OOXML structure and ZIP-bomb guards before forwarding bytes
  validatePptxZipBuffer(pptxBuffer);

  const gotenbergUrl = (options?.gotenbergUrl ?? resolveGotenbergUrl()).replace(
    /\/+$/,
    ""
  );
  const timeoutMs = options?.timeoutMs ?? CONVERSION_TIMEOUT_MS;

  return withConversionSlot(async () => {
    try {
      return await convertViaGotenberg(pptxBuffer, gotenbergUrl, timeoutMs);
    } catch (error) {
      const canUseLocalDevFallback =
        process.env.NODE_ENV !== "production" &&
        !options?.gotenbergUrl &&
        error instanceof PptxConversionError &&
        error.code === "CONVERTER_UNAVAILABLE";

      if (canUseLocalDevFallback) {
        console.warn(
          `[pptx-converter] Gotenberg unreachable at ${gotenbergUrl} in dev; falling back to local soffice. Run "docker compose up -d gotenberg" to use Gotenberg.`
        );
        return convertViaLocalLibreOfficeDevFallback(pptxBuffer, timeoutMs);
      }

      throw error;
    }
  });
}
