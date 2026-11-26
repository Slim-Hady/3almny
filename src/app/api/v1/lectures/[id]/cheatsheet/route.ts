import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { GenerateCheatSheetRequestSchema } from "@/lib/cheatsheet/schema";
import {
  generateLectureCheatSheet,
  getCheatSheet,
} from "@/lib/cheatsheet/service";
import { withErrorHandler } from "@/lib/errors";

export const runtime = "nodejs";

interface CheatSheetRouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withErrorHandler<Request, CheatSheetRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const payload = await getCheatSheet(id, user.userId);
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/cheatsheet:get",
    fallbackMessage: "Unable to load the cheat sheet for this lecture right now.",
  }
);

export const POST = withErrorHandler<Request, CheatSheetRouteContext>(
  async (request, context) => {
    const user = await requireAuthenticatedUser(request);
    const { id } = await context.params;

    const rawText = await request.text();
    const rawJson = rawText.trim().length > 0 ? JSON.parse(rawText) : {};
    const body = GenerateCheatSheetRequestSchema.parse(rawJson);

    const payload = await generateLectureCheatSheet(
      id,
      user.userId,
      body.forceRegenerate
    );
    return NextResponse.json(payload, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  },
  {
    route: "lectures/cheatsheet:post",
    fallbackMessage: "Unable to generate the colorful cheat sheet right now.",
  }
);
