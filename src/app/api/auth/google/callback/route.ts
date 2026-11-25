import { timingSafeEqual } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { getAppOrigin, getGoogleOAuthConfig } from "@/lib/auth/env";
import {
  OAUTH_STATE_COOKIE_NAME,
  clearOAuthStateCookie,
  setSessionCookie,
  signSessionToken,
} from "@/lib/auth/jwt";
import { googleUserInfoSchema } from "@/lib/auth/validation";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_ENDPOINT =
  "https://www.googleapis.com/oauth2/v3/userinfo";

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

export async function GET(request: NextRequest) {
  const oauthConfig = getGoogleOAuthConfig();
  if (!oauthConfig) {
    return redirectAndClearOAuthState("/login?error=oauth_not_configured");
  }

  const searchParams = request.nextUrl.searchParams;
  const oauthError = searchParams.get("error");
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const storedState = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (
    oauthError ||
    !code ||
    !state ||
    !storedState ||
    !timingSafeStringEqual(state, storedState)
  ) {
    return redirectAndClearOAuthState("/login?error=oauth_failed");
  }

  try {
    const redirectUri = `${getAppOrigin(request)}/api/auth/google/callback`;

    const tokenBody = new URLSearchParams({
      code,
      client_id: oauthConfig.clientId,
      client_secret: oauthConfig.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });

    const tokenResponse = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: tokenBody.toString(),
      cache: "no-store",
    });

    if (!tokenResponse.ok) {
      return redirectAndClearOAuthState("/login?error=oauth_failed");
    }

    const tokenJson: unknown = await tokenResponse.json();
    const accessToken =
      typeof tokenJson === "object" &&
      tokenJson !== null &&
      "access_token" in tokenJson &&
      typeof (tokenJson as { access_token?: unknown }).access_token === "string"
        ? (tokenJson as { access_token: string }).access_token
        : null;

    if (!accessToken) {
      return redirectAndClearOAuthState("/login?error=oauth_failed");
    }

    const userInfoResponse = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });

    if (!userInfoResponse.ok) {
      return redirectAndClearOAuthState("/login?error=oauth_failed");
    }

    const rawProfile: unknown = await userInfoResponse.json();
    const parsedProfile = googleUserInfoSchema.safeParse(rawProfile);
    if (!parsedProfile.success) {
      return redirectAndClearOAuthState("/login?error=oauth_failed");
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
  } catch (error) {
    console.error("[auth/google/callback] OAuth callback failed:", error);
    return redirectAndClearOAuthState("/login?error=oauth_failed");
  }
}
