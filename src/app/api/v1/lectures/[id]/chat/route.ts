import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { parseValidatedBody, withErrorHandler } from "@/lib/errors";
import { SendSlideChatRequestSchema } from "@/lib/slide-chat/schema";
import {
  clearSlideChatHistory,
  getSlideChatHistory,
  sendSlideChatMessage,
} from "@/lib/slide-chat/service";

export const runtime = "nodejs";

interface SlideChatRouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withErrorHandler<Request, SlideChatRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const payload = await getSlideChatHistory(id, user.userId);
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/chat:get",
    fallbackMessage: "Unable to load slide chat history right now.",
  }
);

export const POST = withErrorHandler<Request, SlideChatRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;
    const body = await parseValidatedBody(request, SendSlideChatRequestSchema);

    const payload = await sendSlideChatMessage(id, user.userId, {
      ...body,
      activeSlideNumber: body.activeSlideNumber ?? 1,
    });
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/chat:post",
    fallbackMessage: "Unable to answer your question right now.",
  }
);

export const DELETE = withErrorHandler<Request, SlideChatRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const payload = await clearSlideChatHistory(id, user.userId);
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/chat:delete",
    fallbackMessage: "Unable to clear slide chat history right now.",
  }
);
