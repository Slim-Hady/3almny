import type {
  AdminOverviewResponse,
  AdminRangeKey,
} from "@/lib/admin/types";
import { apiPath } from "@/lib/api/config";

export type AdminClientResult =
  | { ok: true; data: AdminOverviewResponse }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
    };

export async function fetchAdminOverview(
  range: AdminRangeKey,
  signal?: AbortSignal
): Promise<AdminClientResult> {
  try {
    const response = await fetch(
      `${apiPath("/admin/overview")}?range=${encodeURIComponent(range)}`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal,
      }
    );

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (response.ok && payload && typeof payload === "object") {
      return { ok: true, data: payload as AdminOverviewResponse };
    }

    const errorPayload =
      payload && typeof payload === "object"
        ? (payload as { error?: { code?: unknown; message?: unknown } }).error
        : undefined;

    return {
      ok: false,
      status: response.status,
      code:
        typeof errorPayload?.code === "string"
          ? errorPayload.code
          : response.status === 403
            ? "FORBIDDEN"
            : "ADMIN_OVERVIEW_FAILED",
      message:
        typeof errorPayload?.message === "string"
          ? errorPayload.message
          : "Could not load the AI Control Room stats. Please try again.",
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message:
        "Could not reach the server. Check your connection and try again.",
    };
  }
}
