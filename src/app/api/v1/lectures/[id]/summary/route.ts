import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { parseValidatedBody, withErrorHandler } from "@/lib/errors";
import { GenerateSummaryRequestSchema } from "@/lib/summary/schema";
import {
  generateLectureSummary,
  getSummaryState,
} from "@/lib/summary/service";

export const runtime = "nodejs";

interface SummaryRouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withErrorHandler<Request, SummaryRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const payload = await getSummaryState(id, user.userId);
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/summary:get",
    fallbackMessage: "Unable to load summaries for this lecture right now.",
  }
);

export const POST = withErrorHandler<Request, SummaryRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = await parseValidatedBody(request, GenerateSummaryRequestSchema);

    const payload = await generateLectureSummary(id, user.userId, body);
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/summary:post",
    fallbackMessage: "Unable to generate the lecture summary right now.",
  }
);
