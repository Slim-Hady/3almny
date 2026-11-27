import type { NextRequest } from "next/server";
import { z } from "zod";
import { getAdminOverview } from "@/lib/admin/service";
import { ADMIN_RANGE_KEYS } from "@/lib/admin/types";
import { requireAdminUser } from "@/lib/auth/admin";
import { jsonOk } from "@/lib/auth/responses";
import { withErrorHandler } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  range: z.enum(ADMIN_RANGE_KEYS).default("30d"),
});

export const GET = withErrorHandler(
  async (request: NextRequest) => {
    await requireAdminUser(request);

    const { range } = querySchema.parse({
      range: request.nextUrl.searchParams.get("range") ?? undefined,
    });

    const overview = await getAdminOverview(range);
    return jsonOk(overview, 200);
  },
  {
    route: "v1/admin/overview",
    fallbackMessage:
      "The AI Control Room could not load its stats. Please try again.",
  }
);
