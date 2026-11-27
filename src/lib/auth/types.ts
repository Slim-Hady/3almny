export type AuthProvider = "email" | "google";

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  provider: AuthProvider;
  createdAt: string; // ISO-8601 UTC string
  /** True when the account email is listed in ADMIN_EMAILS. */
  isAdmin?: boolean;
  isDemo?: false;
}

export interface DemoUser {
  id: "demo-guest";
  username: "Demo Student";
  email: "demo@3almny.local";
  isDemo: true;
}

export type SessionUser = AuthUser | DemoUser;

export interface JwtSessionPayload {
  sub: string;
  email: string;
  username: string;
}

export interface RegisterInput {
  username: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthUserResponse {
  user: AuthUser;
}

export interface LogoutResponse {
  ok: true;
}

export type AuthErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "EMAIL_EXISTS"
  | "UNAUTHORIZED"
  | "OAUTH_NOT_CONFIGURED"
  | "OAUTH_FAILED"
  | "INTERNAL_ERROR";

export interface AuthErrorResponse {
  error: {
    code: AuthErrorCode;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export const DEMO_MODE_STORAGE_KEY = "almny_demo_mode" as const;

export const DEMO_USER: DemoUser = {
  id: "demo-guest",
  username: "Demo Student",
  email: "demo@3almny.local",
  isDemo: true,
};
