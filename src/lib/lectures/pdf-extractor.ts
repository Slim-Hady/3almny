import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { SlideCategory } from "@/generated/prisma/client";
import { hasPdfMagicBytes } from "@/lib/lectures/validation";

const execFileAsync = promisify(execFile);

export class PdfExtractionError extends Error {
  public readonly code: "PASSWORD_PROTECTED" | "CORRUPTED_PDF" | "EMPTY_PDF";

  constructor(
    code: "PASSWORD_PROTECTED" | "CORRUPTED_PDF" | "EMPTY_PDF",
    message: string
  ) {
    super(message);
    this.name = "PdfExtractionError";
    this.code = code;
  }
}

export interface LocalExtractedSlide {
  slideNumber: number;
  rawText: string;
  slideCategory: SlideCategory;
  isBlank: boolean;
  hasEmbeddedVisual: boolean;
  isIncrementalReveal: boolean;
  needsVisionOcr: boolean;
}

export interface LocalPdfExtractionResult {
  totalSlides: number;
  slides: LocalExtractedSlide[];
}

interface RawPageInspection {
  slideNumber: number;
  rawText: string;
  imageFingerprints: string[];
  hasInlineOrMaskVisual: boolean;
}

let workerConfigured = false;

async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!workerConfigured) {
    const workerPath = path.join(
      process.cwd(),
      "node_modules",
      "pdfjs-dist",
      "legacy",
      "build",
      "pdf.worker.mjs"
    );
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
    workerConfigured = true;
  }
  return pdfjs;
}

function normalizeSlideText(items: Array<Record<string, unknown>>): string {
  const lines: string[] = [];
  let currentLine = "";
  let lastY: number | null = null;

  for (const item of items) {
    const str = typeof item.str === "string" ? item.str : "";
    const hasEOL = Boolean(item.hasEOL);
    const transform = Array.isArray(item.transform) ? item.transform : null;
    const y =
      transform && typeof transform[5] === "number"
        ? Math.round(transform[5])
        : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      currentLine = "";
    }

    if (str) {
      currentLine += currentLine && !currentLine.endsWith(" ") ? ` ${str}` : str;
    }

    if (hasEOL) {
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }
      currentLine = "";
    }

    if (y !== null) {
      lastY = y;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }

  return lines
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tokenizeForOverlap(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06ff\s]+/g, " ")
      .split(/\s+/)
      .filter((token) => token.length >= 2)
  );
}

/**
 * Detects incremental reveal animation slides (e.g. bullet 1, then bullets 1+2,
 * then bullets 1+2+3) where > 85% of the previous slide's tokens appear in the
 * current slide.
 */
function detectIncrementalReveal(prevText: string, currentText: string): boolean {
  if (prevText.length < 25 || currentText.length < 25) {
    return false;
  }

  const prevTokens = tokenizeForOverlap(prevText);
  const currentTokens = tokenizeForOverlap(currentText);
  if (prevTokens.size < 4 || currentTokens.size < 4) {
    return false;
  }

  let shared = 0;
  for (const token of prevTokens) {
    if (currentTokens.has(token)) {
      shared++;
    }
  }

  const overlapRatio = shared / prevTokens.size;
  return overlapRatio > 0.85;
}

