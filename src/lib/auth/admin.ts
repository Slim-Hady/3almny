import { getAdminEmails, isAdminEmail } from "@/lib/auth/admin-emails";
import {
  getSessionPrincipal,
  type AuthenticatedPrincipal,
} from "@/lib/auth/require-auth";
import { prisma } from "@/lib/db";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

/**
 * Admin access is intentionally environment-driven (no public role field):
 * comma-separated account emails in ADMIN_EMAILS. This keeps promotion to
 * admin a deployment decision rather than a database mutation.
 */
export async function requireAdminUser(
  request?: Request
): Promise<AuthenticatedPrincipal> {
  const principal = await getSessionPrincipal(request);

  if (!principal) {
    throw new UnauthorizedError(
      "Please sign in to open the AI Control Room."
    );
  }

  const account = await prisma.user.findUnique({
    where: { id: principal.userId },
    select: { email: true },
  });

  if (!account || !isAdminEmail(account.email)) {
    const configured = getAdminEmails().length > 0;
    throw new ForbiddenError(
      configured
        ? "Admin access only. This account is not listed in ADMIN_EMAILS."
        : "Admin access is not configured on this server. Set ADMIN_EMAILS in the deployment environment and redeploy."
    );
  }

  return principal;
}
