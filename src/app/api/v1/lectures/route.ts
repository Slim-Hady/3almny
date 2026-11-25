import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import { withErrorHandler } from "@/lib/errors";
import { serializeLectureSummary } from "@/lib/lectures/types";
import { getR2ConfigStatus } from "@/lib/storage/r2";

export const runtime = "nodejs";

export const GET = withErrorHandler(
  async (request: Request) => {
    const user = await requireAuthenticatedUser(request);

    const lectures = await prisma.lecture.findMany({
      where: { userId: user.userId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(
      {
        lectures: lectures.map(serializeLectureSummary),
        storage: getR2ConfigStatus(),
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  },
  {
    route: "lectures/list",
    fallbackMessage: "Unable to load your lecture library right now.",
  }
);
