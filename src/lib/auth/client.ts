import { apiPath } from "@/lib/api/config";
import {
  DEMO_MODE_STORAGE_KEY,
  type AuthErrorCode,
  type AuthErrorResponse,
  type AuthUserResponse,
  type LoginInput,
  type LogoutResponse,
  type RegisterInput,
} from "@/lib/auth/types";

export interface AuthClientSuccess<T> {
  ok: true;
  status: number;
  data: T;
}

export interface AuthClientFailure {
  ok: false;
  status: number;
  error: AuthErrorResponse["error"];
}

export type AuthClientResult<T> = AuthClientSuccess<T> | AuthClientFailure;

const NETWORK_ERROR_PAYLOAD: AuthErrorResponse["error"] = {
  code: "INTERNAL_ERROR",
  message: "Could not reach the server. Check your connection and try again.",
};

function isAuthErrorPayload(value: unknown): value is AuthErrorResponse {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (!candidate.error || typeof candidate.error !== "object") return false;
  const err = candidate.error as Record<string, unknown>;
  return typeof err.code === "string" && typeof err.message === "string";
}

function fallbackErrorForStatus(status: number): AuthErrorResponse["error"] {
  let code: AuthErrorCode = "INTERNAL_ERROR";
  let message = "Something went wrong. Please try again.";

  if (status === 400) {
    code = "VALIDATION_ERROR";
    message = "Please fix the highlighted fields.";
  } else if (status === 401) {
    code = "UNAUTHORIZED";
    message = "Please sign in to continue.";
  } else if (status === 409) {
    code = "EMAIL_EXISTS";
    message = "An account with this email already exists.";
  } else if (status === 503) {
    code = "OAUTH_NOT_CONFIGURED";
    message = "Google sign-in is not configured on this server.";
  }

  return { code, message };
}

async function requestAuth<T>(
  path: string,
  init: RequestInit = {}
): Promise<AuthClientResult<T>> {
  try {
    const response = await fetch(path, {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });

    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (response.ok) {
      if (parsed === null || typeof parsed !== "object") {
        return {
          ok: false,
          status: response.status,
          error: fallbackErrorForStatus(500),
        };
      }
      return {
        ok: true,
        status: response.status,
        data: parsed as T,
      };
    }

    if (isAuthErrorPayload(parsed)) {
      return {
        ok: false,
        status: response.status,
        error: parsed.error,
      };
    }

    return {
      ok: false,
      status: response.status,
      error: fallbackErrorForStatus(response.status),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: NETWORK_ERROR_PAYLOAD,
    };
  }
}

export function registerAccount(
  input: RegisterInput
): Promise<AuthClientResult<AuthUserResponse>> {
  return requestAuth<AuthUserResponse>(apiPath("/auth/register"), {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function loginAccount(
  input: LoginInput
): Promise<AuthClientResult<AuthUserResponse>> {
  return requestAuth<AuthUserResponse>(apiPath("/auth/login"), {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function logoutAccount(): Promise<AuthClientResult<LogoutResponse>> {
  return requestAuth<LogoutResponse>(apiPath("/auth/logout"), {
    method: "POST",
  });
}

export function fetchCurrentUser(): Promise<AuthClientResult<AuthUserResponse>> {
  return requestAuth<AuthUserResponse>(apiPath("/auth/me"), {
    method: "GET",
  });
}

/* Safe browser localStorage helpers for Demo Mode (almny_demo_mode) */

export function readDemoModeFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(DEMO_MODE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function enableDemoModeFlag(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_MODE_STORAGE_KEY, "true");
  } catch {
    // Ignore storage quota or privacy mode errors cleanly
  }
}

export function clearDemoModeFlag(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}
