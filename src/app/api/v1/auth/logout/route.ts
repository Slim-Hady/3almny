import { clearSessionCookie } from "@/lib/auth/jwt";
import { jsonOk } from "@/lib/auth/responses";
import type { LogoutResponse } from "@/lib/auth/types";
import { withErrorHandler } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withErrorHandler(
  async () => {
    const response = jsonOk<LogoutResponse>({ ok: true }, 200);
    clearSessionCookie(response);
    return response;
  },
  { route: "v1/auth/logout" }
);
