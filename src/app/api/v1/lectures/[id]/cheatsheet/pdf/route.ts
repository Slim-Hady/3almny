import { requireAuthenticatedUser } from "@/lib/auth/require-auth";
import { renderCheatSheetPdfBuffer } from "@/lib/cheatsheet/service";
import { isDemoLectureId } from "@/lib/demo/demo-visual-lessons";
import { withErrorHandler } from "@/lib/errors";

export const runtime = "nodejs";

interface CheatSheetPdfRouteContext {
  params: Promise<{ id: string }>;
}

export const GET = withErrorHandler<Request, CheatSheetPdfRouteContext>(
  async (request, context) => {
    const { id } = await context.params;

    let userId: string | undefined;
    if (!isDemoLectureId(id)) {
      const user = await requireAuthenticatedUser(request);
      userId = user.userId;
    }

    const { buffer, filename } = await renderCheatSheetPdfBuffer({
      lectureId: id,
      userId,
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
    route: "lectures/cheatsheet/pdf:get",
    fallbackMessage: "Unable to generate the cheat sheet PDF right now.",
  }
);
