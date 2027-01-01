import { z } from "zod";

const optionalTrimmedString = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

const authEnvSchema = z.object({
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters long."),
  APP_URL: optionalTrimmedString.refine(
    (value) => {
      if (!value) return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "APP_URL must be a valid http or https URL." }
  ),
  GOOGLE_CLIENT_ID: optionalTrimmedString,
  GOOGLE_CLIENT_SECRET: optionalTrimmedString,
});

export type AuthEnv = z.infer<typeof authEnvSchema>;

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
}

export function getAuthEnv(): AuthEnv {
  const parsed = authEnvSchema.safeParse({
    JWT_SECRET: process.env.JWT_SECRET,
    APP_URL: process.env.APP_URL,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid authentication environment configuration: ${details}`);
  }

  return parsed.data;
}

export function getJwtSecretBytes(): Uint8Array {
  const { JWT_SECRET } = getAuthEnv();
  return new TextEncoder().encode(JWT_SECRET);
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!clientId || !clientSecret) {
    return null;
  }

  return { clientId, clientSecret };
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 2) return trimmed;

  const first = trimmed[0];
  const last = trimmed[trimmed.length - 1];
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return trimmed.slice(1, -1).trim();
  }

  return trimmed;
}

function parseHttpOrigin(value: string | undefined): string | null {
  if (!value) return null;

  try {
    const parsed = new URL(stripWrappingQuotes(value));
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin;
    }
  } catch {
    // Fall through to the request origin when APP_URL is malformed.
  }

  return null;
}

function firstHeaderValue(request: Request, name: string): string | undefined {
  const raw = request.headers.get(name);
  if (!raw) return undefined;

  const first = raw.split(",")[0]?.trim();
  return first && first.length > 0 ? first : undefined;
}

/**
 * Origin of the actual request, honouring reverse-proxy headers. This keeps
 * OAuth working when the deployment domain changes before APP_URL is updated.
 */
export function getRequestOrigin(request: Request): string | null {
  let urlOrigin: string | null = null;
  try {
    urlOrigin = new URL(request.url).origin;
  } catch {
    urlOrigin = null;
  }

  const host =
    firstHeaderValue(request, "x-forwarded-host") ??
    firstHeaderValue(request, "host");

  if (!host) {
    return urlOrigin;
  }

  let proto = firstHeaderValue(request, "x-forwarded-proto");
  if (!proto && urlOrigin) {
    try {
      proto = new URL(urlOrigin).protocol.replace(":", "");
    } catch {
      proto = undefined;
    }
  }
  if (!proto) {
    proto = "https";
  }

  if (proto !== "http" && proto !== "https") {
    return urlOrigin;
  }

  try {
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return urlOrigin;
  }
}

export function getAppOrigin(request: Request): string {
  const configured = parseHttpOrigin(process.env.APP_URL);
  const requestOrigin = getRequestOrigin(request);

  if (!configured) {
    return requestOrigin ?? "http://localhost:3005";
  }

  if (!requestOrigin) {
    return configured;
  }

  if (configured === requestOrigin) {
    return configured;
  }

  try {
    if (
      new URL(configured).host.toLowerCase() ===
      new URL(requestOrigin).host.toLowerCase()
    ) {
      return configured;
    }
  } catch {
    // Fall through to the request origin.
  }

  console.warn(
    `[auth] APP_URL (${configured}) does not match the request origin (${requestOrigin}). Using the request origin for this OAuth flow. Update APP_URL to the current deployment domain.`
  );
  return requestOrigin;
}
