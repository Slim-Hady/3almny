import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { apiPath } from "@/lib/api/config";
import { getAppOrigin, getGoogleOAuthConfig } from "@/lib/auth/env";
import { setOAuthStateCookie } from "@/lib/auth/jwt";
import {
  RedirectError,
  ServiceUnavailableError,
  withErrorHandler,
} from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";

export const GET = withErrorHandler(
  async (request: Request) => {
    const oauthConfig = getGoogleOAuthConfig();

    if (!oauthConfig) {
      const accept = (request.headers.get("accept") ?? "").toLowerCase();
      const wantsJson =
        accept.includes("application/json") && !accept.includes("text/html");

      if (wantsJson) {
        throw new ServiceUnavailableError(
          "Google sign-in is not configured on this server.",
          "OAUTH_NOT_CONFIGURED"
        );
      }

      throw new RedirectError("/login?error=oauth_not_configured");
    }

    const appOrigin = getAppOrigin(request);
    const expectedHost = new URL(appOrigin).host.toLowerCase();
    const incomingHost = (
      request.headers.get("x-forwarded-host") ?? request.headers.get("host")
    )
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();

    if (incomingHost && incomingHost !== expectedHost) {
      throw new RedirectError(`${appOrigin}${apiPath("/auth/google")}`);
    }

    const state = randomBytes(32).toString("hex");
    const redirectUri = `${appOrigin}${apiPath("/auth/google/callback")}`;

    const authUrl = new URL(GOOGLE_AUTH_ENDPOINT);
    authUrl.searchParams.set("client_id", oauthConfig.clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("prompt", "select_account");

    const response = new NextResponse(null, {
      status: 302,
      headers: {
        Location: authUrl.toString(),
        "Cache-Control": "no-store",
      },
    });
    setOAuthStateCookie(response, state);
    return response;
  },
  { route: "v1/auth/google" }
);