const LOGISTICS_STRONG_PATTERNS = [
  /\boffice\s+hours\b/i,
  /\bgrading\s+(policy|breakdown|scale|rubric)\b/i,
  /\bsyllabus\b/i,
  /\battendance\s+policy\b/i,
  /\bacademic\s+integrity\b/i,
  /\bplagiarism\s+policy\b/i,
  /\bmidterm\s+(date|schedule|exam\s+date)\b/i,
  /\bfinal\s+exam\s+(date|schedule)\b/i,
  /\bteaching\s+assistant(s)?\b/i,
  /\bta\s+office\b/i,
  /\bhomework\s+submission\b/i,
  /\blate\s+policy\b/i,
  /\bcourse\s+logistics\b/i,
  /\badministrative\s+announcements?\b/i,
  /^\s*(thank\s+you|thanks\s+for\s+listening|any\s+questions\??|questions\??|q\s*&\s*a)\s*[!.?]*\s*$/i,
  /^\s*(references|bibliography|further\s+reading|works\s+cited)\b/im,
  /^\s*(agenda|today'?s\s+outline|lecture\s+outline|table\s+of\s+contents|roadmap)\b/im,
];

const EMAIL_OR_COURSE_ADMIN_PATTERN =
  /\b([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|instructor:|lecturer:|professor:|dr\.|prof\.|semester|fall\s+20\d\d|spring\s+20\d\d|winter\s+20\d\d|summer\s+20\d\d)\b/gi;

/**
 * Local zero-cost heuristic classifier for pure-text slides.
 * Errs on the side of `study_content` whenever uncertain so real exam material
 * is never accidentally skipped.
 */
export function classifySlideCategoryLocally(params: {
  slideNumber: number;
  totalSlides: number;
  rawText: string;
  hasEmbeddedVisual: boolean;
}): SlideCategory {
  const text = params.rawText.trim();
  if (!text) {
    return "study_content";
  }

  // If slide contains an embedded diagram/figure, keep as study_content unless
  // Vision OCR explicitly classifies it as logistics.
  if (params.hasEmbeddedVisual) {
    return "study_content";
  }

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] ?? "";

  // Cover slide (Slide 1) with short title + instructor/date metadata only
  if (params.slideNumber === 1 && text.length < 360) {
    const adminMatches = text.match(EMAIL_OR_COURSE_ADMIN_PATTERN) ?? [];
    if (adminMatches.length >= 1 || lines.length <= 5) {
      return "logistics";
    }
  }

  // Last slide with short "Thank you / Questions?" message
  if (
    params.slideNumber === params.totalSlides &&
    text.length < 180 &&
    /(thank\s+you|questions\??|q\s*&\s*a|see\s+you\s+next|end\s+of\s+lecture)/i.test(
      text
    )
  ) {
    return "logistics";
  }

  for (const pattern of LOGISTICS_STRONG_PATTERNS) {
    if (pattern.test(text)) {
      // Avoid skipping long technical slides that merely mention "references" at the bottom
      const isShortOrHeading =
        text.length < 650 || pattern.test(firstLine);
      if (isShortOrHeading) {
        return "logistics";
      }
    }
  }

  return "study_content";
}

function isPasswordError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { name?: string; message?: string; code?: number };
  return (
    record.name === "PasswordException" ||
    record.code === 1 ||
    record.code === 2 ||
    (typeof record.message === "string" &&
      /password|encrypted/i.test(record.message))
  );
}

/**
 * Extracts text, embedded visual presence (deduplicating repeated university logos
 * across > 50% of slides), blank detection, incremental reveal detection, and local
 * logistics classification from a PDF buffer.
 */
