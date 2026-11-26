import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { isDemoLectureId } from "@/lib/demo/demo-visual-lessons";
import { ValidationError, withErrorHandler } from "@/lib/errors";
import { SummaryModeKeySchema } from "@/lib/summary/schema";
import { renderSummaryPdfBuffer } from "@/lib/summary/service";

export const runtime = "nodejs";

interface SummaryPdfRouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withErrorHandler<Request, SummaryPdfRouteContext>(
  async (request, context) => {
    const { id } = await context.params;
    const url = new URL(request.url);
    const rawMode = (url.searchParams.get("mode") ?? "DETAILED")
      .trim()
      .toUpperCase();

    const parsedMode = SummaryModeKeySchema.safeParse(rawMode);
    if (!parsedMode.success) {
      throw new ValidationError("Invalid summary mode. Use DETAILED or FAST.", {
        mode: ["Expected DETAILED or FAST."],
      });
    }

    let userId: string | undefined;
    if (!isDemoLectureId(id)) {
      const user = await requireAuthenticatedUser(request);
      userId = user.userId;
    }

    const { buffer, filename } = await renderSummaryPdfBuffer({
      lectureId: id,
      userId,
      mode: parsedMode.data,
    });

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "no-store",
      },
    });
  },
  {
    route: "lectures/summary/pdf:get",
    fallbackMessage: "Unable to generate the summary PDF right now.",
  }
);
