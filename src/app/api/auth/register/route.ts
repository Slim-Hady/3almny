import { Prisma } from "@/generated/prisma/client";
import { setSessionCookie, signSessionToken } from "@/lib/auth/jwt";
import { hashPassword } from "@/lib/auth/password";
import {
  formatZodFieldErrors,
  jsonError,
  jsonOk,
  parseJsonBody,
  serializeUser,
} from "@/lib/auth/responses";
import type { AuthUserResponse } from "@/lib/auth/types";
import { registerSchema } from "@/lib/auth/validation";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function POST(request: Request) {
  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return jsonError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }

  const parsed = registerSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please fix the highlighted fields.",
      400,
      formatZodFieldErrors(parsed.error)
    );
  }

  const { username, email, password } = parsed.data;

  try {
    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      return jsonError(
        "EMAIL_EXISTS",
        "An account with this email already exists.",
        409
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
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return jsonError(
        "EMAIL_EXISTS",
        "An account with this email already exists.",
        409
      );
    }

    console.error("[auth/register] Failed to register user:", error);
    return jsonError(
      "INTERNAL_ERROR",
      "Something went wrong while creating your account. Please try again.",
      500
    );
  }
}
