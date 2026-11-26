import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { SaveExcalidrawSessionRequestSchema } from "@/lib/excalidraw/schema";
import { saveExcalidrawSessionForUser } from "@/lib/excalidraw/service";
import type { SaveExcalidrawSessionRequest } from "@/lib/excalidraw/types";

export const runtime = "nodejs";

interface ExcalidrawSessionRouteContext {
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

export const PUT = withErrorHandler<Request, ExcalidrawSessionRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const parsed = SaveExcalidrawSessionRequestSchema.parse(
      await parseJsonObject(request)
    );

    const payload = await saveExcalidrawSessionForUser(
      id,
      user.userId,
      parsed as unknown as SaveExcalidrawSessionRequest
    );

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/excalidraw/session:put",
    fallbackMessage: "Unable to save your whiteboard session right now.",
  }
);
