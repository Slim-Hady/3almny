import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { parseValidatedBody, withErrorHandler } from "@/lib/errors";
import { SubmitCheckpointBodySchema } from "@/lib/visual-lesson/schema";
import { submitCheckpointForUser } from "@/lib/visual-lesson/service";

export const runtime = "nodejs";

interface CheckpointRouteContext {
  params: Promise<{ id: string }>;
}

export const POST = withErrorHandler<Request, CheckpointRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = await parseValidatedBody(request, SubmitCheckpointBodySchema);

    const payload = await submitCheckpointForUser(id, user.userId, body);

    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/visual-lesson/checkpoint:post",
    fallbackMessage: "Unable to grade this checkpoint right now.",
  }
);
