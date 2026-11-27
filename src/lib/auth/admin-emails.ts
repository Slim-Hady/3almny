import { z } from "zod";

/**
 * Environment-only admin allowlist. Kept free of server imports so session
 * serializers can use it without creating circular dependencies.
 */
const emailEntrySchema = z.string().trim().email().toLowerCase();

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

export function getAdminEmails(): string[] {
  // Railway/Vercel raw env editors sometimes keep literal quotes from `.env`
  // style pastes. Accept both `ADMIN_EMAILS="a@b.com"` and `a@b.com`.
  const raw = stripWrappingQuotes(process.env.ADMIN_EMAILS ?? "");
  if (!raw) return [];

  const emails: string[] = [];
  for (const candidate of raw.split(",")) {
    const cleaned = stripWrappingQuotes(candidate);
    const parsed = emailEntrySchema.safeParse(cleaned);
    if (parsed.success) {
      emails.push(parsed.data);
    } else if (cleaned.length > 0) {
      console.warn(
        `[admin] Ignoring invalid ADMIN_EMAILS entry "${cleaned}". Use comma-separated email addresses without quotes.`
      );
    }
  }

  return Array.from(new Set(emails));
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getAdminEmails().includes(normalized);
}
