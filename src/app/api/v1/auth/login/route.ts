import { setSessionCookie, signSessionToken } from "@/lib/auth/jwt";
import { verifyDummyPassword, verifyPassword } from "@/lib/auth/password";
import { jsonOk, serializeUser } from "@/lib/auth/responses";
import type { AuthUserResponse } from "@/lib/auth/types";
import { loginSchema } from "@/lib/auth/validation";
import { prisma } from "@/lib/db";
import {
  UnauthorizedError,
  parseValidatedBody,
  withErrorHandler,
} from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrorHandler(
  async (request: Request) => {
    const { email, password } = await parseValidatedBody(request, loginSchema);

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
      throw new UnauthorizedError("Invalid email or password.", {
        code: "INVALID_CREDENTIALS",
      });
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedError("Invalid email or password.", {
        code: "INVALID_CREDENTIALS",
      });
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
  },
  {
    route: "v1/auth/login",
    fallbackMessage:
      "Something went wrong while signing in. Please try again.",
  }
);
