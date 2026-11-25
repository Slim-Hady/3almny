import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/jwt";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Redirect already-authenticated visitors away from auth pages to /library.
  // Keep /library pass-through when unauthenticated so localStorage Demo Mode works.
  if (pathname === "/login" || pathname === "/signup") {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      const payload = await verifySessionToken(token);
      if (payload) {
        return NextResponse.redirect(new URL("/library", request.url), 307);
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/signup"],
};
