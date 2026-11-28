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

const GOTENBERG_TIMEOUT_MS = 60_000;
const LOCAL_SOFFICE_TIMEOUT_MS = 90_000;
const MAX_CONCURRENT_GOTENBERG = 2;
// Keep local headless LibreOffice strictly serialized (1 at a time) so free-tier
// containers (e.g. Railway 512MB-1GB RAM) never OOM on simultaneous PPTX uploads.
const MAX_CONCURRENT_LOCAL_SOFFICE = 1;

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

function createConcurrencyGate(maxConcurrent: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  return async function withSlot<T>(task: () => Promise<T>): Promise<T> {
    if (active >= maxConcurrent) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }

    active++;
    try {
      return await task();
    } finally {
      active--;
      const next = queue.shift();
      if (next) next();
    }
  };
}

const withGotenbergSlot = createConcurrencyGate(MAX_CONCURRENT_GOTENBERG);
const withLocalSofficeSlot = createConcurrencyGate(MAX_CONCURRENT_LOCAL_SOFFICE);

/**
 * Returns the configured Gotenberg base URL if explicitly set in `GOTENBERG_URL`,
 * or `null` on single-container hosts (like Railway) where built-in `soffice` is used.
 */
export function resolveGotenbergUrl(): string | null {
  const configured = (process.env.GOTENBERG_URL ?? "").trim();
  if (!configured) {
    return null;
  }
  return configured.replace(/\/+$/, "");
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
 * Converts a `.pptx` buffer to `.pdf` using the container's built-in headless
 * LibreOffice (`soffice --headless`, installed via `libreoffice-impress-nogui`).
 * Uses an isolated per-job temp `HOME` + `UserInstallation` profile and runs
 * strictly serialized (`1` job at a time) so Railway / low-RAM containers stay stable
 * with zero idle memory overhead between uploads.
 */
async function convertViaLocalLibreOffice(
  pptxBuffer: Buffer,
  timeoutMs: number
): Promise<Buffer> {
  return withLocalSofficeSlot(async () => {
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
          "pdf:impress_pdf_Export",
          "--outdir",
          tempDir,
          inputPath,
        ],
        {
          timeout: timeoutMs,
          maxBuffer: 4 * 1024 * 1024,
          env: {
            ...process.env,
            HOME: tempDir,
            XDG_CONFIG_HOME: tempDir,
            XDG_CACHE_HOME: tempDir,
            SAL_USE_VCLPLUGIN: "svp",
          },
        }
      );

      const pdfBuffer = await fs.readFile(outputPath);
      if (!hasPdfMagicBytes(pdfBuffer)) {
        throw new PptxConversionError(
          "CONVERSION_FAILED",
          "PowerPoint conversion did not produce a valid PDF. Try re-saving it or exporting as PDF."
        );
      }

      return pdfBuffer;
    } catch (error) {
      if (error instanceof PptxConversionError) {
        throw error;
      }

      const execErr = error as NodeJS.ErrnoException & {
        killed?: boolean;
        signal?: string;
        stderr?: string;
      };

      if (execErr?.code === "ENOENT") {
        throw new PptxConversionError(
          "CONVERTER_UNAVAILABLE",
          "PowerPoint converter is not installed in this environment. Please upload a PDF or configure GOTENBERG_URL."
        );
      }

      if (execErr?.killed || execErr?.signal === "SIGTERM") {
        throw new PptxConversionError(
          "CONVERSION_TIMEOUT",
          "Converting this PowerPoint took too long. Try a smaller .pptx or export it as a PDF."
        );
      }

      const stderrSnippet =
        typeof execErr?.stderr === "string"
          ? execErr.stderr.trim().slice(0, 300)
          : "";
      console.error(
        `[pptx-converter] soffice conversion failed:`,
        stderrSnippet || (error instanceof Error ? error.message : error)
      );

      throw new PptxConversionError(
        "CONVERSION_FAILED",
        "Could not convert this PowerPoint (.pptx) file to PDF. Try re-saving it or exporting as PDF."
      );
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

/**
 * Converts a validated `.pptx` buffer into a canonical `.pdf` buffer.
 * - If `GOTENBERG_URL` is configured (Docker Compose / VPS), uses the Gotenberg sidecar
 *   and gracefully falls back to local `soffice` if Gotenberg is unreachable.
 * - If `GOTENBERG_URL` is unset (Railway / single-container deploy), converts directly
 *   with the container's built-in `libreoffice-impress-nogui` (`soffice --headless`).
 */
export async function convertPptxToPdf(
  pptxBuffer: Buffer,
  options?: {
    gotenbergUrl?: string;
    timeoutMs?: number;
  }
): Promise<Buffer> {
  // Re-verify ZIP/OOXML structure and ZIP-bomb guards before conversion
  validatePptxZipBuffer(pptxBuffer);

  const explicitUrl = options?.gotenbergUrl?.trim().replace(/\/+$/, "") || null;
  const configuredUrl = explicitUrl ?? resolveGotenbergUrl();

  if (configuredUrl) {
    try {
      return await withGotenbergSlot(() =>
        convertViaGotenberg(
          pptxBuffer,
          configuredUrl,
          options?.timeoutMs ?? GOTENBERG_TIMEOUT_MS
        )
      );
    } catch (error) {
      const canFallbackToLocal =
        !explicitUrl &&
        error instanceof PptxConversionError &&
        error.code === "CONVERTER_UNAVAILABLE";

      if (canFallbackToLocal) {
        console.warn(
          `[pptx-converter] Gotenberg unreachable at ${configuredUrl}; falling back to built-in soffice.`
        );
        return convertViaLocalLibreOffice(
          pptxBuffer,
          options?.timeoutMs ?? LOCAL_SOFFICE_TIMEOUT_MS
        );
      }

      throw error;
    }
  }

  return convertViaLocalLibreOffice(
    pptxBuffer,
    options?.timeoutMs ?? LOCAL_SOFFICE_TIMEOUT_MS
  );
}
