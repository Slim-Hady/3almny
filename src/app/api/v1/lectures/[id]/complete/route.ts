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
  hasPdfMagicBytes,
  MAX_PDF_SIZE_BYTES,
  MAX_PDF_SIZE_MB,
} from "@/lib/lectures/validation";
import {
  assertR2Configured,
  buildLecturePrefix,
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

    const head = await headR2Object(lecture.r2PdfKey);
    if (!head.exists) {
      await prisma.lecture.update({
        where: { id: lecture.id },
        data: {
          uploadStatus: "failed",
          processingStatus: "failed",
          errorMessage: "Upload to Cloudflare R2 did not complete. Please try again.",
        },
      });
      throw new BadRequestError(
        "The uploaded PDF could not be found in storage. Please upload again.",
        "UPLOAD_INCOMPLETE"
      );
    }

    if (head.contentLength <= 0 || head.contentLength > MAX_PDF_SIZE_BYTES) {
      await deleteR2Prefix(buildLecturePrefix(user.userId, lecture.id));
      await prisma.lecture.update({
        where: { id: lecture.id },
        data: {
          uploadStatus: "failed",
          processingStatus: "failed",
          errorMessage: `Uploaded file exceeds the ${MAX_PDF_SIZE_MB} MB limit.`,
        },
      });
      throw new ValidationError(
        `Uploaded file must be between 1 byte and ${MAX_PDF_SIZE_MB} MB.`
      );
    }

    // Verify %PDF- magic bytes from the first 32 bytes stored in R2
    const headerBytes = await getBufferFromR2(lecture.r2PdfKey, "bytes=0-31");
    if (!hasPdfMagicBytes(headerBytes)) {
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
      await processLecturePipeline(updated.id);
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
    fallbackMessage: "Unable to verify your uploaded PDF right now.",
  }
);
