import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";

const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  ""
);

interface CheckResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: CheckResult[] = [];
const createdEmails: string[] = [];

async function runCheck(name: string, fn: () => Promise<void>): Promise<void> {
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

function getSetCookies(headers: Headers): string[] {
  const maybeGetSetCookie = (
    headers as Headers & { getSetCookie?: () => string[] }
  ).getSetCookie;
  if (typeof maybeGetSetCookie === "function") {
    return maybeGetSetCookie.call(headers);
  }
  const single = headers.get("set-cookie");
  return single ? [single] : [];
}

function findCookieHeader(cookies: string[], name: string): string | undefined {
  return cookies.find((c) => c.trimStart().startsWith(`${name}=`));
}

function extractCookiePair(cookieHeader: string, name: string): string {
  const firstSegment = cookieHeader.split(";")[0]?.trim() ?? "";
  assert.ok(
    firstSegment.startsWith(`${name}=`),
    `Expected cookie pair starting with ${name}=, got: ${cookieHeader}`
  );
  return firstSegment;
}

function assertCacheControlNoStore(res: Response, label: string): void {
  const cc = res.headers.get("cache-control") ?? "";
  assert.ok(
    cc.toLowerCase().includes("no-store"),
    `${label}: expected Cache-Control to include no-store, got "${cc}"`
  );
}

function assertClearedCookie(
  cookies: string[],
  name: string,
  label: string
): void {
  const header = findCookieHeader(cookies, name);
  assert.ok(header, `${label}: expected Set-Cookie header clearing ${name}`);
  const lower = header.toLowerCase();
  assert.ok(
    lower.includes("max-age=0") || lower.includes("expires=thu, 01 jan 1970"),
    `${label}: expected ${name} to be expired (Max-Age=0), got "${header}"`
  );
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

async function main(): Promise<void> {
  const runId = `${Date.now()}.${Math.floor(Math.random() * 10000)}`;
  const rawEmail = `Backend.QA.${runId}@3almny.TEST`;
  const canonicalEmail = rawEmail.toLowerCase();
  const username = "Backend QA Student";
  const password = "QA_Password_2026!";

  createdEmails.push(canonicalEmail);

  console.log(`\n=== 3almny Auth Backend API Contract Suite (${BASE_URL}) ===\n`);

  let registeredUserId = "";
  let sessionCookie = "";

  try {
    // 1. GET /api/v1/auth/me unauthenticated
    await runCheck(
      "1. GET /api/v1/auth/me unauthenticated -> 401 UNAUTHORIZED + Cache-Control: no-store",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/me`, {
          method: "GET",
          redirect: "manual",
        });
        assert.equal(res.status, 401);
        assertCacheControlNoStore(res, "GET /api/v1/auth/me (unauth)");
        const body = await res.json();
        assert.equal(body?.error?.code, "UNAUTHORIZED");
        assert.equal(typeof body?.error?.message, "string");
      }
    );

    // 2. POST /api/v1/auth/register invalid body -> 400 VALIDATION_ERROR + fieldErrors
    await runCheck(
      "2. POST /api/v1/auth/register invalid body -> 400 VALIDATION_ERROR with exact fieldErrors",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: "A",
            email: "not-an-email",
            password: "short",
          }),
        });
        assert.equal(res.status, 400);
        assertCacheControlNoStore(res, "POST /api/v1/auth/register (invalid)");
        const body = await res.json();
        assert.equal(body?.error?.code, "VALIDATION_ERROR");
        assert.ok(body?.error?.fieldErrors, "Expected fieldErrors object");
        const keys = Object.keys(body.error.fieldErrors).sort();
        assert.deepEqual(keys, ["email", "password", "username"]);
        assert.ok(Array.isArray(body.error.fieldErrors.username));
        assert.ok(Array.isArray(body.error.fieldErrors.email));
        assert.ok(Array.isArray(body.error.fieldErrors.password));
      }
    );

    // 3. POST /api/v1/auth/register malformed JSON -> 400 VALIDATION_ERROR
    await runCheck(
      "3. POST /api/v1/auth/register malformed JSON -> 400 VALIDATION_ERROR",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: '{"username": "Broken JSON',
        });
        assert.equal(res.status, 400);
        assertCacheControlNoStore(res, "POST /api/v1/auth/register (malformed)");
        const body = await res.json();
        assert.equal(body?.error?.code, "VALIDATION_ERROR");
      }
    );

    // 4. POST /api/v1/auth/register valid user -> 201 + cookie + sanitized user
    await runCheck(
      "4. POST /api/v1/auth/register valid user -> 201 Created + almny_session cookie + lowercase email",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: `  ${username}  `,
            email: rawEmail,
            password,
          }),
        });
        assert.equal(res.status, 201);
        assertCacheControlNoStore(res, "POST /api/v1/auth/register (valid)");

        const setCookies = getSetCookies(res.headers);
        const rawCookie = findCookieHeader(setCookies, "almny_session");
        assert.ok(rawCookie, "Expected almny_session Set-Cookie header");
        const lowerCookie = rawCookie.toLowerCase();
        assert.ok(lowerCookie.includes("httponly"), `Missing HttpOnly: ${rawCookie}`);
        assert.ok(lowerCookie.includes("samesite=lax"), `Missing SameSite=Lax: ${rawCookie}`);
        assert.ok(lowerCookie.includes("path=/"), `Missing Path=/: ${rawCookie}`);
        assert.ok(lowerCookie.includes("max-age=604800"), `Missing Max-Age=604800: ${rawCookie}`);

        sessionCookie = extractCookiePair(rawCookie, "almny_session");

        const body = await res.json();
        assert.ok(body?.user, "Expected user object");
        assert.equal(body.user.username, username);
        assert.equal(body.user.email, canonicalEmail);
        assert.equal(body.user.provider, "email");
        assert.equal(body.user.avatarUrl, null);
        assert.equal(typeof body.user.id, "string");
        assert.equal(typeof body.user.createdAt, "string");
        assert.equal(
          "passwordHash" in body.user,
          false,
          "passwordHash must never be serialized"
        );
        registeredUserId = body.user.id;
      }
    );

    // 5. POST /api/v1/auth/register duplicate email (uppercase variant) -> 409 EMAIL_EXISTS
    await runCheck(
      "5. POST /api/v1/auth/register duplicate email (uppercase) -> 409 EMAIL_EXISTS",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: "Duplicate User",
            email: canonicalEmail.toUpperCase(),
            password,
          }),
        });
        assert.equal(res.status, 409);
        assertCacheControlNoStore(res, "POST /api/v1/auth/register (duplicate)");
        const body = await res.json();
        assert.equal(body?.error?.code, "EMAIL_EXISTS");
      }
    );

    // 6. GET /api/v1/auth/me with valid cookie -> 200 OK matching DB user
    await runCheck(
      "6. GET /api/v1/auth/me with valid almny_session -> 200 OK with fresh DB user",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/me`, {
          method: "GET",
          headers: { Cookie: sessionCookie },
        });
        assert.equal(res.status, 200);
        assertCacheControlNoStore(res, "GET /api/v1/auth/me (auth)");
        const body = await res.json();
        assert.equal(body?.user?.id, registeredUserId);
        assert.equal(body?.user?.email, canonicalEmail);
        assert.equal(body?.user?.username, username);
        assert.equal("passwordHash" in body.user, false);
      }
    );

    // 7. GET /api/v1/auth/me with tampered cookie -> 401 UNAUTHORIZED + clears cookie
    await runCheck(
      "7. GET /api/v1/auth/me with tampered almny_session -> 401 UNAUTHORIZED + Max-Age=0",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/me`, {
          method: "GET",
          headers: { Cookie: "almny_session=tampered.invalid.jwt.token" },
        });
        assert.equal(res.status, 401);
        assertCacheControlNoStore(res, "GET /api/v1/auth/me (tampered)");
        const body = await res.json();
        assert.equal(body?.error?.code, "UNAUTHORIZED");
        assertClearedCookie(
          getSetCookies(res.headers),
          "almny_session",
          "GET /api/v1/auth/me (tampered)"
        );
      }
    );

    // 8. POST /api/v1/auth/logout -> 200 { ok: true } + clears cookie + idempotent
    await runCheck(
      "8. POST /api/v1/auth/logout -> 200 { ok: true } + clears cookie + idempotent without cookie",
      async () => {
        const res1 = await fetch(`${BASE_URL}/api/v1/auth/logout`, {
          method: "POST",
          headers: { Cookie: sessionCookie },
        });
        assert.equal(res1.status, 200);
        assertCacheControlNoStore(res1, "POST /api/v1/auth/logout (1)");
        assert.deepEqual(await res1.json(), { ok: true });
        assertClearedCookie(
          getSetCookies(res1.headers),
          "almny_session",
          "POST /api/v1/auth/logout (1)"
        );

        const res2 = await fetch(`${BASE_URL}/api/v1/auth/logout`, {
          method: "POST",
        });
        assert.equal(res2.status, 200);
        assertCacheControlNoStore(res2, "POST /api/v1/auth/logout (2)");
        assert.deepEqual(await res2.json(), { ok: true });
        assertClearedCookie(
          getSetCookies(res2.headers),
          "almny_session",
          "POST /api/v1/auth/logout (2)"
        );
      }
    );

    // 9. POST /api/v1/auth/login wrong password vs non-existent email -> identical 401 INVALID_CREDENTIALS
    await runCheck(
      "9. POST /api/v1/auth/login wrong password & non-existent email -> identical 401 INVALID_CREDENTIALS",
      async () => {
        const wrongPassRes = await fetch(`${BASE_URL}/api/v1/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: canonicalEmail,
            password: "WrongPassword999!",
          }),
        });
        assert.equal(wrongPassRes.status, 401);
        assertCacheControlNoStore(wrongPassRes, "POST /api/v1/auth/login (wrong pass)");
        const wrongPassBody = await wrongPassRes.json();

        const missingEmailRes = await fetch(`${BASE_URL}/api/v1/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: `nonexistent.${runId}@3almny.test`,
            password: "WrongPassword999!",
          }),
        });
        assert.equal(missingEmailRes.status, 401);
        assertCacheControlNoStore(missingEmailRes, "POST /api/v1/auth/login (missing)");
        const missingEmailBody = await missingEmailRes.json();

        assert.equal(wrongPassBody?.error?.code, "INVALID_CREDENTIALS");
        assert.equal(missingEmailBody?.error?.code, "INVALID_CREDENTIALS");
        assert.equal(
          wrongPassBody?.error?.message,
          missingEmailBody?.error?.message,
          "Error messages must be identical to prevent email enumeration"
        );
      }
    );

    // 10. POST /api/v1/auth/login valid credentials -> 200 OK + fresh almny_session cookie
    await runCheck(
      "10. POST /api/v1/auth/login valid credentials -> 200 OK + fresh almny_session cookie",
      async () => {
        const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: canonicalEmail.toUpperCase(),
            password,
          }),
        });
        assert.equal(res.status, 200);
        assertCacheControlNoStore(res, "POST /api/v1/auth/login (valid)");

        const setCookies = getSetCookies(res.headers);
        const rawCookie = findCookieHeader(setCookies, "almny_session");
        assert.ok(rawCookie, "Expected almny_session Set-Cookie on login");
        sessionCookie = extractCookiePair(rawCookie, "almny_session");

        const body = await res.json();
        assert.equal(body?.user?.id, registeredUserId);
        assert.equal(body?.user?.email, canonicalEmail);
        assert.equal("passwordHash" in body.user, false);
      }
    );

    // 11. Middleware & pass-through route checks
    await runCheck(
      "11. GET /login & /signup with session -> 307 to /library; GET /library without cookie -> 200",
      async () => {
        const loginRes = await fetch(`${BASE_URL}/login`, {
          method: "GET",
          headers: { Cookie: sessionCookie },
          redirect: "manual",
        });
        assert.equal(loginRes.status, 307);
        const loginLoc = loginRes.headers.get("location") ?? "";
        assert.ok(
          loginLoc === "/library" || loginLoc.endsWith("/library"),
          `Expected /login redirect to /library, got "${loginLoc}"`
        );

        const signupRes = await fetch(`${BASE_URL}/signup`, {
          method: "GET",
          headers: { Cookie: sessionCookie },
          redirect: "manual",
        });
        assert.equal(signupRes.status, 307);
        const signupLoc = signupRes.headers.get("location") ?? "";
        assert.ok(
          signupLoc === "/library" || signupLoc.endsWith("/library"),
          `Expected /signup redirect to /library, got "${signupLoc}"`
        );

        const libraryRes = await fetch(`${BASE_URL}/library`, {
          method: "GET",
          redirect: "manual",
        });
        assert.equal(
          libraryRes.status,
          200,
          "GET /library without cookie must pass through (200) for Demo Mode"
        );
      }
    );

    // 12. GET /api/v1/auth/google without config (JSON vs HTML)
    await runCheck(
      "12. GET /api/v1/auth/google unconfigured -> 503 JSON & 302 HTML redirect",
      async () => {
        const jsonRes = await fetch(`${BASE_URL}/api/v1/auth/google`, {
          method: "GET",
          headers: { Accept: "application/json" },
          redirect: "manual",
        });
        assert.equal(jsonRes.status, 503);
        assertCacheControlNoStore(jsonRes, "GET /api/v1/auth/google (JSON)");
        const jsonBody = await jsonRes.json();
        assert.equal(jsonBody?.error?.code, "OAUTH_NOT_CONFIGURED");

        const htmlRes = await fetch(`${BASE_URL}/api/v1/auth/google`, {
          method: "GET",
          headers: { Accept: "text/html,application/xhtml+xml" },
          redirect: "manual",
        });
        assert.equal(htmlRes.status, 302);
        const loc = htmlRes.headers.get("location") ?? "";
        assert.ok(
          loc.endsWith("/login?error=oauth_not_configured"),
          `Expected redirect to /login?error=oauth_not_configured, got "${loc}"`
        );
      }
    );

    // 13. GET /api/v1/auth/google/callback with bad/missing state -> 302 + clears almny_oauth_state
    await runCheck(
      "13. GET /api/v1/auth/google/callback bad/missing state -> 302 + clears almny_oauth_state",
      async () => {
        const res = await fetch(
          `${BASE_URL}/api/v1/auth/google/callback?state=invalid_state&code=fake_code`,
          {
            method: "GET",
            headers: { Cookie: "almny_oauth_state=different_state_value" },
            redirect: "manual",
          }
        );
        assert.equal(res.status, 302);
        const loc = res.headers.get("location") ?? "";
        assert.ok(
          loc.endsWith("/login?error=oauth_not_configured") ||
            loc.endsWith("/login?error=oauth_failed"),
          `Expected redirect to /login?error=oauth_not_configured or oauth_failed, got "${loc}"`
        );
        assertClearedCookie(
          getSetCookies(res.headers),
          "almny_oauth_state",
          "GET /api/v1/auth/google/callback"
        );
      }
    );

    // 14. Cleanup: delete test user from PostgreSQL and verify clean state
    await runCheck(
      "14. Cleanup test user from PostgreSQL & verify clean state",
      async () => {
        await cleanupTestUsers();
        const remaining = await prisma.user.findUnique({
          where: { email: canonicalEmail },
        });
        assert.equal(remaining, null, "Test user should be deleted from Postgres");
      }
    );

    console.log(
      `\n[OK] Backend API Suite: ${results.length}/${results.length} checks passed.\n`
    );
  } finally {
    await cleanupTestUsers().catch(() => {});
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("\n[ERROR] Backend API Suite failed:", err);
  process.exit(1);
});
