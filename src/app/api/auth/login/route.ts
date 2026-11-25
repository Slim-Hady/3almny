import { setSessionCookie, signSessionToken } from "@/lib/auth/jwt";
import { verifyDummyPassword, verifyPassword } from "@/lib/auth/password";
import {
  formatZodFieldErrors,
  jsonError,
  jsonOk,
  parseJsonBody,
  serializeUser,
} from "@/lib/auth/responses";
import type { AuthUserResponse } from "@/lib/auth/types";
import { loginSchema } from "@/lib/auth/validation";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return jsonError("VALIDATION_ERROR", "Invalid JSON request body.", 400);
  }

  const parsed = loginSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please fix the highlighted fields.",
      400,
      formatZodFieldErrors(parsed.error)
    );
  }

  const { email, password } = parsed.data;

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        username: true,
        email: true,
        passwordHash: true,
        avatarUrl: true,
        provider: true,
        createdAt: true,
      },
    });

    if (!user || !user.passwordHash) {
      await verifyDummyPassword(password);
      return jsonError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      return jsonError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
    }

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      username: user.username,
    });

    const response = jsonOk<AuthUserResponse>(
      { user: serializeUser(user) },
      200
    );
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    console.error("[auth/login] Failed to authenticate user:", error);
    return jsonError(
      "INTERNAL_ERROR",
      "Something went wrong while signing in. Please try again.",
      500
    );
  }
}
