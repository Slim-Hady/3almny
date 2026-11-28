import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { SlideCategory } from "@/generated/prisma/client";
import {
  runSlideBatchVisionOcr,
  runSlideVisionOcr,
  type BatchOcrSlideInput,
  type OcrSlideOutput,
} from "@/lib/ai/ocr-slide";
import { prisma } from "@/lib/db";
import { ValidationError } from "@/lib/errors/app-error";
import {
  extractPdfPagesLocally,
  PdfExtractionError,
  renderPdfSlideBatchToPng,
  type LocalExtractedSlide,
} from "@/lib/lectures/pdf-extractor";
import {
  convertPptxToPdf,
  PptxConversionError,
} from "@/lib/lectures/pptx-converter";
import {
  detectLectureFileFormat,
  PDF_MIME_TYPE,
  type LectureFileFormat,
} from "@/lib/lectures/validation";
import {
  buildLectureSourcePptxKey,
  buildSlideImageKey,
  getBufferFromR2,
  headR2Object,
  uploadBufferToR2,
} from "@/lib/storage/r2";

const SLIDE_BATCH_SIZE = 20;
const OCR_SLIDES_PER_BATCH = 4;
const MAX_OCR_BATCH_CONCURRENCY = 3;
const MAX_OCR_FALLBACK_CONCURRENCY = 2;
const MAX_R2_UPLOAD_CONCURRENCY = 5;

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let nextIndex = 0;
  const workerCount = Math.min(limit, items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const currentIndex = nextIndex++;
        await worker(items[currentIndex]);
      }
    })
  );
}

interface ProcessedSlideRecord {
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
  r2ImageKey: string | null;
}

function applyOcrOutputToRecord(
  current: ProcessedSlideRecord,
  data: OcrSlideOutput
): ProcessedSlideRecord {
  const ocrText = data.raw_text.trim();
  const diagramDesc = data.diagram_description.trim();
  const hasDiagram =
    Boolean(data.has_diagram) || diagramDesc.length > 0 || current.hasEmbeddedVisual;

  // When a slide contains a diagram, Vision OCR intentionally separates scattered
  // diagram labels into `diagram_description` instead of leaving jumbled words in
  // `raw_text`, so trust the clean OCR text whenever it is non-empty.
  const mergedText =
    ocrText.length > 0 &&
    (hasDiagram || ocrText.length >= Math.floor(current.rawText.length * 0.6))
      ? ocrText
      : current.rawText;

  return {
    ...current,
    rawText: mergedText,
    slideCategory: data.slide_category,
    isBlank: data.is_blank,
    hasEmbeddedVisual: hasDiagram,
    ocrUsed: true,
    equationsLatex: data.equations_latex,
    tablesMarkdown: data.tables_markdown,
    diagramDescription: diagramDesc,
  };
}

export type InitialLectureSource =
  | Buffer
  | {
      buffer: Buffer;
      format: LectureFileFormat;
    };

/**
 * Two-stage lecture slide extraction & selective Vision OCR pipeline.
 * Supports both `.pdf` and `.pptx` sources (converting `.pptx` -> `.pdf` via
 * Gotenberg before running the standard PDF extraction & rendering flow).
 * Designed to run safely in the background (via Next.js `after()`) or directly
 * in integration tests, with progressive DB updates and fault isolation.
 */
