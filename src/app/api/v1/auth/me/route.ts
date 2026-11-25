import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/jwt";
import { jsonOk, serializeUser } from "@/lib/auth/responses";
import type { AuthUserResponse } from "@/lib/auth/types";
import { prisma } from "@/lib/db";
import { UnauthorizedError, withErrorHandler } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = withErrorHandler(
  async (request: NextRequest) => {
    const hasCookie = request.cookies.has(SESSION_COOKIE_NAME);
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;

    if (!token) {
      throw new UnauthorizedError("Please sign in to continue.", {
        clearSession: hasCookie,
      });
    }

    const payload = await verifySessionToken(token);
    if (!payload) {
      throw new UnauthorizedError("Please sign in to continue.", {
        clearSession: true,
      });
    }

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
      throw new UnauthorizedError("Please sign in to continue.", {
        clearSession: true,
      });
    }

    return jsonOk<AuthUserResponse>({ user: serializeUser(user) }, 200);
  },
  {
    route: "v1/auth/me",
    fallbackMessage:
      "Something went wrong while loading your session. Please try again.",
  }
);
