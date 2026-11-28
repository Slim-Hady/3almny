import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { processLecturePipeline } from "@/lib/lectures/process-lecture";
import { serializeLectureSummary } from "@/lib/lectures/types";
import {
  assertValidLectureUpload,
  deriveLectureTitle,
  getLectureContentType,
  sanitizeFileName,
} from "@/lib/lectures/validation";
import {
  assertR2Configured,
  buildLecturePdfKey,
  buildLectureSourcePptxKey,
  uploadBufferToR2,
} from "@/lib/storage/r2";

export const runtime = "nodejs";

export const POST = withErrorHandler(
  async (request: Request) => {
    const user = await requireAuthenticatedUser(request);
    assertR2Configured();

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      throw new ValidationError(
        "Upload must be sent as multipart/form-data with a PDF or PowerPoint (.pptx) file."
      );
    }

    const formData = await request.formData();
    const rawFile = formData.get("file");

    if (!(rawFile instanceof File)) {
      throw new ValidationError("Please attach a .pdf or .pptx lecture file.", {
        file: ["No lecture file was received in the upload request."],
      });
    }

    const originalFileName = sanitizeFileName(rawFile.name);
    const customTitleRaw = formData.get("title");
    const title =
      typeof customTitleRaw === "string" && customTitleRaw.trim().length > 0
        ? customTitleRaw.trim().slice(0, 120)
        : deriveLectureTitle(originalFileName);

    // Pre-check metadata before buffering bytes
    assertValidLectureUpload({
      fileName: originalFileName,
      mimeType: rawFile.type,
      fileSizeBytes: rawFile.size,
    });

    const arrayBuffer = await rawFile.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    // Strict server-side size + magic-bytes (+ ZIP/OOXML structure for .pptx) guard
    const format = assertValidLectureUpload({
      fileName: originalFileName,
      mimeType: rawFile.type,
      fileSizeBytes: fileBuffer.byteLength,
      headerBytes: fileBuffer.subarray(0, 32),
      fullBuffer: fileBuffer,
    });

    const lectureId = `lec_${crypto.randomBytes(12).toString("hex")}`;
    const r2PdfKey = buildLecturePdfKey(user.userId, lectureId);
    const uploadKey =
      format === "pptx"
        ? buildLectureSourcePptxKey(user.userId, lectureId)
        : r2PdfKey;

    // Stage 1: Upload raw source file to Cloudflare R2
    // For .pptx, source.pptx is saved immediately so HTTP upload returns fast;
    // Stage 2 converts source.pptx -> source.pdf via Gotenberg before extraction.
    await uploadBufferToR2(
      uploadKey,
      fileBuffer,
      getLectureContentType(format)
    );

    // Persist lecture record transitioning directly to Stage 2 ("extracting")
    const lecture = await prisma.lecture.create({
      data: {
        id: lectureId,
        userId: user.userId,
        title,
        originalFileName,
        fileSizeBytes: fileBuffer.byteLength,
        r2PdfKey,
        uploadStatus: "uploaded",
        processingStatus: "extracting",
      },
    });

    // Stage 2: Convert PPTX -> PDF (if needed), extract slides, upload PNGs, run Vision OCR
    after(async () => {
      await processLecturePipeline(lecture.id, {
        buffer: fileBuffer,
        format,
      });
    });

    return NextResponse.json(
      { lecture: serializeLectureSummary(lecture) },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      }
    );
  },
  {
    route: "lectures/upload",
    fallbackMessage:
      "Unable to upload this lecture file right now. Please try again.",
  }
);
