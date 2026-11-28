import { after, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import {
  BadRequestError,
  NotFoundError,
  ValidationError,
  withErrorHandler,
} from "@/lib/errors";
import { processLecturePipeline } from "@/lib/lectures/process-lecture";
import { serializeLectureSummary } from "@/lib/lectures/types";
import {
  detectLectureFileFormat,
  getMaxLectureFileSize,
  hasValidLectureMagicBytes,
  validatePptxZipBuffer,
} from "@/lib/lectures/validation";
import {
  assertR2Configured,
  buildLecturePrefix,
  buildLectureSourcePptxKey,
  deleteR2Prefix,
  getBufferFromR2,
  headR2Object,
} from "@/lib/storage/r2";

export const runtime = "nodejs";

interface CompleteRouteContext {
  params: Promise<{ id: string }>;
}

export const POST = withErrorHandler<Request, CompleteRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    assertR2Configured();

    const { id } = await context.params;
    const lecture = await prisma.lecture.findFirst({
      where: {
        id,
        userId: user.userId,
      },
    });

    if (!lecture) {
      throw new NotFoundError("Lecture not found.");
    }

    const format = detectLectureFileFormat(lecture.originalFileName) ?? "pdf";
    const sourceKey =
      format === "pptx"
        ? buildLectureSourcePptxKey(user.userId, lecture.id)
        : lecture.r2PdfKey;
    const { bytes: maxBytes, mb: maxMb } = getMaxLectureFileSize(format);

    const head = await headR2Object(sourceKey);
    if (!head.exists) {
      await prisma.lecture.update({
        where: { id: lecture.id },
        data: {
          uploadStatus: "failed",
          processingStatus: "failed",
          errorMessage:
            "Upload to Cloudflare R2 did not complete. Please try again.",
        },
      });
      throw new BadRequestError(
        "The uploaded lecture file could not be found in storage. Please upload again.",
        "UPLOAD_INCOMPLETE"
      );
    }

    if (head.contentLength <= 0 || head.contentLength > maxBytes) {
      await deleteR2Prefix(buildLecturePrefix(user.userId, lecture.id));
      await prisma.lecture.update({
        where: { id: lecture.id },
        data: {
          uploadStatus: "failed",
          processingStatus: "failed",
          errorMessage: `Uploaded ${format.toUpperCase()} exceeds the ${maxMb} MB limit.`,
        },
      });
      throw new ValidationError(
        `Uploaded ${format.toUpperCase()} must be between 1 byte and ${maxMb} MB.`
      );
    }

    // Verify file signature (and ZIP/OOXML integrity for .pptx)
    let prefetchedPptxBuffer: Buffer | undefined;
    if (format === "pptx") {
      const pptxBuffer = await getBufferFromR2(sourceKey);
      try {
        validatePptxZipBuffer(pptxBuffer);
      } catch (err) {
        await deleteR2Prefix(buildLecturePrefix(user.userId, lecture.id));
        const message =
          err instanceof ValidationError
            ? err.message
            : "This file is not a valid PowerPoint (.pptx) presentation.";
        await prisma.lecture.update({
          where: { id: lecture.id },
          data: {
            uploadStatus: "failed",
            processingStatus: "failed",
            errorMessage: message,
          },
        });
        throw new ValidationError(message);
      }
      prefetchedPptxBuffer = pptxBuffer;
    } else {
      const headerBytes = await getBufferFromR2(sourceKey, "bytes=0-31");
      if (!hasValidLectureMagicBytes("pdf", headerBytes)) {
        await deleteR2Prefix(buildLecturePrefix(user.userId, lecture.id));
        await prisma.lecture.update({
          where: { id: lecture.id },
          data: {
            uploadStatus: "failed",
            processingStatus: "failed",
            errorMessage:
              "This file is not a valid PDF document (missing %PDF- signature).",
          },
        });
        throw new ValidationError(
          "This file is not a valid PDF document (missing %PDF- signature)."
        );
      }
    }

    const updated = await prisma.lecture.update({
      where: { id: lecture.id },
      data: {
        fileSizeBytes: head.contentLength,
        uploadStatus: "uploaded",
        processingStatus: "extracting",
        errorMessage: null,
      },
    });

    after(async () => {
      await processLecturePipeline(
        updated.id,
        prefetchedPptxBuffer
          ? { buffer: prefetchedPptxBuffer, format: "pptx" }
          : undefined
      );
    });

    return NextResponse.json(
      { lecture: serializeLectureSummary(updated) },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  },
  {
    route: "lectures/complete",
    fallbackMessage: "Unable to verify your uploaded lecture file right now.",
  }
);
