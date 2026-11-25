import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/jwt";
import { jsonError } from "@/lib/auth/responses";
import type { AuthErrorResponse } from "@/lib/auth/types";
import { UnauthorizedError } from "@/lib/errors";

export interface AuthenticatedPrincipal {
  userId: string;
  email: string;
  username: string;
}

export type RequireAuthResult =
  | { user: AuthenticatedPrincipal; response?: never }
  | { user: null; response: NextResponse<AuthErrorResponse> };

function extractCookieValueFromHeader(
  cookieHeader: string | null,
  name: string
): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      const rawValue = pair.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }

  return undefined;
}

async function readSessionCookieToken(
  request?: NextRequest | Request
): Promise<string | undefined> {
  if (request) {
    if ("cookies" in request && typeof request.cookies?.get === "function") {
      return request.cookies.get(SESSION_COOKIE_NAME)?.value;
    }
    return extractCookieValueFromHeader(
      request.headers.get("cookie"),
      SESSION_COOKIE_NAME
    );
  }

  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value;
}

export async function getSessionPrincipal(
  request?: NextRequest | Request
): Promise<AuthenticatedPrincipal | null> {
  const token = await readSessionCookieToken(request);
  if (!token) {
    return null;
  }

  const payload = await verifySessionToken(token);
  if (!payload) {
    return null;
  }

  return {
    userId: payload.sub,
    email: payload.email,
    username: payload.username,
  };
}

export async function requireAuth(
  request?: NextRequest | Request
): Promise<RequireAuthResult> {
  const principal = await getSessionPrincipal(request);
  if (!principal) {
    return {
      user: null,
      response: jsonError("UNAUTHORIZED", "Please sign in to continue.", 401),
    };
  }

  return { user: principal };
}

/**
 * Throws `UnauthorizedError` when no valid session cookie is present.
 * Designed for API routes wrapped with `withErrorHandler`.
 */
export async function requireAuthenticatedUser(
  request?: NextRequest | Request
): Promise<AuthenticatedPrincipal> {
  const principal = await getSessionPrincipal(request);
  if (!principal) {
    throw new UnauthorizedError("Please sign in to continue.");
  }

  return principal;
}
