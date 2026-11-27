import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { isAdminEmail } from "@/lib/auth/admin-emails";
import type {
  AuthErrorCode,
  AuthErrorResponse,
  AuthProvider,
  AuthUser,
} from "@/lib/auth/types";

export interface SerializableUser {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  provider: AuthProvider;
  createdAt: Date;
}

export function serializeUser(user: SerializableUser): AuthUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl ?? null,
    provider: user.provider,
    createdAt: user.createdAt.toISOString(),
    isAdmin: isAdminEmail(user.email),
  };
}

export function jsonOk<T>(data: T, status = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export function jsonError(
  code: AuthErrorCode,
  message: string,
  status: number,
  fieldErrors?: Record<string, string[]>
): NextResponse<AuthErrorResponse> {
  const hasFieldErrors =
    fieldErrors !== undefined && Object.keys(fieldErrors).length > 0;

  const body: AuthErrorResponse = {
    error: {
      code,
      message,
      ...(hasFieldErrors ? { fieldErrors } : {}),
    },
  };

  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export function formatZodFieldErrors(error: ZodError): Record<string, string[]> {
  const flattened = error.flatten().fieldErrors;
  const fieldErrors: Record<string, string[]> = {};

  for (const [field, messages] of Object.entries(flattened)) {
    if (messages && messages.length > 0) {
      fieldErrors[field] = messages;
    }
  }

  return fieldErrors;
}

export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false }> {
  try {
    const data: unknown = await request.json();
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false };
    }
    return { ok: true, data };
  } catch {
    return { ok: false };
  }
}
