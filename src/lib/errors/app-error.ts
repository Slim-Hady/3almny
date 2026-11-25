export interface AppErrorOptions {
  code: string;
  status: number;
  message: string;
  fieldErrors?: Record<string, string[]>;
  clearSession?: boolean;
  clearOAuthState?: boolean;
  isOperational?: boolean;
  cause?: unknown;
}

export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly fieldErrors?: Record<string, string[]>;
  public readonly clearSession: boolean;
  public readonly clearOAuthState: boolean;
  public readonly isOperational: boolean;

  constructor(options: AppErrorOptions) {
    super(options.message, { cause: options.cause });
    this.name = new.target.name;
    this.code = options.code;
    this.status = options.status;
    this.fieldErrors = options.fieldErrors;
    this.clearSession = options.clearSession ?? false;
    this.clearOAuthState = options.clearOAuthState ?? false;
    this.isOperational = options.isOperational ?? true;
  }
}

export class ValidationError extends AppError {
  constructor(
    message = "Please fix the highlighted fields.",
    fieldErrors?: Record<string, string[]>
  ) {
    super({
      code: "VALIDATION_ERROR",
      status: 400,
      message,
      fieldErrors,
    });
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Bad request.", code = "BAD_REQUEST") {
    super({
      code,
      status: 400,
      message,
    });
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = "Please sign in to continue.",
    options?: { code?: string; clearSession?: boolean }
  ) {
    super({
      code: options?.code ?? "UNAUTHORIZED",
      status: 401,
      message,
      clearSession: options?.clearSession ?? false,
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action.") {
    super({
      code: "FORBIDDEN",
      status: 403,
      message,
    });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "The requested resource was not found.") {
    super({
      code: "NOT_FOUND",
      status: 404,
      message,
    });
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists.", code = "CONFLICT") {
    super({
      code,
      status: 409,
      message,
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message = "Service is temporarily unavailable. Please try again.",
    code = "SERVICE_UNAVAILABLE"
  ) {
    super({
      code,
      status: 503,
      message,
    });
  }
}

export interface RedirectErrorOptions {
  status?: 302 | 303 | 307;
  clearSession?: boolean;
  clearOAuthState?: boolean;
  logReason?: string;
  logDetail?: unknown;
}

/**
 * Control-flow error for redirect-based endpoints (e.g. OAuth callbacks)
 * so routes can throw instead of duplicating try/catch + cookie-clearing boilerplate.
 */
export class RedirectError extends Error {
  public readonly location: string;
  public readonly status: 302 | 303 | 307;
  public readonly clearSession: boolean;
  public readonly clearOAuthState: boolean;
  public readonly logReason?: string;
  public readonly logDetail?: unknown;

  constructor(location: string, options: RedirectErrorOptions = {}) {
    super(options.logReason ?? `Redirect to ${location}`);
    this.name = "RedirectError";
    this.location = location;
    this.status = options.status ?? 302;
    this.clearSession = options.clearSession ?? false;
    this.clearOAuthState = options.clearOAuthState ?? false;
    this.logReason = options.logReason;
    this.logDetail = options.logDetail;
  }
}
