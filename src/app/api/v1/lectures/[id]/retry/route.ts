import { after, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import {
  BadRequestError,
  NotFoundError,
  withErrorHandler,
} from "@/lib/errors";
import { processLecturePipeline } from "@/lib/lectures/process-lecture";
import { serializeLectureSummary } from "@/lib/lectures/types";
import { assertR2Configured } from "@/lib/storage/r2";

export const runtime = "nodejs";

interface RetryRouteContext {
  params: Promise<{ id: string }>;
}

export const POST = withErrorHandler<Request, RetryRouteContext>(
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

    if (lecture.uploadStatus !== "uploaded") {
      throw new BadRequestError(
        "The original lecture file did not finish uploading. Please delete this entry and upload it again.",
        "UPLOAD_NOT_COMPLETE"
      );
    }

    const updated = await prisma.lecture.update({
      where: { id: lecture.id },
      data: {
        processingStatus: "extracting",
        processedSlides: 0,
        skippedLogisticsSlides: 0,
        errorMessage: null,
      },
    });

    after(async () => {
      await processLecturePipeline(updated.id);
    });

    return NextResponse.json(
      { lecture: serializeLectureSummary(updated) },
      {
        status: 202,
        headers: { "Cache-Control": "no-store" },
      }
    );
  },
  {
    route: "lectures/retry",
    fallbackMessage: "Unable to retry slide extraction right now.",
  }
);
