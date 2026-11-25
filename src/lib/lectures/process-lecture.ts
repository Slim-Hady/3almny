import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { SlideCategory } from "@/generated/prisma/client";
import { runSlideVisionOcr } from "@/lib/ai/ocr-slide";
import { prisma } from "@/lib/db";
import {
  extractPdfPagesLocally,
  PdfExtractionError,
  renderPdfSlideBatchToPng,
  type LocalExtractedSlide,
} from "@/lib/lectures/pdf-extractor";
import {
  buildSlideImageKey,
  getBufferFromR2,
  uploadBufferToR2,
} from "@/lib/storage/r2";

const SLIDE_BATCH_SIZE = 20;
const MAX_OCR_CONCURRENCY = 3;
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

/**
 * Two-stage lecture slide extraction & selective Vision OCR pipeline.
 * Designed to run safely in the background (via Next.js `after()`) or directly
 * in integration tests, with progressive DB updates and fault isolation.
 */
export async function processLecturePipeline(
  lectureId: string,
  initialPdfBuffer?: Buffer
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

    const pdfBuffer =
      initialPdfBuffer ?? (await getBufferFromR2(lecture.r2PdfKey));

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

      // 3. Run Vision OCR ONLY on slides matching the 2-signal trigger (max 3 concurrent)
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

      await runWithConcurrency(
        slidesNeedingOcr,
        MAX_OCR_CONCURRENCY,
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
            if (!current) return;

            const mergedText =
              ocrResult.data.raw_text.trim().length >= current.rawText.length
                ? ocrResult.data.raw_text.trim()
                : current.rawText;

            recordsBySlide.set(slide.slideNumber, {
              ...current,
              rawText: mergedText,
              slideCategory: ocrResult.data.slide_category,
              isBlank: ocrResult.data.is_blank,
              ocrUsed: true,
              equationsLatex: ocrResult.data.equations_latex,
              tablesMarkdown: ocrResult.data.tables_markdown,
              diagramDescription: ocrResult.data.diagram_description,
            });
          }
        }
      );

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
      error instanceof PdfExtractionError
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
