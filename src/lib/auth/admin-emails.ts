import { z } from "zod";

/**
 * Environment-only admin allowlist. Kept free of server imports so session
 * serializers can use it without creating circular dependencies.
 */
const emailEntrySchema = z.string().trim().email().toLowerCase();

export function getAdminEmails(): string[] {
  const raw = (process.env.ADMIN_EMAILS ?? "").trim();
  if (!raw) return [];

  const emails: string[] = [];
  for (const candidate of raw.split(",")) {
    const parsed = emailEntrySchema.safeParse(candidate);
    if (parsed.success) {
      emails.push(parsed.data);
    } else if (candidate.trim().length > 0) {
      console.warn(
        `[admin] Ignoring invalid ADMIN_EMAILS entry "${candidate.trim()}". Use comma-separated email addresses.`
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
