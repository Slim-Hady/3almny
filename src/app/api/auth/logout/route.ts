import { clearSessionCookie } from "@/lib/auth/jwt";
import { jsonOk } from "@/lib/auth/responses";
import type { LogoutResponse } from "@/lib/auth/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const response = jsonOk<LogoutResponse>({ ok: true }, 200);
  clearSessionCookie(response);
  return response;
}
