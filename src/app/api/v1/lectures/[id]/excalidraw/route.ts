import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { withErrorHandler } from "@/lib/errors";
import { getExcalidrawStateForUser } from "@/lib/excalidraw/service";

export const runtime = "nodejs";

interface ExcalidrawRouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withErrorHandler<Request, ExcalidrawRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const payload = await getExcalidrawStateForUser(id, user.userId);

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/excalidraw:get",
    fallbackMessage: "Unable to load this Excalidraw whiteboard right now.",
  }
);
