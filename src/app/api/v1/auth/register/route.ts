import { setSessionCookie, signSessionToken } from "@/lib/auth/jwt";
import { hashPassword } from "@/lib/auth/password";
import { jsonOk, serializeUser } from "@/lib/auth/responses";
import type { AuthUserResponse } from "@/lib/auth/types";
import { registerSchema } from "@/lib/auth/validation";
import { prisma } from "@/lib/db";
import {
  ConflictError,
  parseValidatedBody,
  withErrorHandler,
} from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrorHandler(
  async (request: Request) => {
    const { username, email, password } = await parseValidatedBody(
      request,
      registerSchema
    );

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictError(
        "An account with this email already exists.",
        "EMAIL_EXISTS"
      );
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        username,
        email,
        passwordHash,
        provider: "email",
        avatarUrl: null,
      },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
        provider: true,
        createdAt: true,
      },
    });

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      username: user.username,
    });

    const response = jsonOk<AuthUserResponse>(
      { user: serializeUser(user) },
      201
    );
    setSessionCookie(response, token);
    return response;
  },
  {
    route: "v1/auth/register",
    fallbackMessage:
      "Something went wrong while creating your account. Please try again.",
  }
);
