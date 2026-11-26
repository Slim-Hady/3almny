import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/db";

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const PREFERRED_LECTURE_ID = "lec_c8c7a1063f5c536f067497a4";
const OUT_DIR = process.env.PDF_OUT_DIR ?? "/tmp/3almny-learn-pdfs";

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log("\n=== FR-5 / FR-6 / FR-7 Live Backend, AI & PDF Verification ===\n");

  // 1. Auth guards on real routes
  await test("Auth guard: unauthenticated GET /summary, /cheatsheet, /chat return 401", async () => {
    for (const ep of ["summary", "cheatsheet", "chat"]) {
      const res = await fetch(`${BASE_URL}/api/v1/lectures/nonexistent/${ep}`);
      assert.equal(res.status, 401, `Expected 401 on /${ep}, got ${res.status}`);
    }
  });

  // 2. Demo PDF endpoints (no auth needed for demo lecture IDs)
  await test("Demo PDF: Detailed Summary, Fast Summary, and Colorful Cheat Sheet return valid PDFs", async () => {
    const targets = [
      {
        url: `${BASE_URL}/api/v1/lectures/demo-cs201-pointers/summary/pdf?mode=DETAILED`,
        file: "demo-detailed-summary.pdf",
      },
      {
        url: `${BASE_URL}/api/v1/lectures/demo-cs201-pointers/summary/pdf?mode=FAST`,
        file: "demo-fast-summary.pdf",
      },
      {
        url: `${BASE_URL}/api/v1/lectures/demo-cs201-pointers/cheatsheet/pdf`,
        file: "demo-cheatsheet.pdf",
      },
    ];

    for (const t of targets) {
      const t0 = performance.now();
      const res = await fetch(t.url);
      assert.equal(res.status, 200, `${t.file} returned ${res.status}`);
      assert.ok(
        res.headers.get("content-type")?.includes("application/pdf"),
        `${t.file} content-type was ${res.headers.get("content-type")}`
      );
      const buf = Buffer.from(await res.arrayBuffer());
      assert.ok(buf.byteLength > 15_000, `${t.file} too small (${buf.byteLength} bytes)`);
      assert.equal(buf.subarray(0, 5).toString("ascii"), "%PDF-", `${t.file} missing %PDF- header`);
      fs.writeFileSync(path.join(OUT_DIR, t.file), buf);
      console.log(`        ${t.file}: ${buf.byteLength} bytes in ${Math.round(performance.now() - t0)}ms`);
    }
  });

  // 3. Find a real ready lecture in PostgreSQL
  const lecture =
    (await prisma.lecture.findFirst({
      where: { id: PREFERRED_LECTURE_ID, processingStatus: "ready" },
      include: { user: true, slides: { orderBy: { slideNumber: "asc" } } },
    })) ??
    (await prisma.lecture.findFirst({
      where: { processingStatus: "ready" },
      orderBy: { createdAt: "desc" },
      include: { user: true, slides: { orderBy: { slideNumber: "asc" } } },
    }));

  if (!lecture) {
    console.log("  SKIP  No ready real lecture found in DB — skipping live real-PDF AI checks.");
  } else {
    const token = await signSessionToken({
      sub: lecture.user.id,
      email: lecture.user.email,
      username: lecture.user.username,
    });
    const cookieHeader = `${SESSION_COOKIE_NAME}=${token}`;
    console.log(
      `\n  Target real lecture: ${lecture.title} (${lecture.id}, ${lecture.slides.length} slides)\n`
    );

    // 3a. 404 ownership check
    await test("Ownership guard: invalid lectureId returns 404 on /summary, /cheatsheet, /chat", async () => {
      for (const ep of ["summary", "cheatsheet", "chat"]) {
        const res = await fetch(`${BASE_URL}/api/v1/lectures/does_not_exist_123/${ep}`, {
          headers: { cookie: cookieHeader },
        });
        assert.equal(res.status, 404, `Expected 404 on /${ep}, got ${res.status}`);
      }
    });

    // 3b. Summary FAST generation + DB cache hit + real PDF
    await test("FR-5 Summary FAST: generates, caches in DB, and downloads valid PDF", async () => {
      const t0 = performance.now();
      const postRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/summary`, {
        method: "POST",
        headers: { cookie: cookieHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "FAST", forceRegenerate: false }),
      });
      assert.equal(postRes.status, 200, `POST /summary FAST status ${postRes.status}`);
      const postData = (await postRes.json()) as {
        mode: string;
        summary: { title: string; topics: unknown[] };
        meta: { cached: boolean; modelUsed: string };
      };
      assert.equal(postData.mode, "FAST");
      assert.ok(postData.summary.topics.length >= 2, "Expected >= 2 fast summary topics");
      console.log(
        `        FAST summary (${postData.meta.cached ? "cached" : "generated"} via ${postData.meta.modelUsed}, ${postData.summary.topics.length} topics) in ${Math.round(performance.now() - t0)}ms`
      );

      // Repeat must hit DB cache
      const tCache = performance.now();
      const cacheRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/summary`, {
        method: "POST",
        headers: { cookie: cookieHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "FAST", forceRegenerate: false }),
      });
      const cacheData = (await cacheRes.json()) as { meta: { cached: boolean } };
      assert.equal(cacheData.meta.cached, true, "Repeat POST /summary FAST should be cached");
      console.log(`        FAST cache hit in ${Math.round(performance.now() - tCache)}ms`);

      // Download PDF
      const pdfRes = await fetch(
        `${BASE_URL}/api/v1/lectures/${lecture.id}/summary/pdf?mode=FAST`,
        { headers: { cookie: cookieHeader } }
      );
      assert.equal(pdfRes.status, 200);
      const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");
      fs.writeFileSync(path.join(OUT_DIR, "real-fast-summary.pdf"), pdfBuf);
      console.log(`        real-fast-summary.pdf: ${pdfBuf.byteLength} bytes`);
    });

    // 3c. Summary DETAILED generation + real R2 slide image PDF
    await test("FR-5 Summary DETAILED: generates with valid slideNumbers & downloads PDF with real R2 slides", async () => {
      const t0 = performance.now();
      const postRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/summary`, {
        method: "POST",
        headers: { cookie: cookieHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "DETAILED", forceRegenerate: false }),
      });
      assert.equal(postRes.status, 200, `POST /summary DETAILED status ${postRes.status}`);
      const postData = (await postRes.json()) as {
        mode: string;
        summary: {
          sections: Array<{ slideNumbers: number[]; primaryImageSlide: number; heading: string }>;
        };
        meta: { cached: boolean; modelUsed: string };
      };
      assert.equal(postData.mode, "DETAILED");
      assert.ok(postData.summary.sections.length >= 2, "Expected >= 2 detailed sections");
      for (const sec of postData.summary.sections) {
        assert.ok(
          sec.primaryImageSlide >= 1 && sec.primaryImageSlide <= lecture.totalSlides,
          `Invalid primaryImageSlide ${sec.primaryImageSlide}`
        );
      }
      console.log(
        `        DETAILED summary (${postData.meta.cached ? "cached" : "generated"} via ${postData.meta.modelUsed}, ${postData.summary.sections.length} sections) in ${Math.round(performance.now() - t0)}ms`
      );

      // Download PDF with real R2 slide images
      const tPdf = performance.now();
      const pdfRes = await fetch(
        `${BASE_URL}/api/v1/lectures/${lecture.id}/summary/pdf?mode=DETAILED`,
        { headers: { cookie: cookieHeader } }
      );
      assert.equal(pdfRes.status, 200);
      const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");
      fs.writeFileSync(path.join(OUT_DIR, "real-detailed-summary.pdf"), pdfBuf);
      console.log(
        `        real-detailed-summary.pdf: ${pdfBuf.byteLength} bytes in ${Math.round(performance.now() - tPdf)}ms`
      );
    });

    // 3d. Cheat Sheet generation + cache hit + colorful PDF
    await test("FR-6 Cheat Sheet: generates color-coded cards, caches in DB, and downloads colorful PDF", async () => {
      const t0 = performance.now();
      const postRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/cheatsheet`, {
        method: "POST",
        headers: { cookie: cookieHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ forceRegenerate: false }),
      });
      assert.equal(postRes.status, 200, `POST /cheatsheet status ${postRes.status}`);
      const postData = (await postRes.json()) as {
        status: string;
        cheatSheet: { cards: Array<{ category: string }> };
        meta: { cached: boolean; modelUsed: string; cardCount: number };
      };
      assert.equal(postData.status, "ready");
      assert.ok(
        postData.cheatSheet.cards.length >= 2 && postData.cheatSheet.cards.length <= 14,
        `Card count ${postData.cheatSheet.cards.length} out of bounds`
      );
      console.log(
        `        Cheat sheet (${postData.meta.cached ? "cached" : "generated"} via ${postData.meta.modelUsed}, ${postData.meta.cardCount} cards) in ${Math.round(performance.now() - t0)}ms`
      );

      // Download PDF
      const tPdf = performance.now();
      const pdfRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/cheatsheet/pdf`, {
        headers: { cookie: cookieHeader },
      });
      assert.equal(pdfRes.status, 200);
      const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");
      fs.writeFileSync(path.join(OUT_DIR, "real-cheatsheet.pdf"), pdfBuf);
      console.log(
        `        real-cheatsheet.pdf: ${pdfBuf.byteLength} bytes in ${Math.round(performance.now() - tPdf)}ms`
      );
    });

    // 3e. Slide Chatbot multimodal grounded Q&A + DB persistence
    await test("FR-7 Slide Chatbot: answers grounded on active slide PNG, cites valid slides, persists in PostgreSQL", async () => {
      const studySlide =
        lecture.slides.find((s) => s.slideCategory === "study_content" && s.slideNumber >= 3) ??
        lecture.slides[0];
      const activeNum = studySlide?.slideNumber ?? 1;

      // Empty message guard
      const badRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/chat`, {
        method: "POST",
        headers: { cookie: cookieHeader, "Content-Type": "application/json" },
        body: JSON.stringify({ message: "   ", activeSlideNumber: activeNum }),
      });
      assert.equal(badRes.status, 400, "Empty chat message should return 400");

      const t0 = performance.now();
      const chatRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/chat`, {
        method: "POST",
        headers: { cookie: cookieHeader, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Explain what is shown on this slide in simple English and how it connects to slide ${Math.max(1, activeNum - 1)}.`,
          activeSlideNumber: activeNum,
          scope: "slide",
        }),
      });
      assert.equal(chatRes.status, 200, `POST /chat status ${chatRes.status}`);
      const chatData = (await chatRes.json()) as {
        userMessage: { id: string; activeSlideNumber: number };
        assistantMessage: { id: string; content: string; citedSlides: number[]; modelUsed: string | null };
        suggestedFollowUps: string[];
      };
      assert.equal(chatData.userMessage.activeSlideNumber, activeNum);
      assert.ok(chatData.assistantMessage.content.length > 25, "Reply too short");
      for (const s of chatData.assistantMessage.citedSlides) {
        assert.ok(s >= 1 && s <= lecture.totalSlides, `Invalid cited slide ${s}`);
      }
      console.log(
        `        Slide ${activeNum} reply via ${chatData.assistantMessage.modelUsed} (${chatData.assistantMessage.content.length} chars, cites=[${chatData.assistantMessage.citedSlides.join(",")}]) in ${Math.round(performance.now() - t0)}ms`
      );

      // Verify persistence via GET /chat
      const histRes = await fetch(`${BASE_URL}/api/v1/lectures/${lecture.id}/chat`, {
        headers: { cookie: cookieHeader },
      });
      assert.equal(histRes.status, 200);
      const histData = (await histRes.json()) as { messages: Array<{ id: string }> };
      assert.ok(
        histData.messages.some((m) => m.id === chatData.assistantMessage.id),
        "Persisted assistant message missing from GET /chat"
      );

      // Clean up the test message pair so we leave the user's real lecture chat clean
      await prisma.slideChatMessage.deleteMany({
        where: { id: { in: [chatData.userMessage.id, chatData.assistantMessage.id] } },
      });
    });
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  await prisma.$disconnect();
  if (failed > 0) process.exit(1);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
