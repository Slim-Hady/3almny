import crypto from "node:crypto";
import { after, NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { processLecturePipeline } from "@/lib/lectures/process-lecture";
import { serializeLectureSummary } from "@/lib/lectures/types";
import {
  assertValidPdfUpload,
  deriveLectureTitle,
  sanitizeFileName,
} from "@/lib/lectures/validation";
import {
  assertR2Configured,
  buildLecturePdfKey,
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
        "Upload must be sent as multipart/form-data with a PDF file."
      );
    }

    const formData = await request.formData();
    const rawFile = formData.get("file");

    if (!(rawFile instanceof File)) {
      throw new ValidationError("Please attach a .pdf lecture file.", {
        file: ["No PDF file was received in the upload request."],
      });
    }

    const originalFileName = sanitizeFileName(rawFile.name);
    const customTitleRaw = formData.get("title");
    const title =
      typeof customTitleRaw === "string" && customTitleRaw.trim().length > 0
        ? customTitleRaw.trim().slice(0, 120)
        : deriveLectureTitle(originalFileName);

    // Pre-check metadata before buffering bytes
    assertValidPdfUpload({
      fileName: originalFileName,
      mimeType: rawFile.type,
      fileSizeBytes: rawFile.size,
    });

    const arrayBuffer = await rawFile.arrayBuffer();
    const pdfBuffer = Buffer.from(arrayBuffer);

    // Strict server-side size + %PDF- magic-bytes guard before sending to R2
    assertValidPdfUpload({
      fileName: originalFileName,
      mimeType: rawFile.type,
      fileSizeBytes: pdfBuffer.byteLength,
      headerBytes: pdfBuffer.subarray(0, 32),
    });

    const lectureId = `lec_${crypto.randomBytes(12).toString("hex")}`;
    const r2PdfKey = buildLecturePdfKey(user.userId, lectureId);

    // Stage 1: Upload raw PDF to Cloudflare R2
    await uploadBufferToR2(r2PdfKey, pdfBuffer, "application/pdf");

    // Persist lecture record transitioning directly to Stage 2 ("extracting")
    const lecture = await prisma.lecture.create({
      data: {
        id: lectureId,
        userId: user.userId,
        title,
        originalFileName,
        fileSizeBytes: pdfBuffer.byteLength,
        r2PdfKey,
        uploadStatus: "uploaded",
        processingStatus: "extracting",
      },
    });

    // Stage 2: Extract slides, upload slide PNGs to R2, and run selective Vision OCR
    after(async () => {
      await processLecturePipeline(lecture.id, pdfBuffer);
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
    fallbackMessage: "Unable to upload this PDF right now. Please try again.",
  }
);
