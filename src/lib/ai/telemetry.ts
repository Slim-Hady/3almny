import { prisma } from "@/lib/db";
import type { AiTelemetryEntry } from "@/lib/ai/types";

/**
 * Non-blocking AiTelemetry writer. Telemetry failures are intentionally
 * swallowed so database hiccups never block or fail a student study action.
 */
export async function recordAiTelemetry(
  entry: AiTelemetryEntry
): Promise<void> {
  try {
    await prisma.aiTelemetry.create({
      data: {
        lectureId: entry.lectureId ?? null,
        task: entry.task,
        promptVersion: entry.promptVersion,
        model: entry.model,
        provider: entry.provider,
        slideNumber: entry.slideNumber ?? null,
        cacheHit: entry.cacheHit,
        retries: Math.max(0, Math.floor(entry.retries)),
        latencyMs: Math.max(0, Math.round(entry.latencyMs)),
        success: entry.success,
        errorCode: entry.errorCode ?? null,
      },
    });
  } catch {
    // Non-blocking by design.
  }
}

export function recordAiTelemetryNonBlocking(entry: AiTelemetryEntry): void {
  void recordAiTelemetry(entry);
}
