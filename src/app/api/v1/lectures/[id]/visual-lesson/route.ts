import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { GenerateVisualLessonBodySchema } from "@/lib/visual-lesson/schema";
import {
  generateVisualLessonForUser,
  getVisualLessonForUser,
} from "@/lib/visual-lesson/service";

export const runtime = "nodejs";
export const maxDuration = 300;

interface VisualLessonRouteContext {
  params: Promise<{ id: string }>;
}

async function parseOptionalGenerateBody(
  request: Request
): Promise<{ force: boolean }> {
  const rawText = await request.text();
  if (!rawText.trim()) {
    return { force: false };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new ValidationError("Invalid JSON request body.");
  }

  if (
    parsedJson === null ||
    typeof parsedJson !== "object" ||
    Array.isArray(parsedJson)
  ) {
    throw new ValidationError("Invalid JSON request body.");
  }

  return GenerateVisualLessonBodySchema.parse(parsedJson);
}

export const GET = withErrorHandler<Request, VisualLessonRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const payload = await getVisualLessonForUser(id, user.userId);

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/visual-lesson:get",
    fallbackMessage: "Unable to load this visual lesson right now.",
  }
);

export const POST = withErrorHandler<Request, VisualLessonRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = await parseOptionalGenerateBody(request);

    const payload = await generateVisualLessonForUser(id, user.userId, {
      force: body.force,
    });

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/visual-lesson:post",
    fallbackMessage: "Unable to generate this visual lesson right now.",
  }
);