export async function processLecturePipeline(
  lectureId: string,
  initialSource?: InitialLectureSource
): Promise<void> {
  const lecture = await prisma.lecture.findUnique({
    where: { id: lectureId },
  });

  if (!lecture) {
    return;
  }

  let tempDir: string | null = null;

  try {
    await prisma.lecture.update({
      where: { id: lectureId },
      data: {
        processingStatus: "extracting",
        processedSlides: 0,
        skippedLogisticsSlides: 0,
        errorMessage: null,
      },
    });

    const initialBuffer = Buffer.isBuffer(initialSource)
      ? initialSource
      : initialSource?.buffer;
    const detectedFormat: LectureFileFormat = Buffer.isBuffer(initialSource)
      ? (detectLectureFileFormat(lecture.originalFileName) ?? "pdf")
      : (initialSource?.format ??
        detectLectureFileFormat(lecture.originalFileName) ??
        "pdf");

    let pdfBuffer: Buffer;
    if (detectedFormat === "pptx") {
      // On retry, reuse the already-converted source.pdf if it exists in R2
      const existingPdf = await headR2Object(lecture.r2PdfKey);
      if (existingPdf.exists && existingPdf.contentLength > 0) {
        pdfBuffer = await getBufferFromR2(lecture.r2PdfKey);
      } else {
        const sourcePptxKey = buildLectureSourcePptxKey(
          lecture.userId,
          lecture.id
        );
        const pptxBuffer =
          initialBuffer ?? (await getBufferFromR2(sourcePptxKey));
        pdfBuffer = await convertPptxToPdf(pptxBuffer);

        // Guard: if the user deleted this lecture while Gotenberg was converting, stop cleanly
        const stillExistsBeforeUpload = await prisma.lecture.findUnique({
          where: { id: lectureId },
          select: { id: true },
        });
        if (!stillExistsBeforeUpload) {
          return;
        }

        await uploadBufferToR2(lecture.r2PdfKey, pdfBuffer, PDF_MIME_TYPE);
      }
    } else {
      pdfBuffer = initialBuffer ?? (await getBufferFromR2(lecture.r2PdfKey));
    }

    const extracted = await extractPdfPagesLocally(pdfBuffer);

    await prisma.lecture.update({
      where: { id: lectureId },
      data: {
        totalSlides: extracted.totalSlides,
        processedSlides: 0,
      },
    });

    // Clear stale slides if this is a retry run
    await prisma.slide.deleteMany({
      where: { lectureId },
    });

    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "3almny-pdf-"));
    const tempPdfPath = path.join(tempDir, "source.pdf");
    await fs.writeFile(tempPdfPath, pdfBuffer);

    let processedCount = 0;
    let skippedLogisticsCount = 0;

    for (
      let batchStart = 0;
      batchStart < extracted.slides.length;
      batchStart += SLIDE_BATCH_SIZE
    ) {
      const batchSlides = extracted.slides.slice(
        batchStart,
        batchStart + SLIDE_BATCH_SIZE
      );
      const firstPage = batchSlides[0].slideNumber;
      const lastPage = batchSlides[batchSlides.length - 1].slideNumber;

      // 1. Render PNGs for this 20-page batch using pdftoppm
      const renderedPngs = await renderPdfSlideBatchToPng(
        tempPdfPath,
        firstPage,
        lastPage,
        tempDir
      );

      // 2. Upload rendered slide PNGs to Cloudflare R2 (bounded concurrency)
      const slideImageKeys = new Map<number, string>();
      const pngEntries = Array.from(renderedPngs.entries());
      await runWithConcurrency(
        pngEntries,
        MAX_R2_UPLOAD_CONCURRENCY,
        async ([slideNumber, pngBuffer]) => {
          const r2Key = buildSlideImageKey(
            lecture.userId,
            lecture.id,
            slideNumber
          );
          try {
            await uploadBufferToR2(r2Key, pngBuffer, "image/png");
            slideImageKeys.set(slideNumber, r2Key);
          } catch (error) {
            console.warn(
              `[process-lecture] Failed uploading slide ${slideNumber} PNG to R2:`,
              error instanceof Error ? error.message : error
            );
          }
        }
      );

      // 3. Run Vision OCR in 4-slide batches (4x fewer RPM calls) with single-slide fallback
      const recordsBySlide = new Map<number, ProcessedSlideRecord>();
      const slidesNeedingOcr: LocalExtractedSlide[] = [];

      for (const slide of batchSlides) {
        const pngBuffer = renderedPngs.get(slide.slideNumber);
        const r2ImageKey = slideImageKeys.get(slide.slideNumber) ?? null;

        recordsBySlide.set(slide.slideNumber, {
          slideNumber: slide.slideNumber,
          rawText: slide.rawText,
          slideCategory: slide.slideCategory,
          isBlank: slide.isBlank,
          hasEmbeddedVisual: slide.hasEmbeddedVisual,
          isIncrementalReveal: slide.isIncrementalReveal,
          ocrUsed: false,
          equationsLatex: [],
          tablesMarkdown: [],
          diagramDescription: "",
          r2ImageKey,
        });

        if (slide.needsVisionOcr && pngBuffer) {
          slidesNeedingOcr.push(slide);
        }
      }

      const ocrChunks: LocalExtractedSlide[][] = [];
      for (let i = 0; i < slidesNeedingOcr.length; i += OCR_SLIDES_PER_BATCH) {
        ocrChunks.push(slidesNeedingOcr.slice(i, i + OCR_SLIDES_PER_BATCH));
      }

      const missedSlides: LocalExtractedSlide[] = [];

      await runWithConcurrency(
        ocrChunks,
        MAX_OCR_BATCH_CONCURRENCY,
        async (chunk) => {
          const inputs: BatchOcrSlideInput[] = [];
          for (const slide of chunk) {
            const pngBuffer = renderedPngs.get(slide.slideNumber);
            if (!pngBuffer) continue;
            inputs.push({
              slideNumber: slide.slideNumber,
              localRawText: slide.rawText,
              slidePngBuffer: pngBuffer,
            });
          }

          if (inputs.length === 0) return;

          const batchResult = await runSlideBatchVisionOcr({
            lectureId: lecture.id,
            totalSlides: extracted.totalSlides,
            slides: inputs,
          });

          for (const slide of chunk) {
            const output = batchResult.results.get(slide.slideNumber);
            if (output) {
              const current = recordsBySlide.get(slide.slideNumber);
              if (current) {
                recordsBySlide.set(
                  slide.slideNumber,
                  applyOcrOutputToRecord(current, output)
                );
              }
            } else {
              missedSlides.push(slide);
            }
          }
        }
      );

      // Single-slide fallback ONLY for slides omitted or failed during batching
      if (missedSlides.length > 0) {
        await runWithConcurrency(
          missedSlides,
          MAX_OCR_FALLBACK_CONCURRENCY,
          async (slide) => {
            const pngBuffer = renderedPngs.get(slide.slideNumber);
            if (!pngBuffer) return;

            const ocrResult = await runSlideVisionOcr({
              lectureId: lecture.id,
              slideNumber: slide.slideNumber,
              totalSlides: extracted.totalSlides,
              localRawText: slide.rawText,
              slidePngBuffer: pngBuffer,
            });

            if (ocrResult.ok && ocrResult.data) {
              const current = recordsBySlide.get(slide.slideNumber);
              if (current) {
                recordsBySlide.set(
                  slide.slideNumber,
                  applyOcrOutputToRecord(current, ocrResult.data)
                );
              }
            }
          }
        );
      }

      // 4. Persist batch slides to PostgreSQL & update live progress counter
      const batchRecords = batchSlides
        .map((s) => recordsBySlide.get(s.slideNumber))
        .filter((r): r is ProcessedSlideRecord => Boolean(r));

      await prisma.slide.createMany({
        data: batchRecords.map((record) => ({
          lectureId: lecture.id,
          slideNumber: record.slideNumber,
          rawText: record.rawText,
          slideCategory: record.slideCategory,
          isBlank: record.isBlank,
          hasEmbeddedVisual: record.hasEmbeddedVisual,
          isIncrementalReveal: record.isIncrementalReveal,
          ocrUsed: record.ocrUsed,
          equationsLatex: record.equationsLatex,
          tablesMarkdown: record.tablesMarkdown,
          diagramDescription: record.diagramDescription,
          r2ImageKey: record.r2ImageKey,
        })),
        skipDuplicates: true,
      });

      processedCount += batchRecords.length;
      skippedLogisticsCount += batchRecords.filter(
        (r) => r.slideCategory === "logistics" || r.isBlank
      ).length;

      // Guard: if the user deleted this lecture mid-processing, stop cleanly
      const stillExists = await prisma.lecture.findUnique({
        where: { id: lectureId },
        select: { id: true },
      });
      if (!stillExists) {
        return;
      }

      await prisma.lecture.update({
        where: { id: lectureId },
        data: {
          processedSlides: processedCount,
          skippedLogisticsSlides: skippedLogisticsCount,
        },
      });
    }

    await prisma.lecture.update({
      where: { id: lectureId },
      data: {
        processingStatus: "ready",
        totalSlides: extracted.totalSlides,
        processedSlides: extracted.totalSlides,
        skippedLogisticsSlides: skippedLogisticsCount,
        errorMessage: null,
      },
    });
  } catch (error) {
    const safeMessage =
      error instanceof PdfExtractionError ||
      error instanceof PptxConversionError ||
      error instanceof ValidationError
        ? error.message
        : "Slide extraction failed. Click Retry to process this lecture again.";

    console.error(`[process-lecture] Lecture ${lectureId} failed:`, error);

    await prisma.lecture
      .update({
        where: { id: lectureId },
        data: {
          processingStatus: "failed",
          errorMessage: safeMessage,
        },
      })
      .catch(() => {});
  } finally {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
