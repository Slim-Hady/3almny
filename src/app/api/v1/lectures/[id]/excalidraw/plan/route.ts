import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { GenerateExcalidrawPlanRequestSchema } from "@/lib/excalidraw/schema";
import { generateExcalidrawPlanForUser } from "@/lib/excalidraw/service";

export const runtime = "nodejs";
export const maxDuration = 300;

interface ExcalidrawPlanRouteContext {
  params: Promise<{ id: string }>;
}

async function parseOptionalPlanBody(
  request: Request
): Promise<{ forceRegenerate: boolean }> {
  const rawText = await request.text();
  if (!rawText.trim()) {
    return { forceRegenerate: false };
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

  return GenerateExcalidrawPlanRequestSchema.parse(parsedJson);
}

export const POST = withErrorHandler<Request, ExcalidrawPlanRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = await parseOptionalPlanBody(request);

    const payload = await generateExcalidrawPlanForUser(id, user.userId, {
      forceRegenerate: body.forceRegenerate,
    });

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/excalidraw/plan:post",
    fallbackMessage: "Unable to generate the Excalidraw teaching plan right now.",
  }
);
