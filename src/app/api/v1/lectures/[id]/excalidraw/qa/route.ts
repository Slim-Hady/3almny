import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { ExcalidrawQaRequestSchema } from "@/lib/excalidraw/schema";
import { answerExcalidrawQaForUser } from "@/lib/excalidraw/service";

export const runtime = "nodejs";

interface ExcalidrawQaRouteContext {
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

export const POST = withErrorHandler<Request, ExcalidrawQaRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = ExcalidrawQaRequestSchema.parse(await parseJsonObject(request));

    const payload = await answerExcalidrawQaForUser(id, user.userId, body);

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/excalidraw/qa:post",
    fallbackMessage: "Unable to answer your whiteboard question right now.",
  }
);
