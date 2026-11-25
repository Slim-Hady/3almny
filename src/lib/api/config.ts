export const API_VERSION = "v1" as const;
export const API_BASE_PATH = `/api/${API_VERSION}` as const;

/**
 * Build a versioned API path under `/api/v1/{endpoint}`.
 * Example: `apiPath("/auth/login")` -> `"/api/v1/auth/login"`.
 */
export function apiPath(endpoint: string): string {
  const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return `${API_BASE_PATH}${normalized}`;
}
