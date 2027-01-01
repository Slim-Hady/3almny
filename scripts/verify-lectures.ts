import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import "dotenv/config";
import { prisma } from "../src/lib/db";
import {
  extractPdfPagesLocally,
  PdfExtractionError,
  renderPdfSlideBatchToPng,
} from "../src/lib/lectures/pdf-extractor";
import {
  assertValidPdfUpload,
  hasPdfMagicBytes,
  MAX_PDF_SIZE_BYTES,
} from "../src/lib/lectures/validation";

/**
 * Builds a minimal valid multi-page PDF with Helvetica text streams so
 * pdfjs-dist and pdftoppm can parse and rasterize it reliably with zero external deps.
 */
function buildTestPdf(pagesText: string[]): Buffer {
  const objects: string[] = [];

  const catalogId = 1;
  const pagesId = 2;
  const fontId = 3;
  const pageIds: number[] = [];

  let nextId = 4;
  const pageEntries: Array<{ pageId: number; contentId: number; text: string }> = [];
  for (const text of pagesText) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageIds.push(pageId);
    pageEntries.push({ pageId, contentId, text });
  }

  objects[catalogId] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  objects[fontId] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`;

  for (const entry of pageEntries) {
    const escapedLines = entry.text.split("\n").map((line) =>
      line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
    );
    const streamCommands = [
      "BT",
      "/F1 16 Tf",
      "50 700 Td",
      ...escapedLines.flatMap((line, i) =>
        i === 0 ? [`(${line}) Tj`] : ["0 -24 Td", `(${line}) Tj`]
      ),
      "ET",
    ].join("\n");

    objects[entry.pageId] =
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${entry.contentId} 0 R >>`;
    objects[entry.contentId] =
      `<< /Length ${Buffer.byteLength(streamCommands, "utf8")} >>\nstream\n${streamCommands}\nendstream`;
  }

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let id = 1; id < nextId; id++) {
    offsets[id] = Buffer.byteLength(pdf, "utf8");
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${nextId}\n`;
  pdf += "0000000000 65535 f \n";
  for (let id = 1; id < nextId; id++) {
    pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${nextId} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}

async function runUnitChecks() {
  console.log("1) Testing PDF validation guards...");
  const samplePdf = buildTestPdf([
    "CS 301 Operating Systems\nProfessor Sarah Lin\nsarah@university.edu\nOffice Hours: Tue 2-4 PM",
    "TCP Congestion Control Algorithm\nSlow Start doubles cwnd every round trip time\nAIMD increases linearly after ssthresh is reached",
    "TCP Congestion Control Algorithm\nSlow Start doubles cwnd every round trip time\nAIMD increases linearly after ssthresh is reached\nFast Recovery halves cwnd on triple duplicate ACK",
  ]);

  assert.equal(hasPdfMagicBytes(samplePdf), true, "Valid PDF must pass magic bytes");
  assert.equal(
    hasPdfMagicBytes(Buffer.from("MZ fake exe disguised as pdf")),
    false,
    "Fake bytes must fail magic bytes"
  );

  assert.throws(
    () =>
      assertValidPdfUpload({
        fileName: "notes.docx",
        mimeType: "application/pdf",
        fileSizeBytes: 1024,
      }),
    /Only \.pdf/
  );

  assert.throws(
    () =>
      assertValidPdfUpload({
        fileName: "huge.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: MAX_PDF_SIZE_BYTES + 1,
      }),
    /20 MB/
  );

  console.log("2) Testing local pdfjs-dist extraction + logistics + incremental reveal...");
  const extracted = await extractPdfPagesLocally(samplePdf);
  assert.equal(extracted.totalSlides, 3, "Should extract 3 slides");
  assert.equal(
    extracted.slides[0].slideCategory,
    "logistics",
    "Slide 1 (cover + instructor email + office hours) must classify as logistics"
  );
  assert.equal(
    extracted.slides[1].slideCategory,
    "study_content",
    "Slide 2 (TCP Congestion Control) must classify as study_content"
  );
  assert.equal(
    extracted.slides[2].isIncrementalReveal,
    true,
    "Slide 3 (>85% overlap with Slide 2) must be flagged as incremental reveal"
  );

  await assert.rejects(
    () => extractPdfPagesLocally(Buffer.from("not a real pdf")),
    (err: unknown) => err instanceof PdfExtractionError && err.code === "CORRUPTED_PDF"
  );

  console.log("3) Testing pdftoppm slide PNG rendering (including non-pooled >16KB buffer)...");
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "3almny-verify-"));
  try {
    // Allocate a dedicated non-pooled ArrayBuffer (> 8KB Buffer slab) to ensure
    // pdfjs-dist worker transfer never detaches the caller's Buffer before fs.writeFile.
    const dedicatedBuffer = Buffer.alloc(Math.max(samplePdf.byteLength, 24 * 1024), 0x20);
    samplePdf.copy(dedicatedBuffer, 0);
    await extractPdfPagesLocally(dedicatedBuffer);
    assert.equal(
      dedicatedBuffer.buffer.detached,
      false,
      "pdfBuffer ArrayBuffer must not be detached after extractPdfPagesLocally"
    );

    const pdfPath = path.join(tmpDir, "sample.pdf");
    await fs.writeFile(pdfPath, dedicatedBuffer);
    const pngs = await renderPdfSlideBatchToPng(pdfPath, 1, 3, tmpDir);
    assert.equal(pngs.size, 3, "pdftoppm should render all 3 pages");
    for (const [pageNum, buf] of pngs.entries()) {
      assert.equal(buf[0], 0x89, `Slide ${pageNum} PNG header byte 0`);
      assert.equal(buf[1], 0x50, `Slide ${pageNum} PNG header byte 1`);
      assert.equal(buf[2], 0x4e, `Slide ${pageNum} PNG header byte 2`);
      assert.equal(buf[3], 0x47, `Slide ${pageNum} PNG header byte 3`);
    }
    console.log("   Rendered 3 crisp PNGs:", Array.from(pngs.entries()).map(([p, b]) => `slide-${p}=${b.byteLength}B`).join(", "));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

async function runApiChecks() {
  const baseUrl = "http://127.0.0.1:3005/api/v1";
  console.log("4) Testing live /api/v1/lectures endpoints against", baseUrl);

  const unauthRes = await fetch(`${baseUrl}/lectures`);
  assert.equal(unauthRes.status, 401, "Unauthenticated GET /api/v1/lectures must return 401");

  const emailA = `qa_upload_a_${Date.now()}@example.com`;
  const emailB = `qa_upload_b_${Date.now()}@example.com`;
  const password = "TestPassword123!";

  const regA = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "QA Upload A", email: emailA, password }),
  });
  assert.equal(regA.status, 201, "User A signup should succeed");
  const cookieA = regA.headers.get("set-cookie")?.split(";")[0] ?? "";
  assert.ok(cookieA.includes("almny_session="), "Session cookie A must be set");

  const regB = await fetch(`${baseUrl}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "QA Upload B", email: emailB, password }),
  });
  assert.equal(regB.status, 201, "User B signup should succeed");
  const cookieB = regB.headers.get("set-cookie")?.split(";")[0] ?? "";

  try {
    const listRes = await fetch(`${baseUrl}/lectures`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(listRes.status, 200, "Authenticated GET /api/v1/lectures must return 200");
    const listBody = (await listRes.json()) as {
      lectures: unknown[];
      storage: { configured: boolean; bucket: string; missingKeys: string[] };
    };
    assert.deepEqual(listBody.lectures, []);
    assert.equal(listBody.storage.bucket, "3almny-lectures");
    console.log("   R2 storage status:", JSON.stringify(listBody.storage));

    // Verify upload returns clean 503 R2_NOT_CONFIGURED when R2 API token keys are absent
    if (!listBody.storage.configured) {
      const form = new FormData();
      form.append(
        "file",
        new Blob([new Uint8Array(buildTestPdf(["Hello"]))], {
          type: "application/pdf",
        }),
        "hello.pdf"
      );
      const uploadRes = await fetch(`${baseUrl}/lectures/upload`, {
        method: "POST",
        headers: { Cookie: cookieA },
        body: form,
      });
      assert.equal(uploadRes.status, 503, "Upload without R2 token keys must return 503");
      const uploadErr = (await uploadRes.json()) as { error: { code: string } };
      assert.equal(uploadErr.error.code, "R2_NOT_CONFIGURED");
    }

    // Create a lecture record for User A directly to test detail, ownership guard, and DELETE cascade
    const userA = await prisma.user.findUniqueOrThrow({ where: { email: emailA } });
    const createdLecture = await prisma.lecture.create({
      data: {
        userId: userA.id,
        title: "CS 301 Operating Systems",
        originalFileName: "cs301_os.pdf",
        fileSizeBytes: 24500,
        r2PdfKey: `users/${userA.id}/lectures/lec_test_1/source.pdf`,
        uploadStatus: "uploaded",
        processingStatus: "ready",
        totalSlides: 2,
        processedSlides: 2,
        skippedLogisticsSlides: 1,
        slides: {
          create: [
            {
              slideNumber: 1,
              rawText: "CS 301 Cover Slide",
              slideCategory: "logistics",
            },
            {
              slideNumber: 2,
              rawText: "Virtual Memory Page Tables",
              slideCategory: "study_content",
            },
          ],
        },
      },
    });

    // Owner can read detail + slides
    const detailA = await fetch(`${baseUrl}/lectures/${createdLecture.id}`, {
      headers: { Cookie: cookieA },
    });
    assert.equal(detailA.status, 200);
    const detailBody = (await detailA.json()) as {
      lecture: { id: string; totalSlides: number };
      slides: Array<{ slideNumber: number }>;
    };
    assert.equal(detailBody.lecture.id, createdLecture.id);
    assert.equal(detailBody.slides.length, 2);

    // User B gets 404 (ownership isolation guard!)
    const detailB = await fetch(`${baseUrl}/lectures/${createdLecture.id}`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(detailB.status, 404, "Other users must get 404 on private lectures");

    // User B cannot delete User A's lecture
    const delB = await fetch(`${baseUrl}/lectures/${createdLecture.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieB },
    });
    assert.equal(delB.status, 404, "Other users must not delete another user's lecture");

    // User A can delete their lecture (cascades slides)
    const delA = await fetch(`${baseUrl}/lectures/${createdLecture.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieA },
    });
    assert.equal(delA.status, 200);

    const remainingSlides = await prisma.slide.count({
      where: { lectureId: createdLecture.id },
    });
    assert.equal(remainingSlides, 0, "Slides must cascade delete with Lecture");
    console.log("   Ownership isolation & cascade delete verified!");
  } finally {
    await prisma.user.deleteMany({
      where: { email: { in: [emailA, emailB] } },
    });
  }
}

async function main() {
  try {
    await runUnitChecks();
    await runApiChecks();
    console.log("\nALL FR-2 VERIFICATION CHECKS PASSED!");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("VERIFICATION FAILED:", err);
  process.exit(1);
});
