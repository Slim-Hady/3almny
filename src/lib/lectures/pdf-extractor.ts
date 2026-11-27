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
  vectorDrawOps: number;
  formXObjectCount: number;
  hasScatteredDiagramText: boolean;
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

/**
 * Detects diagram/architecture/flowchart labels that PDF text extraction reads as
 * scattered words across multiple (x, y) positions rather than normal left-aligned
 * paragraph prose.
 */
export function detectScatteredDiagramText(
  items: Array<Record<string, unknown>>
): boolean {
  const shortFragments: Array<{ x: number; y: number; text: string }> = [];

  for (const item of items) {
    const raw = typeof item.str === "string" ? item.str.trim() : "";
    if (!raw || raw.length > 36) continue;
    // Skip pure page numbers or single punctuation symbols
    if (/^(\d{1,3}|[•·\-–—|,.:;()[\]{}])$/.test(raw)) continue;

    const transform = Array.isArray(item.transform) ? item.transform : null;
    if (
      !transform ||
      typeof transform[4] !== "number" ||
      typeof transform[5] !== "number"
    ) {
      continue;
    }

    const words = raw.split(/\s+/).filter(Boolean);
    if (words.length <= 5) {
      shortFragments.push({
        x: Math.round(transform[4]),
        y: Math.round(transform[5]),
        text: raw,
      });
    }
  }

  if (shortFragments.length < 5) {
    return false;
  }

  // Group into distinct horizontal columns (~55pt wide) and check multi-column spread
  const xBuckets = new Set<number>();
  const rowColumns = new Map<number, Set<number>>();

  for (const frag of shortFragments) {
    const xBucket = Math.round(frag.x / 55);
    const yBucket = Math.round(frag.y / 22);
    xBuckets.add(xBucket);
    const cols = rowColumns.get(yBucket) ?? new Set<number>();
    cols.add(xBucket);
    rowColumns.set(yBucket, cols);
  }

  // Classic block diagram / layered chart / protocol packet signature:
  // Either >= 2 rows each spanning >= 3 horizontal columns, OR >= 7 short labels
  // scattered across >= 4 distinct X columns.
  let multiColumnRows = 0;
  for (const cols of rowColumns.values()) {
    if (cols.size >= 3) {
      multiColumnRows++;
    }
  }

  return (
    multiColumnRows >= 2 ||
    (xBuckets.size >= 4 && shortFragments.length >= 7)
  );
}

const LOGISTICS_ADMIN_BODY_PATTERNS = [
  /\boffice\s+hours\b/i,
  /\bgrading\s+(policy|breakdown|scale|rubric|weights?|distribution)\b/i,
  /\battendance\s+policy\b/i,
  /\bacademic\s+integrity\b/i,
  /\bplagiarism\s+policy\b/i,
  /\bmidterm\s+(date|schedule|exam\s+date)\b/i,
  /\bfinal\s+exam\s+(date|schedule)\b/i,
  /\bta\s+office\b/i,
  /\bhomework\s+submission\b/i,
  /\blate\s+(submission\s+)?policy\b/i,
  /\bcourse\s+logistics\b/i,
  /\badministrative\s+announcements?\b/i,
];

const LOGISTICS_EXACT_CLOSING_PATTERN =
  /^\s*(thank\s+you|thanks\s+for\s+(listening|watching|your\s+attention)|any\s+questions\??|questions\s*\??|q\s*&\s*a|end\s+of\s+lecture)\s*[!.?]*\s*$/i;

const LOGISTICS_HEADING_ONLY_PATTERNS = [
  /^\s*(references|bibliography|further\s+reading|works\s+cited)\s*:?\s*$/i,
  /^\s*(course\s+syllabus|syllabus|grading\s+policy|course\s+policies|course\s+administration|administrative\s+info)\s*:?\s*$/i,
];

