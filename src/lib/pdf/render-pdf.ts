import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import katex from "katex";
import type { Browser } from "playwright-core";
import { getBufferFromR2, getR2ConfigStatus } from "@/lib/storage/r2";

const CHROMIUM_IDLE_CLOSE_MS = 30_000;

const globalForPdf = globalThis as unknown as {
  pdfBrowserPromise?: Promise<Browser>;
  pdfIdleTimer?: ReturnType<typeof setTimeout>;
  pdfRenderQueue?: Promise<unknown>;
  pdfActiveExports?: number;
  cachedKatexCss?: string;
};

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeLatex(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith("$$") && cleaned.endsWith("$$") && cleaned.length > 4) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith("\\[") &&
    cleaned.endsWith("\\]") &&
    cleaned.length > 4
  ) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith("\\(") &&
    cleaned.endsWith("\\)") &&
    cleaned.length > 4
  ) {
    cleaned = cleaned.slice(2, -2).trim();
  } else if (
    cleaned.startsWith("$") &&
    cleaned.endsWith("$") &&
    cleaned.length > 2
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

export function renderLatexBlockHtml(latex: string): string {
  const normalized = normalizeLatex(latex);
  if (!normalized) return "";
  try {
    const rendered = katex.renderToString(normalized, {
      displayMode: true,
      throwOnError: false,
      strict: false,
      trust: false,
    });
    return `<div class="eq-box">${rendered}</div>`;
  } catch {
    return `<div class="eq-box eq-fallback"><code>${escapeHtml(normalized)}</code></div>`;
  }
}

const INLINE_MATH_PATTERN =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:\\.|[^$\\])+?(?<!\s)\$)/g;

export function renderRichTextHtml(raw: string): string {
  if (!raw) return "";
  const parts: string[] = [];
  let lastIdx = 0;

  for (const match of raw.matchAll(INLINE_MATH_PATTERN)) {
    const idx = match.index ?? 0;
    const token = match[0];
    if (idx > lastIdx) {
      parts.push(formatPlainFragment(raw.slice(lastIdx, idx)));
    }
    const isDisplay = token.startsWith("$$") || token.startsWith("\\[");
    const clean = normalizeLatex(token);
    try {
      const rendered = katex.renderToString(clean, {
        displayMode: isDisplay,
        throwOnError: false,
        strict: false,
        trust: false,
      });
      parts.push(isDisplay ? `<div class="eq-box">${rendered}</div>` : rendered);
    } catch {
      parts.push(`<code>${escapeHtml(clean)}</code>`);
    }
    lastIdx = idx + token.length;
  }

  if (lastIdx < raw.length) {
    parts.push(formatPlainFragment(raw.slice(lastIdx)));
  }

  return parts.join("");
}

function formatPlainFragment(fragment: string): string {
  const escaped = escapeHtml(fragment);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, `<code class="inline-code">$1</code>`);
}

