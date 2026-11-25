import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { clearOAuthStateCookie, clearSessionCookie } from "@/lib/auth/jwt";
import { formatZodFieldErrors } from "@/lib/auth/responses";
import { AppError, RedirectError, ValidationError } from "@/lib/errors/app-error";

export interface ErrorHandlerOptions {
  /** Short label used in server logs, e.g. "auth/register". */
  route?: string;
  /** Safe user-facing fallback message for unexpected 500 errors. */
  fallbackMessage?: string;
  /** Optional custom handler for unexpected errors (e.g. OAuth redirect routes). */
  onUnexpectedError?: (error: unknown) => NextResponse;
}

type RouteHandler<TRequest extends Request, TContext> = (
  request: TRequest,
  context: TContext
) => Promise<NextResponse | Response> | NextResponse | Response;

function buildJsonErrorResponse(
  code: string,
  message: string,
  status: number,
  fieldErrors?: Record<string, string[]>
): NextResponse {
  const hasFieldErrors =
    fieldErrors !== undefined && Object.keys(fieldErrors).length > 0;

  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(hasFieldErrors ? { fieldErrors } : {}),
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

function mapPrismaError(
  error: Prisma.PrismaClientKnownRequestError
): NextResponse | null {
  if (error.code === "P2002") {
    const metaText = JSON.stringify(error.meta ?? "").toLowerCase();

    if (metaText.includes("email")) {
      return buildJsonErrorResponse(
        "EMAIL_EXISTS",
        "An account with this email already exists.",
        409
      );
    }

    return buildJsonErrorResponse(
      "CONFLICT",
      "A record with these details already exists.",
      409
    );
  }

  if (error.code === "P2025") {
    return buildJsonErrorResponse(
      "NOT_FOUND",
      "The requested resource was not found.",
      404
    );
  }

  if (error.code === "P2003") {
    return buildJsonErrorResponse(
      "BAD_REQUEST",
      "Invalid reference in request.",
      400
    );
  }

  return null;
}

/**
 * Central error translator used by `withErrorHandler` so API routes never need
 * repetitive try/catch blocks.
 */
export function handleApiError(
  error: unknown,
  options: ErrorHandlerOptions = {}
): NextResponse {
  const tag = options.route ? `[api:${options.route}]` : "[api]";

  if (error instanceof RedirectError) {
    if (error.logReason) {
      if (error.logDetail !== undefined) {
        console.error(`${tag} ${error.logReason}`, error.logDetail);
      } else {
        console.error(`${tag} ${error.logReason}`);
      }
    }

    const response = new NextResponse(null, {
      status: error.status,
      headers: {
        Location: error.location,
        "Cache-Control": "no-store",
      },
    });
    if (error.clearOAuthState) {
      clearOAuthStateCookie(response);
    }
    if (error.clearSession) {
      clearSessionCookie(response);
    }
    return response;
  }

  if (error instanceof AppError) {
    const response = buildJsonErrorResponse(
      error.code,
      error.message,
      error.status,
      error.fieldErrors
    );
    if (error.clearSession) {
      clearSessionCookie(response);
    }
    if (error.clearOAuthState) {
      clearOAuthStateCookie(response);
    }
    return response;
  }

  if (error instanceof ZodError) {
    return buildJsonErrorResponse(
      "VALIDATION_ERROR",
      "Please fix the highlighted fields.",
      400,
      formatZodFieldErrors(error)
    );
  }

  if (error instanceof SyntaxError) {
    return buildJsonErrorResponse(
      "VALIDATION_ERROR",
      "Invalid JSON request body.",
      400
    );
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const mapped = mapPrismaError(error);
    if (mapped) {
      return mapped;
    }
  }

  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError
  ) {
    console.error(`${tag} Database unavailable:`, error);
    if (options.onUnexpectedError) {
      return options.onUnexpectedError(error);
    }
    return buildJsonErrorResponse(
      "SERVICE_UNAVAILABLE",
      "Database is temporarily unavailable. Please try again.",
      503
    );
  }

  console.error(`${tag} Unhandled error:`, error);

  if (options.onUnexpectedError) {
    return options.onUnexpectedError(error);
  }

  return buildJsonErrorResponse(
    "INTERNAL_ERROR",
    options.fallbackMessage ??
      "Something went wrong. Please try again.",
    500
  );
}

/**
 * Higher-order wrapper for Next.js App Router API route handlers.
 * Any thrown AppError, RedirectError, ZodError, Prisma error, or unexpected
 * exception is caught and normalized into a consistent HTTP response.
 */
export function withErrorHandler<
  TRequest extends Request = Request,
  TContext = unknown,
>(
  handler: RouteHandler<TRequest, TContext>,
  options: ErrorHandlerOptions = {}
) {
  return async (
    request: TRequest,
    context: TContext
  ): Promise<NextResponse | Response> => {
    try {
      return await handler(request, context);
    } catch (error) {
      return handleApiError(error, options);
    }
  };
}

/**
 * Parse a JSON object request body and validate it with a Zod schema.
 * Throws ValidationError / ZodError for `withErrorHandler` to format cleanly.
 */
export async function parseValidatedBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ValidationError("Invalid JSON request body.");
  }

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ValidationError("Invalid JSON request body.");
  }

  return schema.parse(raw);
}
