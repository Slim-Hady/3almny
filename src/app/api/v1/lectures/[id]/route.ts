import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import { NotFoundError, withErrorHandler } from "@/lib/errors";
import {
  serializeLectureSummary,
  serializeSlideDetail,
} from "@/lib/lectures/types";
import { detectLectureFileFormat } from "@/lib/lectures/validation";
import {
  buildLecturePrefix,
  deleteR2Prefix,
  getR2ConfigStatus,
  getSignedR2GetUrl,
} from "@/lib/storage/r2";

export const runtime = "nodejs";

interface LectureRouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withErrorHandler<Request, LectureRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const lecture = await prisma.lecture.findFirst({
      where: {
        id,
        userId: user.userId,
      },
      include: {
        slides: {
          orderBy: { slideNumber: "asc" },
        },
      },
    });

    if (!lecture) {
      throw new NotFoundError("Lecture not found.");
    }

    const r2Ready = getR2ConfigStatus().configured;
    const isPptxSource =
      detectLectureFileFormat(lecture.originalFileName) === "pptx";
    const pdfAvailable =
      lecture.uploadStatus === "uploaded" &&
      (!isPptxSource ||
        lecture.processingStatus === "ready" ||
        lecture.totalSlides > 0);

    const pdfUrl =
      r2Ready && pdfAvailable
        ? await getSignedR2GetUrl(lecture.r2PdfKey, 3600).catch(() => null)
        : null;

    const slides = await Promise.all(
      lecture.slides.map(async (slide) => {
        const imageUrl =
          r2Ready && slide.r2ImageKey
            ? await getSignedR2GetUrl(slide.r2ImageKey, 3600).catch(() => null)
            : null;
        return serializeSlideDetail(slide, imageUrl);
      })
    );

    return NextResponse.json(
      {
        lecture: serializeLectureSummary(lecture),
        pdfUrl,
        slides,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  },
  {
    route: "lectures/detail",
    fallbackMessage: "Unable to load this lecture right now.",
  }
);

export const DELETE = withErrorHandler<Request, LectureRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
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

    const prefix = buildLecturePrefix(user.userId, lecture.id);
    if (getR2ConfigStatus().configured) {
      await deleteR2Prefix(prefix);
    }

    await prisma.lecture.delete({
      where: { id: lecture.id },
    });

    return NextResponse.json(
      { ok: true, id: lecture.id },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  },
  {
    route: "lectures/delete",
    fallbackMessage: "Unable to delete this lecture right now.",
  }
);
