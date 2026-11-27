import { Prisma } from "@/generated/prisma/client";
import {
  ADMIN_FEATURES,
  getAdminFeatureDefinition,
  getAdminFeatureOrder,
} from "@/lib/admin/feature-registry";
import type {
  AdminDailyPoint,
  AdminFeatureModelStats,
  AdminFeatureStats,
  AdminKpis,
  AdminModelStats,
  AdminOverviewResponse,
  AdminRangeInfo,
  AdminRangeKey,
} from "@/lib/admin/types";
import { resolveCostUsd } from "@/lib/ai/pricing";
import type { TokenUsage } from "@/lib/ai/types";
import { prisma } from "@/lib/db";

const RANGE_DAYS: Record<AdminRangeKey, number | null> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  all: null,
};

const RANGE_LABELS: Record<AdminRangeKey, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  all: "All time",
};

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

export function resolveAdminRange(key: AdminRangeKey): AdminRangeInfo {
  const days = RANGE_DAYS[key];
  const today = startOfUtcDay(new Date());
  const since = days
    ? new Date(today.getTime() - (days - 1) * 24 * 60 * 60 * 1000)
    : null;

  return {
    key,
    label: RANGE_LABELS[key],
    days,
    since: since ? since.toISOString() : null,
  };
}

interface DailyRow {
  day: string;
  model: string;
  provider: string;
  requests: number;
  generations: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  costUsd: number;
}

function usageFromSums(
  sums: {
    inputTokens: number | null;
    outputTokens: number | null;
    cachedInputTokens: number | null;
    costUsd: number | null;
  },
  estimated = false
): TokenUsage {
  return {
    inputTokens: Math.max(0, Math.round(sums.inputTokens ?? 0)),
    outputTokens: Math.max(0, Math.round(sums.outputTokens ?? 0)),
    cachedInputTokens: Math.max(0, Math.round(sums.cachedInputTokens ?? 0)),
    costUsd: Math.max(0, sums.costUsd ?? 0),
    estimated,
  };
}

function addFeatureModelStat(
  map: Map<string, AdminFeatureModelStats>,
  group: {
    model: string;
    provider: string;
    count: number;
    totalTokens: number;
    costUsd: number;
  }
): void {
  const key = `${group.provider}:${group.model}`;
  const existing = map.get(key);
  if (existing) {
    existing.requests += group.count;
    existing.totalTokens += group.totalTokens;
    existing.costUsd += group.costUsd;
    return;
  }

  map.set(key, {
    model: group.model,
    provider: group.provider,
    requests: group.count,
    totalTokens: group.totalTokens,
    costUsd: group.costUsd,
  });
}