export function getKatexPrintCss(): string {
  if (globalForPdf.cachedKatexCss) {
    return globalForPdf.cachedKatexCss;
  }
  try {
    const cssPath = path.resolve(
      process.cwd(),
      "node_modules/katex/dist/katex.min.css"
    );
    const fontsDir = path
      .resolve(process.cwd(), "node_modules/katex/dist/fonts")
      .replace(/\\/g, "/");
    const rawCss = fs.readFileSync(cssPath, "utf8");
    const rewritten = rawCss.replace(
      /url\(fonts\//g,
      `url(file://${fontsDir}/`
    );
    globalForPdf.cachedKatexCss = rewritten;
    return rewritten;
  } catch {
    return "";
  }
}

export async function loadSlideImageDataUri(
  r2ImageKey: string | null | undefined
): Promise<string | null> {
  if (!r2ImageKey || !getR2ConfigStatus().configured) return null;
  try {
    const buf = await getBufferFromR2(r2ImageKey);
    if (!buf || buf.byteLength === 0) return null;
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export function buildDemoSlideSvgDataUri(params: {
  slideNumber: number;
  title: string;
  body: string;
  accentHex?: string;
}): string {
  const accent = params.accentHex ?? "#E86F51";
  const lines = params.body
    .replace(/\r/g, "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);

  const wrappedLines: string[] = [];
  for (const line of lines) {
    const clean = line.slice(0, 62);
    wrappedLines.push(clean + (line.length > 62 ? "..." : ""));
  }

  const textSvg = wrappedLines
    .map(
      (line, idx) =>
        `<text x="36" y="${126 + idx * 32}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="16" fill="#292524">${escapeHtml(line)}</text>`
    )
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
    <rect width="800" height="450" fill="#FFFDF8"/>
    <rect x="12" y="12" width="776" height="426" rx="14" fill="#FAF6EE" stroke="#18181B" stroke-width="3"/>
    <rect x="12" y="12" width="776" height="68" rx="14" fill="#18181B"/>
    <rect x="12" y="54" width="776" height="26" fill="#18181B"/>
    <rect x="30" y="28" width="96" height="32" rx="8" fill="${accent}"/>
    <text x="78" y="49" text-anchor="middle" font-family="ui-monospace, monospace" font-size="14" font-weight="700" fill="#FFFDF8">SLIDE ${params.slideNumber}</text>
    <text x="144" y="50" font-family="ui-sans-serif, system-ui, sans-serif" font-size="20" font-weight="700" fill="#FAF6EE">${escapeHtml(params.title.slice(0, 48))}</text>
    ${textSvg}
    <rect x="30" y="388" width="740" height="30" rx="6" fill="#F4D37B" fill-opacity="0.45"/>
    <text x="44" y="408" font-family="ui-monospace, monospace" font-size="12" font-weight="700" fill="#18181B">3almny Interactive Demo Slide · Original Slide Preview</text>
  </svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

export function slugifyFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "lecture";
}

function findChromiumExecutable(): string | undefined {
  const candidates: string[] = [];
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    candidates.push(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  }

  const cacheRoots = [
    path.join(os.homedir(), ".cache", "ms-playwright"),
    "/ms-playwright",
    "/root/.cache/ms-playwright",
  ];
  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    try {
      const entries = fs
        .readdirSync(root)
        .filter((name) => name.startsWith("chromium"))
        .sort()
        .reverse();
      for (const entry of entries) {
        for (const rel of [
          path.join("chrome-linux64", "chrome"),
          path.join("chrome-linux", "chrome"),
          path.join("chrome-headless-shell-linux64", "chrome-headless-shell"),
        ]) {
          candidates.push(path.join(root, entry, rel));
        }
      }
    } catch {
      // ignore unreadable cache directories
    }
  }

  candidates.push(
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome"
  );

  return candidates.find((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

function clearChromiumIdleTimer(): void {
  if (globalForPdf.pdfIdleTimer) {
    clearTimeout(globalForPdf.pdfIdleTimer);
    globalForPdf.pdfIdleTimer = undefined;
  }
}

function scheduleChromiumIdleClose(): void {
  clearChromiumIdleTimer();
  const timer = setTimeout(() => {
    globalForPdf.pdfIdleTimer = undefined;
    if ((globalForPdf.pdfActiveExports ?? 0) > 0) return;

    const browserPromise = globalForPdf.pdfBrowserPromise;
    globalForPdf.pdfBrowserPromise = undefined;
    if (!browserPromise) return;

    void browserPromise
      .then((browser) => browser.close())
      .catch(() => {
        // Ignore close errors if browser already exited
      });
  }, CHROMIUM_IDLE_CLOSE_MS);

  timer.unref?.();
  globalForPdf.pdfIdleTimer = timer;
}

async function getPdfBrowser(): Promise<Browser> {
  clearChromiumIdleTimer();

  if (globalForPdf.pdfBrowserPromise) {
    try {
      const existing = await globalForPdf.pdfBrowserPromise;
      if (existing.isConnected()) {
        return existing;
      }
    } catch {
      globalForPdf.pdfBrowserPromise = undefined;
    }
  }

  const launchPromise = (async () => {
    const { chromium } = await import("playwright-core");
    const executablePath = findChromiumExecutable();
    return chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      env: {
        ...process.env,
        TMPDIR: "/tmp",
      },
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-extensions",
        "--disable-background-networking",
        "--disable-default-apps",
        "--mute-audio",
        "--font-render-hinting=none",
      ],
    });
  })();

  globalForPdf.pdfBrowserPromise = launchPromise;
  try {
    return await launchPromise;
  } catch (err) {
    globalForPdf.pdfBrowserPromise = undefined;
    throw err;
  }
}

async function runSerializedPdfTask<T>(task: () => Promise<T>): Promise<T> {
  const previous = globalForPdf.pdfRenderQueue ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  globalForPdf.pdfRenderQueue = previous
    .catch(() => undefined)
    .then(() => gate);

  await previous.catch(() => undefined);
  globalForPdf.pdfActiveExports = (globalForPdf.pdfActiveExports ?? 0) + 1;
  clearChromiumIdleTimer();

  try {
    return await task();
  } finally {
    globalForPdf.pdfActiveExports = Math.max(
      0,
      (globalForPdf.pdfActiveExports ?? 1) - 1
    );
    if (globalForPdf.pdfActiveExports === 0) {
      scheduleChromiumIdleClose();
    }
    release();
  }
}

export async function renderHtmlToPdfBuffer(
  html: string,
  options?: {
    marginTopMm?: number;
    marginBottomMm?: number;
    marginLeftMm?: number;
    marginRightMm?: number;
    landscape?: boolean;
  }
): Promise<Buffer> {
  return runSerializedPdfTask(async () => {
    const browser = await getPdfBrowser();
    const context = await browser.newContext({
      viewport: { width: 1200, height: 1697 },
    });
    const page = await context.newPage();

    try {
      await page.setContent(html, {
        waitUntil: "load",
        timeout: 30_000,
      });
      // Wait briefly for KaTeX fonts and base64 images to finish painting
      await page.evaluate(async () => {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
      });

      const pdfBytes = await page.pdf({
        format: "A4",
        landscape: options?.landscape ?? false,
        printBackground: true,
        preferCSSPageSize: true,
        margin: {
          top: `${options?.marginTopMm ?? 10}mm`,
          bottom: `${options?.marginBottomMm ?? 10}mm`,
          left: `${options?.marginLeftMm ?? 10}mm`,
          right: `${options?.marginRightMm ?? 10}mm`,
        },
      });

      return Buffer.from(pdfBytes);
    } finally {
      await context.close();
    }
  });
}