const EMAIL_OR_COURSE_ADMIN_PATTERN =
  /\b([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|instructor:|lecturer:|professor:|dr\.|prof\.|semester|fall\s+20\d\d|spring\s+20\d\d|winter\s+20\d\d|summer\s+20\d\d)\b/gi;

/**
 * Local zero-cost heuristic classifier for slides.
 * Strictly reserves `logistics` for pure administrative/cover/closing slides.
 * Intro, motivation, architecture overview, learning-objective, and technical
 * slides with bottom citation footers are ALWAYS kept as `study_content`.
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

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] ?? "";
  const secondLine = lines[1] ?? "";

  // Cover slide (Slide 1) ONLY when short and containing title + instructor/date/email metadata
  if (params.slideNumber === 1 && text.length < 320 && lines.length <= 6) {
    const adminMatches = text.match(EMAIL_OR_COURSE_ADMIN_PATTERN) ?? [];
    if (adminMatches.length >= 1) {
      return "logistics";
    }
  }

  // Last slide ONLY when it is a pure short "Thank you / Questions?" closing slide
  if (
    params.slideNumber === params.totalSlides &&
    text.length < 140 &&
    lines.length <= 3 &&
    /(thank\s+you|questions\??|q\s*&\s*a|see\s+you\s+next|end\s+of\s+lecture)/i.test(
      text
    )
  ) {
    return "logistics";
  }

  // Pure standalone closing slide anywhere in deck
  if (text.length < 100 && LOGISTICS_EXACT_CLOSING_PATTERN.test(text)) {
    return "logistics";
  }

  // If slide contains an embedded diagram/figure/drawing, NEVER drop it locally —
  // keep as study_content and let Vision OCR inspect it visually.
  if (params.hasEmbeddedVisual) {
    return "study_content";
  }

  // Pure References/Bibliography or Course Policy slide whose HEADING (first 1-2 lines)
  // explicitly declares it — never trigger on a "References:" footer at the bottom!
  for (const headingPattern of LOGISTICS_HEADING_ONLY_PATTERNS) {
    if (headingPattern.test(firstLine) || headingPattern.test(secondLine)) {
      return "logistics";
    }
  }

  // Require strong admin-policy signals (never "roadmap", "overview", "outline", or "intro")
  let adminSignalCount = 0;
  for (const pattern of LOGISTICS_ADMIN_BODY_PATTERNS) {
    if (pattern.test(text)) {
      adminSignalCount++;
    }
  }

  if (adminSignalCount >= 2) {
    return "logistics";
  }

  if (adminSignalCount === 1 && text.length < 480) {
    return "logistics";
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

    const rawPages: RawPageInspection[] = [];
    const imageFrequency = new Map<string, number>();

    for (let pageNumber = 1; pageNumber <= totalSlides; pageNumber++) {
      const page = await pdfDocument.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const textItems = textContent.items as Array<Record<string, unknown>>;
        const rawText = normalizeSlideText(textItems);
        const hasScatteredDiagramText = detectScatteredDiagramText(textItems);

        const opList = await page.getOperatorList();
        const pageImageKeys = new Set<string>();
        let hasInlineOrMaskVisual = false;
        let vectorDrawOps = 0;
        let formXObjectCount = 0;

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
            fnId === pdfjs.OPS.paintInlineImageXObjectGroup ||
            fnId === pdfjs.OPS.shadingFill
          ) {
            hasInlineOrMaskVisual = true;
          } else if (fnId === pdfjs.OPS.paintFormXObjectBegin) {
            formXObjectCount++;
          } else if (
            fnId === pdfjs.OPS.stroke ||
            fnId === pdfjs.OPS.closeStroke ||
            fnId === pdfjs.OPS.fill ||
            fnId === pdfjs.OPS.eoFill ||
            fnId === pdfjs.OPS.fillStroke ||
            fnId === pdfjs.OPS.eoFillStroke ||
            fnId === pdfjs.OPS.constructPath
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
          formXObjectCount,
          hasScatteredDiagramText,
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

    // Compute template-chrome vector baseline (25th percentile) so header/footer
    // bars repeating on every slide don't confuse diagram detection, while real
    // vector diagrams (even compact 6-shape PowerPoint/TikZ charts) are caught.
    const sortedVectorCounts = rawPages
      .map((p) => p.vectorDrawOps)
      .sort((a, b) => a - b);
    const vectorChromeBaseline =
      sortedVectorCounts.length >= 4
        ? sortedVectorCounts[Math.floor(sortedVectorCounts.length * 0.25)]
        : 0;

    const sortedFormCounts = rawPages
      .map((p) => p.formXObjectCount)
      .sort((a, b) => a - b);
    const formChromeBaseline =
      sortedFormCounts.length >= 4
        ? sortedFormCounts[Math.floor(sortedFormCounts.length * 0.25)]
        : 0;

    const slides: LocalExtractedSlide[] = [];
    for (let index = 0; index < rawPages.length; index++) {
      const page = rawPages[index];
      const prevPage = index > 0 ? rawPages[index - 1] : null;

      const meaningfulImages = page.imageFingerprints.filter(
        (key) => !repeatedLogoKeys.has(key)
      );
      const extraVectorOps = Math.max(0, page.vectorDrawOps - vectorChromeBaseline);
      const extraFormObjects = Math.max(0, page.formXObjectCount - formChromeBaseline);
      const hasVectorDiagram =
        extraVectorOps >= 8 ||
        page.vectorDrawOps >= 18 ||
        extraFormObjects >= 1;
      const hasEmbeddedVisual =
        meaningfulImages.length > 0 ||
        page.hasInlineOrMaskVisual ||
        hasVectorDiagram ||
        page.hasScatteredDiagramText;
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

      // Run Vision OCR on EVERY non-blank slide (in 4-slide OpenCode Go batches)
      // so zero vector diagrams, drawings with embedded text, equations, or
      // study-vs-admin distinctions are ever missed.
      const needsVisionOcr = !isBlank;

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
