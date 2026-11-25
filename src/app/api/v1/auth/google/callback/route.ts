import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { apiPath } from "@/lib/api/config";
import { getAppOrigin, getGoogleOAuthConfig } from "@/lib/auth/env";
import { googleHttpsRequest } from "@/lib/auth/google-http";
import {
  OAUTH_STATE_COOKIE_NAME,
  clearOAuthStateCookie,
  setSessionCookie,
  signSessionToken,
} from "@/lib/auth/jwt";
import { googleUserInfoSchema } from "@/lib/auth/validation";
import { prisma } from "@/lib/db";
import { RedirectError, withErrorHandler } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT =
  "https://www.googleapis.com/oauth2/v3/userinfo";

function oauthFailureRedirect(
  location: string,
  logReason?: string,
  logDetail?: unknown
): never {
  throw new RedirectError(location, {
    clearOAuthState: true,
    logReason,
    logDetail,
  });
}

function redirectAndClearOAuthState(location: string): NextResponse {
  const response = new NextResponse(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
    },
  });
  clearOAuthStateCookie(response);
  return response;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, "utf8");
  const bufferB = Buffer.from(b, "utf8");
  if (bufferA.length !== bufferB.length) {
    return false;
  }
  return timingSafeEqual(bufferA, bufferB);
}

function clampUsernameCandidate(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length < 2) return null;
  const clamped = trimmed.slice(0, 30).trim();
  return clamped.length >= 2 ? clamped : null;
}

function deriveGoogleUsername(name: string | undefined, email: string): string {
  const fromName = clampUsernameCandidate(name);
  if (fromName) return fromName;

  const localPart = email.split("@")[0];
  const fromEmail = clampUsernameCandidate(localPart);
  if (fromEmail) return fromEmail;

  return "Student";
}

function summarizeGoogleErrorBody(rawText: string): string {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: unknown;
      error_description?: unknown;
    };
    const err = typeof parsed.error === "string" ? parsed.error : "unknown";
    const desc =
      typeof parsed.error_description === "string"
        ? parsed.error_description
        : "";
    return desc ? `${err} (${desc})` : err;
  } catch {
    return rawText.slice(0, 160) || "empty response";
  }
}

export const GET = withErrorHandler(
  async (request: NextRequest) => {
    const oauthConfig = getGoogleOAuthConfig();
    if (!oauthConfig) {
      oauthFailureRedirect("/login?error=oauth_not_configured");
    }

    const searchParams = request.nextUrl.searchParams;
    const oauthError = searchParams.get("error");
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const storedState = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

    if (oauthError) {
      const errorQuery =
        oauthError === "access_denied" ? "oauth_cancelled" : "oauth_failed";
      oauthFailureRedirect(
        `/login?error=${errorQuery}`,
        "Google returned OAuth error:",
        oauthError
      );
    }

    if (
      !code ||
      !state ||
      !storedState ||
      !timingSafeStringEqual(state, storedState)
    ) {
      oauthFailureRedirect(
        "/login?error=oauth_failed",
        "Invalid callback parameters:",
        {
          hasCode: Boolean(code),
          hasState: Boolean(state),
          hasStoredStateCookie: Boolean(storedState),
          stateMatches:
            Boolean(state && storedState) &&
            timingSafeStringEqual(state!, storedState!),
        }
      );
    }

    const redirectUri = `${getAppOrigin(request)}${apiPath("/auth/google/callback")}`;

    const tokenBody = new URLSearchParams({
      code,
      client_id: oauthConfig.clientId,
      client_secret: oauthConfig.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const tokenResponse = await googleHttpsRequest({
      url: GOOGLE_TOKEN_ENDPOINT,
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: tokenBody.toString(),
    });

    if (!tokenResponse.ok) {
      oauthFailureRedirect(
        "/login?error=oauth_failed",
        `Token exchange failed (${tokenResponse.status}):`,
        summarizeGoogleErrorBody(tokenResponse.text)
      );
    }

    const tokenJson: unknown = tokenResponse.json();
    const accessToken =
      typeof tokenJson === "object" &&
      tokenJson !== null &&
      "access_token" in tokenJson &&
      typeof (tokenJson as { access_token?: unknown }).access_token === "string"
        ? (tokenJson as { access_token: string }).access_token
        : null;

    if (!accessToken) {
      oauthFailureRedirect(
        "/login?error=oauth_failed",
        "Token response missing access_token"
      );
    }

    const userInfoResponse = await googleHttpsRequest({
      url: GOOGLE_USERINFO_ENDPOINT,
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!userInfoResponse.ok) {
      oauthFailureRedirect(
        "/login?error=oauth_failed",
        `Userinfo request failed (${userInfoResponse.status}):`,
        summarizeGoogleErrorBody(userInfoResponse.text)
      );
    }

    const rawProfile: unknown = userInfoResponse.json();
    const parsedProfile = googleUserInfoSchema.safeParse(rawProfile);
    if (!parsedProfile.success) {
      oauthFailureRedirect(
        "/login?error=oauth_failed",
        "Google profile validation failed:",
        parsedProfile.error.issues
      );
    }

    const profile = parsedProfile.data;

    let user = await prisma.user.findUnique({
      where: { googleId: profile.sub },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
      },
    });

    if (user) {
      if (profile.picture && profile.picture !== user.avatarUrl) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { avatarUrl: profile.picture },
          select: {
            id: true,
            username: true,
            email: true,
            avatarUrl: true,
          },
        });
      }
    } else {
      const existingByEmail = await prisma.user.findUnique({
        where: { email: profile.email },
        select: {
          id: true,
          username: true,
          email: true,
          avatarUrl: true,
        },
      });

      if (existingByEmail) {
        user = await prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            googleId: profile.sub,
            ...(existingByEmail.avatarUrl === null && profile.picture
              ? { avatarUrl: profile.picture }
              : {}),
          },
          select: {
            id: true,
            username: true,
            email: true,
            avatarUrl: true,
          },
        });
      } else {
        user = await prisma.user.create({
          data: {
            email: profile.email,
            googleId: profile.sub,
            avatarUrl: profile.picture ?? null,
            passwordHash: null,
            provider: "google",
            username: deriveGoogleUsername(profile.name, profile.email),
          },
          select: {
            id: true,
            username: true,
            email: true,
            avatarUrl: true,
          },
        });
      }
    }

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      username: user.username,
    });

    const response = redirectAndClearOAuthState("/library");
    setSessionCookie(response, token);
    return response;
  },
  {
    route: "v1/auth/google/callback",
    onUnexpectedError: () =>
      redirectAndClearOAuthState("/login?error=oauth_failed"),
  }
);
