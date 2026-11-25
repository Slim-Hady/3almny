import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { parseValidatedBody, withErrorHandler } from "@/lib/errors";
import { UpdateProgressBodySchema } from "@/lib/visual-lesson/schema";
import { updateVisualLessonProgressForUser } from "@/lib/visual-lesson/service";

export const runtime = "nodejs";

interface ProgressRouteContext {
  params: Promise<{ id: string }>;
}

export const PATCH = withErrorHandler<Request, ProgressRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = await parseValidatedBody(request, UpdateProgressBodySchema);

    const payload = await updateVisualLessonProgressForUser(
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
    route: "lectures/visual-lesson/progress:patch",
    fallbackMessage: "Unable to save your study progress right now.",
  }
);