export async function extractPdfPagesLocally(
  pdfBuffer: Buffer
): Promise<LocalPdfExtractionResult> {
  if (!hasPdfMagicBytes(pdfBuffer)) {
    throw new PdfExtractionError(
      "CORRUPTED_PDF",
      "This file is not a valid PDF document (missing %PDF- signature)."
    );
  }

  const pdfjs = await loadPdfJs();
  // Copy into a standalone Uint8Array because pdfjs-dist transfers (detaches)
  // the backing ArrayBuffer to its worker; keeping pdfBuffer intact for pdftoppm.
  const data = Uint8Array.from(pdfBuffer);

  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  let pdfDocument: Awaited<typeof loadingTask.promise>;
  try {
    pdfDocument = await loadingTask.promise;
  } catch (error) {
    if (isPasswordError(error)) {
      throw new PdfExtractionError(
        "PASSWORD_PROTECTED",
        "This PDF is password-protected. Unlock and re-upload."
      );
    }
    throw new PdfExtractionError(
      "CORRUPTED_PDF",
      "This PDF appears corrupted and could not be read."
    );
  }

  try {
    const totalSlides = pdfDocument.numPages;
    if (!Number.isFinite(totalSlides) || totalSlides <= 0) {
      throw new PdfExtractionError(
        "EMPTY_PDF",
        "This PDF contains 0 pages. Please upload a lecture deck with at least 1 slide."
      );
    }

    const rawPages: Array<
      RawPageInspection & { vectorDrawOps: number }
    > = [];
    const imageFrequency = new Map<string, number>();

    for (let pageNumber = 1; pageNumber <= totalSlides; pageNumber++) {
      const page = await pdfDocument.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const rawText = normalizeSlideText(
          textContent.items as Array<Record<string, unknown>>
        );

        const opList = await page.getOperatorList();
        const pageImageKeys = new Set<string>();
        let hasInlineOrMaskVisual = false;
        let vectorDrawOps = 0;

        for (let i = 0; i < opList.fnArray.length; i++) {
          const fnId = opList.fnArray[i];
          const args = opList.argsArray[i];

          if (
            fnId === pdfjs.OPS.paintImageXObject ||
            fnId === pdfjs.OPS.paintImageXObjectRepeat ||
            fnId === pdfjs.OPS.paintImageMaskXObject ||
            fnId === pdfjs.OPS.paintImageMaskXObjectRepeat
          ) {
            const imgName =
              Array.isArray(args) && typeof args[0] === "string"
                ? args[0]
                : `xobj_${i}`;
            const dims =
              Array.isArray(args) &&
              typeof args[1] === "number" &&
              typeof args[2] === "number"
                ? `${Math.round(args[1])}x${Math.round(args[2])}`
                : "img";
            pageImageKeys.add(`${imgName}:${dims}`);
          } else if (
            fnId === pdfjs.OPS.paintInlineImageXObject ||
            fnId === pdfjs.OPS.paintInlineImageXObjectGroup
          ) {
            hasInlineOrMaskVisual = true;
          } else if (
            fnId === pdfjs.OPS.stroke ||
            fnId === pdfjs.OPS.closeStroke ||
            fnId === pdfjs.OPS.fill ||
            fnId === pdfjs.OPS.eoFill ||
            fnId === pdfjs.OPS.fillStroke ||
            fnId === pdfjs.OPS.eoFillStroke
          ) {
            vectorDrawOps++;
          }
        }

        for (const fingerprint of pageImageKeys) {
          imageFrequency.set(
            fingerprint,
            (imageFrequency.get(fingerprint) ?? 0) + 1
          );
        }

        rawPages.push({
          slideNumber: pageNumber,
          rawText,
          imageFingerprints: Array.from(pageImageKeys),
          hasInlineOrMaskVisual,
          vectorDrawOps,
        });
      } finally {
        page.cleanup();
      }
    }

    // Deduplicate repeated university/template logos appearing on > 50% of slides
    const repeatedLogoKeys = new Set<string>();
    if (totalSlides >= 3) {
      const logoThreshold = totalSlides * 0.5;
      for (const [fingerprint, count] of imageFrequency.entries()) {
        if (count > logoThreshold) {
          repeatedLogoKeys.add(fingerprint);
        }
      }
    }

    const MATH_HINT_REGEX = /[Σ∑∫∂∇∈∀∃≤≥≠≈→←↔∞γπαβλθμσΔ]|(?:\b[A-Za-z]_[A-Za-z0-9]+)/;

    const slides: LocalExtractedSlide[] = [];
    for (let index = 0; index < rawPages.length; index++) {
      const page = rawPages[index];
      const prevPage = index > 0 ? rawPages[index - 1] : null;

      const meaningfulImages = page.imageFingerprints.filter(
        (key) => !repeatedLogoKeys.has(key)
      );
      const hasVectorDiagram = page.vectorDrawOps >= 18;
      const hasEmbeddedVisual =
        meaningfulImages.length > 0 ||
        page.hasInlineOrMaskVisual ||
        hasVectorDiagram;
      const hasMathSymbols = MATH_HINT_REGEX.test(page.rawText);
      const isBlank = page.rawText.length === 0 && !hasEmbeddedVisual;
      const isIncrementalReveal = prevPage
        ? detectIncrementalReveal(prevPage.rawText, page.rawText)
        : false;

      const slideCategory = classifySlideCategoryLocally({
        slideNumber: page.slideNumber,
        totalSlides,
        rawText: page.rawText,
        hasEmbeddedVisual,
      });

      // Trigger Vision extraction on sparse/title-only slides, raster/vector visuals, or math slides
      const needsVisionOcr =
        !isBlank &&
        (page.rawText.length < 80 || hasEmbeddedVisual || hasMathSymbols);

      slides.push({
        slideNumber: page.slideNumber,
        rawText: page.rawText,
        slideCategory,
        isBlank,
        hasEmbeddedVisual,
        isIncrementalReveal,
        needsVisionOcr,
      });
    }

    return { totalSlides, slides };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Renders a batch of PDF pages (`startPage..endPage`, 1-indexed) into crisp PNG
 * buffers using `pdftoppm` (`poppler-utils`). Uses `execFile` (no shell).
 */
export async function renderPdfSlideBatchToPng(
  pdfPath: string,
  startPage: number,
  endPage: number,
  outputDir: string
): Promise<Map<number, Buffer>> {
  const rendered = new Map<number, Buffer>();
  const batchPrefix = path.join(outputDir, `batch_${startPage}_${endPage}`);

  try {
    await execFileAsync(
      "pdftoppm",
      [
        "-png",
        "-r",
        "130",
        "-f",
        String(startPage),
        "-l",
        String(endPage),
        pdfPath,
        batchPrefix,
      ],
      { timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }
    );
  } catch (error) {
    console.warn(
      `[pdf-extractor] pdftoppm failed for pages ${startPage}-${endPage}:`,
      error instanceof Error ? error.message : error
    );
    return rendered;
  }

  const files = await fs.readdir(outputDir);
  const prefixBase = path.basename(batchPrefix) + "-";

  for (const fileName of files) {
    if (!fileName.startsWith(prefixBase) || !fileName.endsWith(".png")) {
      continue;
    }
    const pageToken = fileName.slice(prefixBase.length, -".png".length);
    const pageNumber = Number.parseInt(pageToken, 10);
    if (!Number.isFinite(pageNumber)) continue;

    const fullPath = path.join(outputDir, fileName);
    const pngBuffer = await fs.readFile(fullPath);
    rendered.set(pageNumber, pngBuffer);
    await fs.unlink(fullPath).catch(() => {});
  }

  return rendered;
}
