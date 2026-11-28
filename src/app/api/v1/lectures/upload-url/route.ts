import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import { parseValidatedBody, withErrorHandler } from "@/lib/errors";
import { serializeLectureSummary } from "@/lib/lectures/types";
import {
  deriveLectureTitle,
  detectLectureFileFormat,
  getLectureContentType,
  presignedUploadRequestSchema,
  sanitizeFileName,
} from "@/lib/lectures/validation";
import {
  assertR2Configured,
  buildLecturePdfKey,
  buildLectureSourcePptxKey,
  getSignedR2PutUrl,
} from "@/lib/storage/r2";

export const runtime = "nodejs";

const PRESIGNED_UPLOAD_TTL_SECONDS = 300;

export const POST = withErrorHandler(
  async (request: Request) => {
    const user = await requireAuthenticatedUser(request);
    assertR2Configured();

    const input = await parseValidatedBody(
      request,
      presignedUploadRequestSchema
    );

    const originalFileName = sanitizeFileName(input.fileName);
    const format = detectLectureFileFormat(originalFileName) ?? "pdf";
    const title = input.title ?? deriveLectureTitle(originalFileName);
    const lectureId = `lec_${crypto.randomBytes(12).toString("hex")}`;
    const r2PdfKey = buildLecturePdfKey(user.userId, lectureId);
    const uploadKey =
      format === "pptx"
        ? buildLectureSourcePptxKey(user.userId, lectureId)
        : r2PdfKey;

    const uploadUrl = await getSignedR2PutUrl(
      uploadKey,
      getLectureContentType(format),
      input.fileSizeBytes,
      PRESIGNED_UPLOAD_TTL_SECONDS
    );

    const lecture = await prisma.lecture.create({
      data: {
        id: lectureId,
        userId: user.userId,
        title,
        originalFileName,
        fileSizeBytes: input.fileSizeBytes,
        r2PdfKey,
        uploadStatus: "uploading",
        processingStatus: "pending",
      },
    });

    return NextResponse.json(
      {
        lecture: serializeLectureSummary(lecture),
        uploadUrl,
        expiresInSeconds: PRESIGNED_UPLOAD_TTL_SECONDS,
      },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      }
    );
  },
  {
    route: "lectures/upload-url",
    fallbackMessage: "Unable to create a Cloudflare R2 upload URL right now.",
  }
);
