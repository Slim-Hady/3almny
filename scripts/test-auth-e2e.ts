import "dotenv/config";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { prisma } from "../src/lib/db";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  ""
);

const DEFAULT_SCREENSHOT_DIR =
  "/home/mohamedhady/.t3/userdata/providers/antigravity/ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32/antigravity-acp/brain/275529c9-ef1e-47cf-97d2-20cba357578a/scratch";

const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR ?? DEFAULT_SCREENSHOT_DIR;

function detectChromiumExecutable(): string {
  const cacheRoot = path.join(os.homedir(), ".cache", "ms-playwright");
  if (!fs.existsSync(cacheRoot)) {
    throw new Error(`Playwright cache directory not found at ${cacheRoot}`);
  }

  const entries = fs.readdirSync(cacheRoot).sort().reverse();
  const candidates: string[] = [];

  for (const dir of entries) {
    if (dir.startsWith("chromium-")) {
      const fullBase = path.join(cacheRoot, dir);
      for (const sub of ["chrome-linux64", "chrome-linux"]) {
        candidates.push(path.join(fullBase, sub, "chrome"));
      }
    }
  }

  for (const dir of entries) {
    if (dir.startsWith("chromium_headless_shell-")) {
      const fullBase = path.join(cacheRoot, dir);
      for (const sub of [
        "chrome-headless-shell-linux64",
        "chrome-headless-shell-linux",
      ]) {
        candidates.push(path.join(fullBase, sub, "chrome-headless-shell"));
      }
    }
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Could not find Chromium binary under ${cacheRoot}. Checked: ${candidates.join(", ")}`
  );
}

interface CheckResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: CheckResult[] = [];
const createdEmails: string[] = [];

async function runStep(name: string, fn: () => Promise<void>): Promise<void> {
  const started = Date.now();
  try {
    await fn();
    const ms = Date.now() - started;
    results.push({ name, passed: true, detail: `${ms}ms` });
    console.log(`  [PASS] ${name} (${ms}ms)`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail: message });
    console.error(`  [FAIL] ${name}: ${message}`);
    throw err;
  }
}

async function cleanupTestUsers(): Promise<void> {
  if (createdEmails.length === 0) return;
  await prisma.user.deleteMany({
    where: {
      email: {
        in: createdEmails.map((e) => e.toLowerCase()),
      },
    },
  });
}

function isExpectedAuth401ConsoleError(text: string, url: string): boolean {
  const is401Text =
    text.includes("status of 401") || text.includes("401 (Unauthorized)");
  const isExpectedAuthEndpoint =
    url.includes("/api/v1/auth/me") || url.includes("/api/v1/auth/login");
  return is401Text && isExpectedAuthEndpoint;
}

async function waitForPath(page: Page, expectedPath: string): Promise<void> {
  await page.waitForFunction(
    (target) => window.location.pathname === target,
    expectedPath,
    { timeout: 15_000 }
  );
}

async function main(): Promise<void> {
  const executablePath = detectChromiumExecutable();
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const runId = `${Date.now()}.${Math.floor(Math.random() * 10000)}`;
  const testUsername = "E2E QA Student";
  const testEmail = `e2e.qa.${runId}@3almny.test`;
  const testPassword = "E2E_Password_2026!";
  createdEmails.push(testEmail);

  console.log(`\n=== 3almny Auth Live Website E2E Suite (${BASE_URL}) ===`);
  console.log(`Chromium: ${executablePath}`);
  console.log(`Screenshots: ${SCREENSHOT_DIR}\n`);

  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  let browser: Browser | null = null;

  try {
    // Guard against long TMPDIR paths overflowing Linux's 108-byte AF_UNIX
    // socket limit for Chromium's SingletonSocket.
    if ((process.env.TMPDIR ?? "").length > 40) {
      process.env.TMPDIR = "/tmp";
    }

    browser = await chromium.launch({
      executablePath,
      headless: true,
      env: { ...process.env, TMPDIR: "/tmp" },
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    page.on("pageerror", (error) => {
      pageErrors.push(`pageerror: ${error.message}`);
    });

    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const text = msg.text();
      const locUrl = msg.location()?.url ?? "";
      if (isExpectedAuth401ConsoleError(text, locUrl)) {
        return;
      }
      consoleErrors.push(`console.error (${locUrl || "page"}): ${text}`);
    });

    // 1. Landing Page (/) Unauthenticated + 3almny Mascot Boop / Hide / Show
    await runStep(
      "1. Landing Page (/) Unauthenticated: Warm Paper UI, CTAs, 3almny boop & hide/show",
      async () => {
        await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });

        // Warm Paper background (#FAF6EE -> rgb(250, 246, 238))
        const bodyBg = await page.evaluate(
          () => getComputedStyle(document.body).backgroundColor
        );
        assert.equal(
          bodyBg,
          "rgb(250, 246, 238)",
          `Expected Warm Paper rgb(250, 246, 238), got ${bodyBg}`
        );

        await page.getByTestId("landing-signup-cta").waitFor({ state: "visible" });
        await page.getByTestId("landing-login-cta").waitFor({ state: "visible" });
        await page.getByTestId("landing-try-demo").waitFor({ state: "visible" });

        const headingText = await page.locator("header").innerText();
        assert.ok(
          headingText.includes("3almny"),
          "Expected 3almny brand wordmark in header"
        );

        // 3almny mascot visible + boop opens speech bubble
        const boopBtn = page.getByTestId("almy-boop-button");
        await boopBtn.waitFor({ state: "visible" });
        await boopBtn.click();
        const bubble = page.getByTestId("almy-speech-bubble");
        await bubble.waitFor({ state: "visible" });
        const bubbleText = await bubble.innerText();
        assert.ok(
          bubbleText.includes("Boop received"),
          `Expected boop speech bubble text, got: ${bubbleText}`
        );

        // Wait for 180ms bubble-pop animation to settle before screenshot
        await page.waitForTimeout(250);

        // Capture screenshot 01-landing.png while 3almny speech bubble is visible
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "01-landing.png"),
          fullPage: false,
        });

        // 1-click hide & show
        await page.getByTestId("almy-hide-button").click();
        await page.getByTestId("almy-show-button").waitFor({ state: "visible" });
        assert.equal(await boopBtn.isVisible(), false);

        await page.getByTestId("almy-show-button").click();
        await boopBtn.waitFor({ state: "visible" });
      }
    );

    // 2. Unauthenticated /library Guard -> redirects to /login
    await runStep(
      "2. Unauthenticated /library Guard redirects to /login",
      async () => {
        await page.goto(`${BASE_URL}/library`, { waitUntil: "domcontentloaded" });
        await waitForPath(page, "/login");
        await page.getByTestId("login-email-input").waitFor({ state: "visible" });
      }
    );

    // 3. Demo Mode Full Journey (FR-1.5)
    await runStep(
      "3. Demo Mode Full Journey (FR-1.5): localStorage flag, 3 sample lectures, zero session cookie",
      async () => {
        await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
        await page.getByTestId("landing-try-demo").click();
        await waitForPath(page, "/library");

        const demoBanner = page.getByTestId("demo-mode-banner");
        await demoBanner.waitFor({ state: "visible" });
        const bannerText = await demoBanner.innerText();
        assert.ok(
          bannerText.includes("Read-Only Sample Lectures"),
          `Expected Read-Only Sample Lectures banner, got: ${bannerText}`
        );

        const demoFlag = await page.evaluate(() =>
          window.localStorage.getItem("almny_demo_mode")
        );
        assert.equal(demoFlag, "true");

        // Verify all 3 pre-loaded sample lectures render
        const gridText = await page.getByTestId("demo-lectures-grid").innerText();
        for (const code of ["CS201", "CS304", "MATH210"]) {
          assert.ok(
            gridText.includes(code),
            `Expected sample lecture ${code} in demo grid`
          );
        }

        // Verify NO almny_session cookie is set
        const cookies = await context.cookies();
        const hasSessionCookie = cookies.some((c) => c.name === "almny_session");
        assert.equal(
          hasSessionCookie,
          false,
          "Demo Mode must NEVER set almny_session cookie"
        );

        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "02-library-demo.png"),
          fullPage: false,
        });
      }
    );

    // 4. Demo Mode Exit -> clears flag and navigates cleanly back to /
    await runStep(
      "4. Demo Mode Exit clears almny_demo_mode and returns cleanly to / (not /login)",
      async () => {
        await page.getByTestId("demo-exit-button").click();
        await waitForPath(page, "/");
        await page.getByTestId("landing-signup-cta").waitFor({ state: "visible" });

        // Pause briefly to guarantee no delayed auth-guard hijack to /login
        await page.waitForTimeout(400);
        assert.equal(new URL(page.url()).pathname, "/");

        const demoFlag = await page.evaluate(() =>
          window.localStorage.getItem("almny_demo_mode")
        );
        assert.equal(demoFlag, null, "almny_demo_mode must be removed on exit");
      }
    );

    // 5. Google OAuth Unconfigured UX
    await runStep(
      "5. Google OAuth Unconfigured UX -> /login?error=oauth_not_configured friendly banner",
      async () => {
        await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
        await page.getByTestId("google-oauth-button").click();

        await page.waitForFunction(
          () =>
            window.location.pathname === "/login" &&
            new URLSearchParams(window.location.search).get("error") ===
              "oauth_not_configured",
          undefined,
          { timeout: 15_000 }
        );
        await page.waitForLoadState("networkidle");

        const banner = page.getByTestId("oauth-error-banner");
        await banner.waitFor({ state: "visible" });
        const text = (await banner.innerText()).trim();
        assert.equal(
          text,
          "Google sign-in is not configured right now. Use email login or Try Demo Mode."
        );

        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "03-login-oauth-banner.png"),
          fullPage: false,
        });
      }
    );

    // 6. Sign Up Flow (FR-1.1) + client validation + reload persistence
    await runStep(
      "6. Sign Up Flow (FR-1.1): client validation error -> valid signup -> /library + reload persistence",
      async () => {
        await page.goto(`${BASE_URL}/signup`, { waitUntil: "networkidle" });

        // Test client validation error (short password)
        await page.getByTestId("signup-username-input").fill(testUsername);
        await page.getByTestId("signup-email-input").fill(testEmail);
        await page.getByTestId("signup-password-input").fill("short");
        await page.getByTestId("signup-submit-button").click();

        const pwErr = page.getByTestId("signup-password-error");
        await pwErr.waitFor({ state: "visible" });
        assert.ok(
          (await pwErr.innerText()).includes("at least 8 characters"),
          "Expected short password client validation message"
        );

        // Submit valid signup
        await page.getByTestId("signup-password-input").fill(testPassword);
        await page.getByTestId("signup-submit-button").click();
        await waitForPath(page, "/library");

        await page.getByTestId("authenticated-account-card").waitFor({ state: "visible" });
        assert.equal(
          (await page.getByTestId("library-username").innerText()).trim(),
          testUsername
        );
        assert.equal(
          (await page.getByTestId("library-email").innerText()).trim(),
          testEmail
        );

        // Persist across full reload
        await page.reload({ waitUntil: "networkidle" });
        assert.equal(new URL(page.url()).pathname, "/library");
        await page.getByTestId("authenticated-account-card").waitFor({ state: "visible" });
        assert.equal(
          (await page.getByTestId("library-username").innerText()).trim(),
          testUsername
        );

        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, "04-library-auth.png"),
          fullPage: false,
        });
      }
    );

    // 7. Authenticated Middleware Redirect (/login, /signup -> /library) & Landing CTA
    await runStep(
      "7. Authenticated Redirect: /login & /signup -> /library; / shows Open Library CTA",
      async () => {
        await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
        assert.equal(new URL(page.url()).pathname, "/library");

        await page.goto(`${BASE_URL}/signup`, { waitUntil: "networkidle" });
        assert.equal(new URL(page.url()).pathname, "/library");

        await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
        const openLibCta = page.getByTestId("landing-open-library");
        await openLibCta.waitFor({ state: "visible" });
        assert.ok((await openLibCta.innerText()).includes("Open Library"));
      }
    );

    // 8. Logout & Re-Login Flow (FR-1.2, FR-1.4)
    await runStep(
      "8. Logout -> /library guarded -> wrong password error -> valid login -> /library",
      async () => {
        await page.goto(`${BASE_URL}/library`, { waitUntil: "networkidle" });
        await page.getByTestId("logout-button").click();
        await waitForPath(page, "/login");

        // Guarded /library redirects back to /login
        await page.goto(`${BASE_URL}/library`, { waitUntil: "domcontentloaded" });
        await waitForPath(page, "/login");

        // Wrong password shows exact alert
        await page.getByTestId("login-email-input").fill(testEmail);
        await page.getByTestId("login-password-input").fill("DefinitelyWrong99!");
        await page.getByTestId("login-submit-button").click();

        const loginAlert = page.getByTestId("login-error-alert");
        await loginAlert.waitFor({ state: "visible" });
        assert.equal(
          (await loginAlert.innerText()).trim(),
          "Invalid email or password."
        );

        // Valid password logs back in
        await page.getByTestId("login-password-input").fill(testPassword);
        await page.getByTestId("login-submit-button").click();
        await waitForPath(page, "/library");
        await page.getByTestId("authenticated-account-card").waitFor({ state: "visible" });
        assert.equal(
          (await page.getByTestId("library-email").innerText()).trim(),
          testEmail
        );
      }
    );

    // 9. Demo-to-Real Upgrade
    await runStep(
      "9. Demo-to-Real Upgrade clears almny_demo_mode and activates real account",
      async () => {
        await page.getByTestId("logout-button").click();
        await waitForPath(page, "/login");

        // Enter Demo Mode from /login
        await page.getByTestId("login-try-demo-button").click();
        await waitForPath(page, "/library");
        await page.getByTestId("demo-mode-banner").waitFor({ state: "visible" });
        assert.equal(
          await page.evaluate(() => window.localStorage.getItem("almny_demo_mode")),
          "true"
        );

        // Navigate to /login as Demo Guest and sign in to real account
        await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
        assert.equal(new URL(page.url()).pathname, "/login");

        await page.getByTestId("login-email-input").fill(testEmail);
        await page.getByTestId("login-password-input").fill(testPassword);
        await page.getByTestId("login-submit-button").click();
        await waitForPath(page, "/library");

        await page.getByTestId("authenticated-account-card").waitFor({ state: "visible" });
        assert.equal(
          (await page.getByTestId("library-username").innerText()).trim(),
          testUsername
        );
        assert.equal(
          await page.evaluate(() => window.localStorage.getItem("almny_demo_mode")),
          null,
          "Logging into a real account must clear almny_demo_mode"
        );
      }
    );

    // 10. Zero console/page errors & DB cleanup
    await runStep(
      "10. Zero uncaught page/console errors & clean up E2E test user from Postgres",
      async () => {
        assert.deepEqual(
          pageErrors,
          [],
          `Unexpected uncaught page errors: ${pageErrors.join(" | ")}`
        );
        assert.deepEqual(
          consoleErrors,
          [],
          `Unexpected console errors: ${consoleErrors.join(" | ")}`
        );

        await cleanupTestUsers();
        const remaining = await prisma.user.findUnique({
          where: { email: testEmail.toLowerCase() },
        });
        assert.equal(remaining, null, "E2E test user must be removed from Postgres");
      }
    );

    console.log(
      `\n[OK] Live Website E2E Suite: ${results.length}/${results.length} journeys passed (0 page/console errors).\n`
    );
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    await cleanupTestUsers().catch(() => {});
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("\n[ERROR] Live Website E2E Suite failed:", err);
  process.exit(1);
});
