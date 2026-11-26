import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { ExcalidrawGradeRequestSchema } from "@/lib/excalidraw/schema";
import { gradeExcalidrawSubmissionForUser } from "@/lib/excalidraw/service";

export const runtime = "nodejs";
export const maxDuration = 300;

interface ExcalidrawGradeRouteContext {
  params: Promise<{ id: string }>;
}

async function parseJsonObject(request: Request): Promise<unknown> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ValidationError("Invalid JSON request body.");
  }

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ValidationError("Invalid JSON request body.");
  }

  return raw;
}

export const POST = withErrorHandler<Request, ExcalidrawGradeRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = ExcalidrawGradeRequestSchema.parse(
      await parseJsonObject(request)
    );

    const payload = await gradeExcalidrawSubmissionForUser(
      id,
      user.userId,
      body
    );

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/excalidraw/grade:post",
    fallbackMessage: "Unable to grade your whiteboard submission right now.",
  }
);
