import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  verifySessionToken,
} from "@/lib/auth/jwt";
import { jsonError, jsonOk, serializeUser } from "@/lib/auth/responses";
import type { AuthUserResponse } from "@/lib/auth/types";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const hasCookie = request.cookies.has(SESSION_COOKIE_NAME);
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    const response = jsonError("UNAUTHORIZED", "Please sign in to continue.", 401);
    if (hasCookie) {
      clearSessionCookie(response);
    }
    return response;
  }

  const payload = await verifySessionToken(token);
  if (!payload) {
    const response = jsonError("UNAUTHORIZED", "Please sign in to continue.", 401);
    clearSessionCookie(response);
    return response;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
        provider: true,
        createdAt: true,
      },
    });

    if (!user) {
      const response = jsonError(
        "UNAUTHORIZED",
        "Please sign in to continue.",
        401
      );
      clearSessionCookie(response);
      return response;
    }

    return jsonOk<AuthUserResponse>({ user: serializeUser(user) }, 200);
  } catch (error) {
    console.error("[auth/me] Failed to fetch current user:", error);
    return jsonError(
      "INTERNAL_ERROR",
      "Something went wrong while loading your session. Please try again.",
      500
    );
  }
}