function buildDailySeries(
  range: AdminRangeInfo,
  rows: DailyRow[]
): AdminDailyPoint[] {
  const points = new Map<string, AdminDailyPoint>();

  for (const row of rows) {
    const usage = usageFromSums(row);
    const costUsd = resolveCostUsd(row.model, usage);
    const existing = points.get(row.day);
    if (existing) {
      existing.requests += row.requests;
      existing.generations += row.generations;
      existing.totalTokens += usage.inputTokens + usage.outputTokens;
      existing.costUsd += costUsd;
    } else {
      points.set(row.day, {
        date: row.day,
        requests: row.requests,
        generations: row.generations,
        totalTokens: usage.inputTokens + usage.outputTokens,
        costUsd,
      });
    }
  }

  if (!range.since) {
    return Array.from(points.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }

  const since = new Date(range.since);
  const cursor = startOfUtcDay(since);
  const today = startOfUtcDay(new Date());
  const filled: AdminDailyPoint[] = [];

  while (cursor.getTime() <= today.getTime()) {
    const key = cursor.toISOString().slice(0, 10);
    filled.push(
      points.get(key) ?? {
        date: key,
        requests: 0,
        generations: 0,
        totalTokens: 0,
        costUsd: 0,
      }
    );
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return filled;
}

export async function getAdminOverview(
  rangeKey: AdminRangeKey
): Promise<AdminOverviewResponse> {
  const range = resolveAdminRange(rangeKey);
  const since = range.since ? new Date(range.since) : null;
  const where = since ? { createdAt: { gte: since } } : {};

  const [
    telemetryGroups,
    dailyRows,
    users,
    lectures,
    slides,
    visualLessons,
    summaries,
    cheatSheets,
    whiteboardPlans,
    whiteboardSessions,
    chatMessages,
  ] = await Promise.all([
    prisma.aiTelemetry.groupBy({
      by: ["task", "model", "provider", "success", "cacheHit", "usageEstimated"],
      where,
      _count: { _all: true },
      _sum: {
        inputTokens: true,
        outputTokens: true,
        cachedInputTokens: true,
        costUsd: true,
        latencyMs: true,
      },
      _max: { createdAt: true },
    }),
    since
      ? prisma.$queryRaw<DailyRow[]>(Prisma.sql`
          SELECT
            to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS "day",
            "model" AS "model",
            "provider" AS "provider",
            COUNT(*)::int AS "requests",
            COUNT(*) FILTER (
              WHERE "success" = true
                AND "cacheHit" = false
                AND "provider" <> 'short_circuit'
            )::int AS "generations",
            COALESCE(SUM("inputTokens"), 0)::double precision AS "inputTokens",
            COALESCE(SUM("outputTokens"), 0)::double precision AS "outputTokens",
            COALESCE(SUM("cachedInputTokens"), 0)::double precision AS "cachedInputTokens",
            COALESCE(SUM("costUsd"), 0)::double precision AS "costUsd"
          FROM "AiTelemetry"
          WHERE "createdAt" >= ${since}
          GROUP BY 1, 2, 3
          ORDER BY 1 ASC
        `)
      : prisma.$queryRaw<DailyRow[]>(Prisma.sql`
          SELECT
            to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS "day",
            "model" AS "model",
            "provider" AS "provider",
            COUNT(*)::int AS "requests",
            COUNT(*) FILTER (
              WHERE "success" = true
                AND "cacheHit" = false
                AND "provider" <> 'short_circuit'
            )::int AS "generations",
            COALESCE(SUM("inputTokens"), 0)::double precision AS "inputTokens",
            COALESCE(SUM("outputTokens"), 0)::double precision AS "outputTokens",
            COALESCE(SUM("cachedInputTokens"), 0)::double precision AS "cachedInputTokens",
            COALESCE(SUM("costUsd"), 0)::double precision AS "costUsd"
          FROM "AiTelemetry"
          GROUP BY 1, 2, 3
          ORDER BY 1 ASC
        `),
    prisma.user.count(),
    prisma.lecture.count(),
    prisma.slide.count(),
    prisma.visualLesson.count(),
    prisma.lectureSummary.count(),
    prisma.lectureCheatSheet.count(),
    prisma.excalidrawPlan.count(),
    prisma.excalidrawSession.count(),
    prisma.slideChatMessage.count(),
  ]);

  interface MutableFeature extends AdminFeatureStats {
    latencyTotal: number;
    latencyCount: number;
    modelMap: Map<string, AdminFeatureModelStats>;
  }

  const features = new Map<string, MutableFeature>();
  for (const definition of ADMIN_FEATURES) {
    features.set(definition.task, {
      ...definition,
      requests: 0,
      generations: 0,
      cacheHits: 0,
      failures: 0,
      inputTokens: 0,
      outputTokens: 0,
      cachedInputTokens: 0,
      totalTokens: 0,
      costUsd: 0,
      avgLatencyMs: 0,
      lastUsedAt: null,
      models: [],
      latencyTotal: 0,
      latencyCount: 0,
      modelMap: new Map(),
    });
  }

  const models = new Map<
    string,
    {
      model: string;
      provider: string;
      requests: number;
      generations: number;
      totalTokens: number;
      costUsd: number;
    }
  >();

  let totalRequests = 0;
  let totalGenerations = 0;
  let totalCacheHits = 0;
  let totalFailures = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let cachedInputTokens = 0;
  let spentUsd = 0;
  let generationLatencyTotal = 0;
  let trackedRequests = 0;
  let estimatedRequests = 0;

  for (const group of telemetryGroups) {
    const count = group._count._all;
    const usage = usageFromSums(group._sum, group.usageEstimated);
    const totalTokens = usage.inputTokens + usage.outputTokens;
    const costUsd = resolveCostUsd(group.model, usage);
    const isGeneration =
      group.success &&
      !group.cacheHit &&
      group.provider !== "short_circuit";

    totalRequests += count;
    totalCacheHits += group.cacheHit ? count : 0;
    totalFailures += group.success ? 0 : count;
    totalGenerations += isGeneration ? count : 0;
    inputTokens += usage.inputTokens;
    outputTokens += usage.outputTokens;
    cachedInputTokens += usage.cachedInputTokens;
    spentUsd += costUsd;
    if (isGeneration) {
      generationLatencyTotal += group._sum.latencyMs ?? 0;
    }
    if (usage.inputTokens + usage.outputTokens > 0) {
      trackedRequests += count;
    }
    if (group.usageEstimated) {
      estimatedRequests += count;
    }

    let feature = features.get(group.task);
    if (!feature) {
      const definition = getAdminFeatureDefinition(group.task);
      feature = {
        ...definition,
        requests: 0,
        generations: 0,
        cacheHits: 0,
        failures: 0,
        inputTokens: 0,
        outputTokens: 0,
        cachedInputTokens: 0,
        totalTokens: 0,
        costUsd: 0,
        avgLatencyMs: 0,
        lastUsedAt: null,
        models: [],
        latencyTotal: 0,
        latencyCount: 0,
        modelMap: new Map(),
      };
      features.set(group.task, feature);
    }

    feature.requests += count;
    feature.cacheHits += group.cacheHit ? count : 0;
    feature.failures += group.success ? 0 : count;
    feature.generations += isGeneration ? count : 0;
    feature.inputTokens += usage.inputTokens;
    feature.outputTokens += usage.outputTokens;
    feature.cachedInputTokens += usage.cachedInputTokens;
    feature.totalTokens += totalTokens;
    feature.costUsd += costUsd;
    if (isGeneration) {
      feature.latencyTotal += group._sum.latencyMs ?? 0;
      feature.latencyCount += count;
    }

    const lastUsedAt = group._max.createdAt;
    if (lastUsedAt) {
      const iso = lastUsedAt.toISOString();
      if (!feature.lastUsedAt || iso > feature.lastUsedAt) {
        feature.lastUsedAt = iso;
      }
    }

    addFeatureModelStat(feature.modelMap, {
      model: group.model,
      provider: group.provider,
      count,
      totalTokens,
      costUsd,
    });

    if (group.model === "unknown") {
      continue;
    }

    const modelKey = `${group.provider}:${group.model}`;
    const modelExisting = models.get(modelKey);
    if (modelExisting) {
      modelExisting.requests += count;
      modelExisting.generations += isGeneration ? count : 0;
      modelExisting.totalTokens += totalTokens;
      modelExisting.costUsd += costUsd;
    } else {
      models.set(modelKey, {
        model: group.model,
        provider: group.provider,
        requests: count,
        generations: isGeneration ? count : 0,
        totalTokens,
        costUsd,
      });
    }
  }

  const featureStats = Array.from(features.values())
    .map<AdminFeatureStats>((feature) => ({
      task: feature.task,
      label: feature.label,
      group: feature.group,
      description: feature.description,
      unit: feature.unit,
      accent: feature.accent,
      requests: feature.requests,
      generations: feature.generations,
      cacheHits: feature.cacheHits,
      failures: feature.failures,
      inputTokens: feature.inputTokens,
      outputTokens: feature.outputTokens,
      cachedInputTokens: feature.cachedInputTokens,
      totalTokens: feature.totalTokens,
      costUsd: feature.costUsd,
      avgLatencyMs:
        feature.latencyCount > 0
          ? Math.round(feature.latencyTotal / feature.latencyCount)
          : 0,
      lastUsedAt: feature.lastUsedAt,
      models: Array.from(feature.modelMap.values())
        .filter((model) => model.model !== "unknown")
        .sort((a, b) => b.requests - a.requests),
    }))
    .sort((a, b) => {
      const orderDiff = getAdminFeatureOrder(a.task) - getAdminFeatureOrder(b.task);
      return orderDiff !== 0 ? orderDiff : a.label.localeCompare(b.label);
    });

  const modelStats: AdminModelStats[] = Array.from(models.values()).sort(
    (a, b) => b.costUsd - a.costUsd || b.requests - a.requests
  );

  const kpis: AdminKpis = {
    totalRequests,
    totalGenerations,
    totalCacheHits,
    totalFailures,
    cacheHitRate: totalRequests > 0 ? totalCacheHits / totalRequests : 0,
    inputTokens,
    outputTokens,
    cachedInputTokens,
    totalTokens: inputTokens + outputTokens,
    spentUsd,
    avgLatencyMs:
      totalGenerations > 0
        ? Math.round(generationLatencyTotal / totalGenerations)
        : 0,
    trackedRequests,
    estimatedRequests,
  };

  return {
    generatedAt: new Date().toISOString(),
    range,
    kpis,
    features: featureStats,
    models: modelStats,
    daily: buildDailySeries(range, dailyRows),
    artifacts: {
      users,
      lectures,
      slides,
      visualLessons,
      summaries,
      cheatSheets,
      whiteboardPlans,
      whiteboardSessions,
      chatMessages,
    },
  };
}
