"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Boxes,
  Coins,
  Database,
  FileText,
  Gauge,
  GraduationCap,
  Layers,
  MessageCircle,
  MessagesSquare,
  Palette,
  PenTool,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { AlmyPixelDeskLoader } from "@/components/mascot/AlmyPixelLoader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import { fetchAdminOverview } from "@/lib/admin/client";
import {
  type AdminAccent,
  type AdminFeatureStats,
  type AdminKpis,
  type AdminModelStats,
  type AdminOverviewResponse,
  type AdminRangeKey,
} from "@/lib/admin/types";
import {
  MODEL_PRICING,
  formatCompactNumber,
  formatTokens,
  formatUsd,
} from "@/lib/ai/pricing";

const RANGE_OPTIONS: Array<{ key: AdminRangeKey; label: string }> = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "all", label: "All time" },
];

const ACCENT_TILE: Record<AdminAccent, string> = {
  coral: "bg-[#E86F51] text-[#FFFDF8]",
  mint: "bg-[#B8E0A8] text-[#18181B]",
  butter: "bg-[#F4D37B] text-[#18181B]",
  lavender: "bg-[#DDD6FE] text-[#18181B]",
  ochre: "bg-[#E09A52] text-[#18181B]",
  rose: "bg-[#F09AA0] text-[#18181B]",
  chalkboard: "bg-[#232326] text-[#FAF6EE]",
};

const ACCENT_CHIP: Record<AdminAccent, string> = {
  coral: "bg-[#E86F51]/15",
  mint: "bg-[#B8E0A8]/35",
  butter: "bg-[#F4D37B]/35",
  lavender: "bg-[#DDD6FE]/45",
  ochre: "bg-[#E09A52]/20",
  rose: "bg-[#F09AA0]/25",
  chalkboard: "bg-[#232326]/10",
};

const UNIT_PLURAL: Record<string, string> = {
  summary: "summaries",
  answer: "answers",
  sheet: "sheets",
  check: "checks",
  grade: "grades",
  board: "boards",
  lesson: "lessons",
  slide: "slides",
  run: "runs",
};

function unitLabel(unit: string, count: number): string {
  if (count === 1) return unit;
  return UNIT_PLURAL[unit] ?? `${unit}s`;
}

function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "0%";
  return `${(ratio * 100).toFixed(1)}%`;
}

function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "just now";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function providerChipClass(provider: string): string {
  switch (provider) {
    case "opencode":
      return "bg-[#DDD6FE]";
    case "gemini":
      return "bg-[#F4D37B]";
    case "short_circuit":
      return "bg-[#E8E0D0]";
    case "unknown":
      return "bg-[#F09AA0]/50";
    default:
      return "bg-[#FAF6EE]";
  }
}

function FeatureIcon({ task, className }: { task: string; className?: string }) {
  switch (task) {
    case "ocr_slide":
      return <ScanLine className={className} />;
    case "visual_lesson":
      return <Boxes className={className} />;
    case "checkpoint_grade":
      return <ShieldCheck className={className} />;
    case "excalidraw_plan":
      return <PenTool className={className} />;
    case "excalidraw_qa":
      return <MessageCircle className={className} />;
    case "excalidraw_grade":
      return <GraduationCap className={className} />;
    case "summary_detailed":
      return <BookOpen className={className} />;
    case "summary_fast":
      return <Zap className={className} />;
    case "cheat_sheet":
      return <Palette className={className} />;
    case "slide_chat":
      return <MessagesSquare className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function AdminDashboard() {
  const [range, setRange] = useState<AdminRangeKey>("30d");
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{
    status: number;
    code: string;
    message: string;
  } | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const hasCurrentData = data?.range.key === range;
    if (hasCurrentData) {
      setRefreshing(true);
    }
    setError(null);

    fetchAdminOverview(range, controller.signal)
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setData(result.data);
          setError(null);
        } else {
          setError(result);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError({
          status: 0,
          code: "NETWORK_ERROR",
          message:
            "Could not reach the server. Check your connection and try again.",
        });
      })
      .finally(() => {
        if (!active) return;
        setRefreshing(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
    // `data` is intentionally read only to decide between skeleton and refresh
    // spinner; including it would loop every successful fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, refreshTick]);

  const hasMatchingData = Boolean(data && data.range.key === range);
  const showSkeleton = !hasMatchingData && !error;
  const showErrorState = !hasMatchingData && Boolean(error);
  const showContent = hasMatchingData && data;

  function handleRefresh() {
    setRefreshTick((tick) => tick + 1);
  }

  return (
    <main
      data-testid="admin-dashboard"
      className="mx-auto w-full max-w-6xl flex-1 px-4 pt-7 pb-24 sm:px-6"
    >
      <section className="card-brutal rounded-xl p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
            <span className="pill-tactile flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#F4D37B]">
              <AlmyPixelSprite size={36} portraitOnly />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-[4px] border-[1.5px] border-[#18181B] bg-[#232326] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#FAF6EE]">
                  <ShieldCheck className="h-3 w-3 text-[#F4D37B]" />
                  ADMIN ONLY
                </span>
                <span className="font-mono text-[10px] font-bold tracking-wider text-[#57534E]">
                  AI CONTROL ROOM
                </span>
              </div>
              <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl">
                Every feature&apos;s brainpower,{" "}
                <span className="rounded-[4px] bg-[#F4D37B] px-1 box-decoration-clone">
                  tokens &amp; bill
                </span>
              </h1>
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#57534E] sm:text-sm">
                One honest ledger for what 3almny generated, how many tokens the
                models consumed, and what each feature actually costs to run.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-2.5 sm:items-end">
            <div
              role="group"
              aria-label="Select reporting range"
              className="flex flex-wrap items-center gap-1 rounded-lg border-2 border-[#18181B] bg-[#FAF6EE] p-1"
            >
              {RANGE_OPTIONS.map((option) => {
                const active = option.key === range;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRange(option.key)}
                    className={`rounded-[5px] px-2.5 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                      active
                        ? "bg-[#18181B] text-[#FAF6EE]"
                        : "text-[#57534E] hover:bg-[#E8E0D0]/60 hover:text-[#18181B]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <span className="font-mono text-[10px] text-[#57534E]">
                {data ? `Updated ${formatDateTime(data.generatedAt)}` : "Loading…"}
              </span>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="btn-tactile rounded-lg bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {error && data ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#18181B] bg-[#F09AA0]/35 px-4 py-3 shadow-[3px_3px_0px_#18181B]"
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error.message}
          </p>
          <button
            type="button"
            onClick={handleRefresh}
            className="btn-tactile rounded-lg bg-[#FFFDF8] px-3 py-1.5 font-mono text-[11px] font-bold"
          >
            Try again
          </button>
        </div>
      ) : null}

      {showSkeleton ? <AdminLoadingState /> : null}

      {showErrorState && error ? (
        <AdminErrorState error={error} onRetry={handleRefresh} />
      ) : null}

      {showContent && data ? (
        <div className="mt-5 space-y-5">
          <KpiGrid kpis={data.kpis} />

          {data.kpis.trackedRequests < data.kpis.totalRequests ? (
            <div className="flex items-start gap-2 rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#F4D37B]/25 px-3.5 py-2.5">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E86F51]" />
              <p className="font-mono text-[10px] leading-relaxed text-[#57534E]">
                Token &amp; cost tracking is live for new AI calls.{" "}
                {formatTokens(data.kpis.totalRequests - data.kpis.trackedRequests)}{" "}
                older calls still count toward generations but predate token
                capture, so they show 0 tokens and $0.
              </p>
            </div>
          ) : null}

          <div className="grid gap-5 lg:grid-cols-2">
            <UsageBarChart
              title="Daily AI spend"
              subtitle="What the models charged, day by day"
              points={data.daily.map((point) => ({
                label: formatShortDate(`${point.date}T00:00:00Z`),
                value: point.costUsd,
                rawDate: point.date,
              }))}
              colorClass="bg-[#E86F51]"
              formatValue={formatUsd}
              emptyLabel="No AI spend in this window yet."
            />
            <UsageBarChart
              title="Daily token flow"
              subtitle="Input + output tokens across every feature"
              points={data.daily.map((point) => ({
                label: formatShortDate(`${point.date}T00:00:00Z`),
                value: point.totalTokens,
                rawDate: point.date,
              }))}
              colorClass="bg-[#DDD6FE]"
              formatValue={formatTokens}
              emptyLabel="No token data in this window yet."
            />
          </div>

          <FeatureTable features={data.features} kpis={data.kpis} />

          <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
            <ModelsPanel models={data.models} />
            <ArtifactsPanel artifacts={data.artifacts} />
          </div>

          <p className="px-1 font-mono text-[10px] leading-relaxed text-[#57534E]">
            Money uses provider-reported list cost when available; otherwise
            it falls back to the 3almny rate card for the model. Token counts
            come from provider usage metadata and are marked estimated only
            when the provider omits usage.
          </p>
        </div>
      ) : null}
    </main>
  );
}

function AdminLoadingState() {
  return (
    <div className="mt-5 space-y-5" data-testid="admin-loading">
      <div className="card-brutal rounded-xl p-4 sm:p-6">
        <AlmyPixelDeskLoader
          title="Opening the AI Control Room..."
          messages={[
            "Counting tokens per feature...",
            "Adding up the model bill...",
            "Checking every generation...",
            "Almost ready!",
          ]}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((slot) => (
          <div
            key={slot}
            className="h-28 animate-pulse rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FFFDF8]"
          />
        ))}
      </div>
    </div>
  );
}

function AdminErrorState({
  error,
  onRetry,
}: {
  error: { status: number; code: string; message: string };
  onRetry: () => void;
}) {
  const isForbidden = error.status === 403;
  const isUnauthorized = error.status === 401;

  return (
    <section className="card-brutal mt-5 rounded-xl p-6 sm:p-8">
      <div className="flex flex-col items-start gap-5 sm:flex-row">
        <span className="pill-tactile flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#F09AA0]">
          <ShieldCheck className="h-6 w-6 text-[#18181B]" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold text-[#18181B] sm:text-2xl">
            {isForbidden
              ? "This room is admins only"
              : isUnauthorized
                ? "Sign in to open the control room"
                : "The control room didn't load"}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#57534E]">
            {isForbidden
              ? "Your account isn't on the admin list. Add your email to ADMIN_EMAILS in the server environment, then sign in again."
              : error.message}
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {!isForbidden ? (
              <button
                type="button"
                onClick={onRetry}
                className="btn-tactile rounded-lg bg-[#F4D37B] px-4 py-2 text-sm font-bold"
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </button>
            ) : null}
            {isUnauthorized ? (
              <Link
                href="/login"
                className="btn-tactile rounded-lg bg-[#B8E0A8] px-4 py-2 text-sm font-bold"
              >
                Go to sign in
              </Link>
            ) : (
              <Link
                href="/library"
                className="btn-tactile rounded-lg bg-[#FFFDF8] px-4 py-2 text-sm font-bold"
              >
                <BookOpen className="h-4 w-4" />
                Back to library
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function KpiGrid({ kpis }: { kpis: AdminKpis }) {
  const cards = [
    {
      label: "Total AI spend",
      value: formatUsd(kpis.spentUsd),
      hint: `${formatTokens(kpis.totalRequests)} calls in range`,
      icon: Wallet,
      accent: "coral" as const,
    },
    {
      label: "Tokens consumed",
      value: formatCompactNumber(kpis.totalTokens),
      hint: `${formatCompactNumber(kpis.inputTokens)} in · ${formatCompactNumber(kpis.outputTokens)} out`,
      icon: Coins,
      accent: "lavender" as const,
    },
    {
      label: "Content generations",
      value: formatCompactNumber(kpis.totalGenerations),
      hint: "Completed non-cached AI runs",
      icon: Boxes,
      accent: "mint" as const,
    },
    {
      label: "Cache hit rate",
      value: formatPercent(kpis.cacheHitRate),
      hint: `${formatTokens(kpis.totalCacheHits)} instant $0 reuses`,
      icon: Zap,
      accent: "butter" as const,
    },
    {
      label: "Failed calls",
      value: formatTokens(kpis.totalFailures),
      hint: `${formatLatency(kpis.avgLatencyMs)} average run`,
      icon: AlertTriangle,
      accent: "rose" as const,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <article
            key={card.label}
            className="card-brutal rounded-xl p-4"
            data-testid={`admin-kpi-${card.label.toLowerCase().replace(/\s+/g, "-")}`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-mono text-[10px] font-bold tracking-wider text-[#57534E] uppercase">
                {card.label}
              </span>
              <span
                className={`pill-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${ACCENT_TILE[card.accent]}`}
              >
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="font-display mt-3 text-[1.7rem] leading-none font-bold tracking-tight tabular-nums text-[#18181B]">
              {card.value}
            </p>
            <p className="mt-2 font-mono text-[10px] leading-snug text-[#57534E]">
              {card.hint}
            </p>
          </article>
        );
      })}
    </div>
  );
}

interface ChartPoint {
  label: string;
  value: number;
  rawDate: string;
}

function UsageBarChart({
  title,
  subtitle,
  points,
  colorClass,
  formatValue,
  emptyLabel,
}: {
  title: string;
  subtitle: string;
  points: ChartPoint[];
  colorClass: string;
  formatValue: (value: number) => string;
  emptyLabel: string;
}) {
  const maxValue = Math.max(1, ...points.map((point) => point.value));
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const hasData = total > 0;
  const firstLabel = points[0]?.label ?? "";
  const middleLabel =
    points.length > 2 ? points[Math.floor(points.length / 2)]?.label : "";
  const lastLabel = points[points.length - 1]?.label ?? "";

  return (
    <section className="panel-calm rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-[#18181B]">
            {title}
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-[#57534E]">{subtitle}</p>
        </div>
        <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums">
          {formatValue(total)}
        </span>
      </div>

      <div
        role="img"
        aria-label={`${title}: ${formatValue(total)} total across ${points.length} days`}
        className="mt-4 flex h-32 items-end gap-[3px]"
      >
        {points.map((point) => {
          const height =
            point.value > 0
              ? `${Math.max(4, (point.value / maxValue) * 100)}%`
              : "3px";
          return (
            <div
              key={point.rawDate}
              className="group relative flex h-full flex-1 items-end"
              title={`${point.rawDate}: ${formatValue(point.value)}`}
            >
              <div
                className={`w-full rounded-t-[3px] ${
                  point.value > 0 ? colorClass : "bg-[#E8E0D0]"
                }`}
                style={{ height }}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex justify-between gap-2 font-mono text-[9px] text-[#57534E]">
        <span>{firstLabel}</span>
        {middleLabel ? <span className="hidden sm:inline">{middleLabel}</span> : null}
        <span>{lastLabel}</span>
      </div>

      {!hasData ? (
        <p className="mt-2 rounded-md border border-dashed border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-[10px] text-[#57534E]">
          {emptyLabel}
        </p>
      ) : null}
    </section>
  );
}

function FeatureTable({
  features,
  kpis,
}: {
  features: AdminFeatureStats[];
  kpis: AdminKpis;
}) {
  const totals = useMemo(
    () =>
      features.reduce(
        (acc, feature) => ({
          generations: acc.generations + feature.generations,
          cacheHits: acc.cacheHits + feature.cacheHits,
          inputTokens: acc.inputTokens + feature.inputTokens,
          outputTokens: acc.outputTokens + feature.outputTokens,
          totalTokens: acc.totalTokens + feature.totalTokens,
          costUsd: acc.costUsd + feature.costUsd,
        }),
        {
          generations: 0,
          cacheHits: 0,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          costUsd: 0,
        }
      ),
    [features]
  );

  return (
    <section className="card-brutal overflow-hidden rounded-xl">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#FAF6EE] px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="font-display text-lg font-bold text-[#18181B]">
            Generation ledger
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-[#57534E]">
            One row per AI feature · cache hits and failures kept separate
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-[11px] font-bold tabular-nums">
          <TrendingUp className="h-3.5 w-3.5 text-[#E86F51]" />
          {formatTokens(totals.generations)} generated
        </span>
      </header>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[980px] border-collapse text-left">
          <thead className="bg-[#FFFDF8] font-mono text-[9px] tracking-wider text-[#57534E] uppercase">
            <tr className="border-b border-[#E8E0D0]">
              <th className="px-4 py-3">Feature</th>
              <th className="px-3 py-3 text-right">Generated</th>
              <th className="px-3 py-3 text-right">Cache hits</th>
              <th className="px-3 py-3 text-right">Input tokens</th>
              <th className="px-3 py-3 text-right">Output tokens</th>
              <th className="px-3 py-3 text-right">Total tokens</th>
              <th className="px-3 py-3 text-right">Avg run</th>
              <th className="px-4 py-3 text-right">Cost</th>
            </tr>
          </thead>
          <tbody>
            {features.map((feature) => (
              <FeatureRow key={feature.task} feature={feature} />
            ))}
          </tbody>
          <tfoot className="border-t-2 border-[#18181B] bg-[#FAF6EE]">
            <tr className="font-mono text-[11px] font-bold text-[#18181B]">
              <td className="px-4 py-3">Total</td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatTokens(totals.generations)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatTokens(totals.cacheHits)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatTokens(totals.inputTokens)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatTokens(totals.outputTokens)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatTokens(totals.totalTokens)}
              </td>
              <td className="px-3 py-3 text-right">—</td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatUsd(totals.costUsd)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="space-y-3 p-4 md:hidden">
        {features.map((feature) => (
          <FeatureMobileCard key={feature.task} feature={feature} />
        ))}
        <div className="rounded-lg border-2 border-[#18181B] bg-[#FAF6EE] px-3 py-2.5 font-mono text-[11px] font-bold">
          <div className="flex justify-between">
            <span>Total generated</span>
            <span className="tabular-nums">{formatTokens(totals.generations)}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Total tokens</span>
            <span className="tabular-nums">{formatTokens(totals.totalTokens)}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Total cost</span>
            <span className="tabular-nums">{formatUsd(totals.costUsd)}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-[#E8E0D0] bg-[#FFFDF8] px-4 py-3 font-mono text-[10px] leading-relaxed text-[#57534E] sm:px-5">
        Generated = completed AI runs that produced content. Cache hits, failed
        calls, and $0 short-circuits are excluded.
        {kpis.trackedRequests < kpis.totalRequests ? (
          <>
            {" "}
            {formatTokens(kpis.trackedRequests)} of{" "}
            {formatTokens(kpis.totalRequests)} calls have token data — older
            calls predate token tracking and show 0.
          </>
        ) : null}
      </div>
    </section>
  );
}

function FeatureRow({ feature }: { feature: AdminFeatureStats }) {
  return (
    <tr className="border-b border-[#E8E0D0] transition-colors last:border-0 hover:bg-[#FAF6EE]/80">
      <td className="px-4 py-3.5 align-top">
        <div className="flex items-start gap-2.5">
          <span
            className={`pill-tactile mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${ACCENT_TILE[feature.accent]}`}
          >
            <FeatureIcon task={feature.task} className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-display text-sm font-bold text-[#18181B]">
                {feature.label}
              </span>
              <span
                className={`rounded-[4px] border border-[#18181B]/30 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B] ${ACCENT_CHIP[feature.accent]}`}
              >
                {feature.group}
              </span>
            </div>
            <p className="mt-1 max-w-[330px] text-[11px] leading-snug text-[#57534E]">
              {feature.description}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {feature.models.slice(0, 2).map((model) => (
                <span
                  key={`${model.provider}:${model.model}`}
                  className={`rounded-[3px] border border-[#18181B]/25 px-1.5 py-0.5 font-mono text-[8px] font-bold text-[#18181B] ${providerChipClass(model.provider)}`}
                  title={`${model.requests} calls · ${formatTokens(model.totalTokens)} tokens`}
                >
                  {model.model}
                </span>
              ))}
              {feature.models.length > 2 ? (
                <span className="font-mono text-[8px] font-bold text-[#57534E]">
                  +{feature.models.length - 2} more
                </span>
              ) : null}
              {feature.lastUsedAt ? (
                <span className="font-mono text-[8px] text-[#57534E]">
                  · last {formatShortDate(feature.lastUsedAt)}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </td>
      <td className="px-3 py-3.5 text-right align-top">
        <div className="font-display text-lg font-bold tabular-nums text-[#18181B]">
          {formatTokens(feature.generations)}
        </div>
        <div className="font-mono text-[9px] text-[#57534E]">
          {unitLabel(feature.unit, feature.generations)}
        </div>
      </td>
      <td className="px-3 py-3.5 text-right align-top font-mono text-xs tabular-nums text-[#57534E]">
        {formatTokens(feature.cacheHits)}
        {feature.failures > 0 ? (
          <div className="text-[9px] text-[#B91C1C]">
            {formatTokens(feature.failures)} failed
          </div>
        ) : null}
      </td>
      <td className="px-3 py-3.5 text-right align-top font-mono text-xs tabular-nums text-[#57534E]">
        {formatTokens(feature.inputTokens)}
      </td>
      <td className="px-3 py-3.5 text-right align-top font-mono text-xs tabular-nums text-[#57534E]">
        {formatTokens(feature.outputTokens)}
      </td>
      <td className="px-3 py-3.5 text-right align-top font-mono text-xs font-bold tabular-nums text-[#18181B]">
        {formatTokens(feature.totalTokens)}
        {feature.cachedInputTokens > 0 ? (
          <div className="text-[9px] font-normal text-[#57534E]">
            {formatTokens(feature.cachedInputTokens)} cached
          </div>
        ) : null}
      </td>
      <td className="px-3 py-3.5 text-right align-top font-mono text-xs tabular-nums text-[#57534E]">
        {formatLatency(feature.avgLatencyMs)}
      </td>
      <td className="px-4 py-3.5 text-right align-top">
        <span
          className={`inline-block rounded-md border-[1.5px] border-[#18181B] px-2 py-1 font-mono text-xs font-bold tabular-nums shadow-[2px_2px_0px_#18181B] ${
            feature.costUsd > 0 ? "bg-[#F09AA0]/35" : "bg-[#FAF6EE]"
          }`}
        >
          {formatUsd(feature.costUsd)}
        </span>
      </td>
    </tr>
  );
}

function FeatureMobileCard({ feature }: { feature: AdminFeatureStats }) {
  return (
    <article className="rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FFFDF8] p-3.5">
      <div className="flex items-start gap-2.5">
        <span
          className={`pill-tactile flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${ACCENT_TILE[feature.accent]}`}
        >
          <FeatureIcon task={feature.task} className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-display text-sm font-bold text-[#18181B]">
              {feature.label}
            </span>
            <span
              className={`rounded-[4px] border border-[#18181B]/30 px-1.5 py-0.5 font-mono text-[8px] font-bold ${ACCENT_CHIP[feature.accent]}`}
            >
              {feature.group}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[#57534E]">
            {feature.description}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-1.5">
          <div className="font-mono text-[8px] tracking-wider text-[#57534E] uppercase">
            Generated
          </div>
          <div className="font-display text-base font-bold tabular-nums">
            {formatTokens(feature.generations)}
          </div>
          <div className="font-mono text-[8px] text-[#57534E]">
            {unitLabel(feature.unit, feature.generations)}
          </div>
        </div>
        <div className="rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-1.5">
          <div className="font-mono text-[8px] tracking-wider text-[#57534E] uppercase">
            Tokens
          </div>
          <div className="font-display text-base font-bold tabular-nums">
            {formatCompactNumber(feature.totalTokens)}
          </div>
          <div className="font-mono text-[8px] text-[#57534E]">
            {formatCompactNumber(feature.inputTokens)} in /{" "}
            {formatCompactNumber(feature.outputTokens)} out
          </div>
        </div>
        <div className="rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-1.5">
          <div className="font-mono text-[8px] tracking-wider text-[#57534E] uppercase">
            Cost
          </div>
          <div className="font-display text-base font-bold tabular-nums">
            {formatUsd(feature.costUsd)}
          </div>
          <div className="font-mono text-[8px] text-[#57534E]">
            {formatTokens(feature.cacheHits)} cached
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 font-mono text-[9px] text-[#57534E]">
        <span>{formatLatency(feature.avgLatencyMs)} average run</span>
        <span>
          {feature.failures > 0
            ? `${formatTokens(feature.failures)} failed`
            : "No failures"}
        </span>
      </div>
    </article>
  );
}

function ModelsPanel({ models }: { models: AdminModelStats[] }) {
  const totalSpend = models.reduce((sum, model) => sum + model.costUsd, 0);
  const totalTokens = models.reduce((sum, model) => sum + model.totalTokens, 0);
  const useSpend = totalSpend > 0;
  const denominator = useSpend ? totalSpend : totalTokens;

  return (
    <section className="card-brutal rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#18181B]">
            Model wallet
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-[#57534E]">
            Where the tokens and money went
          </p>
        </div>
        <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums">
          {formatUsd(totalSpend)}
        </span>
      </div>

      {models.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-[#D8CFC0] bg-[#FAF6EE] px-3 py-3 text-xs text-[#57534E]">
          No model calls recorded in this range yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {models.map((model) => {
            const share =
              denominator > 0
                ? (useSpend ? model.costUsd : model.totalTokens) / denominator
                : 0;
            return (
              <li key={`${model.provider}:${model.model}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`shrink-0 rounded-[4px] border-[1.5px] border-[#18181B]/40 px-1.5 py-0.5 font-mono text-[8px] font-bold text-[#18181B] ${providerChipClass(model.provider)}`}
                    >
                      {model.provider}
                    </span>
                    <span className="truncate font-mono text-[11px] font-bold text-[#18181B]">
                      {model.model}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#18181B]">
                    {formatUsd(model.costUsd)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full border border-[#D8CFC0] bg-[#FAF6EE]">
                  <div
                    className="h-full rounded-full bg-[#E86F51]"
                    style={{ width: `${Math.max(0, Math.min(100, share * 100))}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between gap-2 font-mono text-[9px] text-[#57534E]">
                  <span>
                    {formatTokens(model.requests)} calls ·{" "}
                    {formatCompactNumber(model.totalTokens)} tokens
                  </span>
                  <span>
                    {formatPercent(share)} of {useSpend ? "spend" : "tokens"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <details className="mt-4 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] px-3 py-2">
        <summary className="cursor-pointer font-mono text-[10px] font-bold text-[#57534E] select-none">
          Rate card used for fallback estimates
        </summary>
        <div className="mt-2 space-y-1 font-mono text-[9px] text-[#57534E]">
          <div className="flex justify-between gap-2 font-bold text-[#18181B]">
            <span>Model</span>
            <span>in / cached / out per 1M</span>
          </div>
          {Object.entries(MODEL_PRICING)
            .filter(
              ([model, pricing]) =>
                !pricing.free && models.some((entry) => entry.model === model)
            )
            .map(([model, pricing]) => (
              <div key={model} className="flex justify-between gap-2">
                <span className="truncate">{model}</span>
                <span className="shrink-0 tabular-nums">
                  ${pricing.inputPer1MUsd.toFixed(2)} / $
                  {pricing.cachedInputPer1MUsd.toFixed(2)} / $
                  {pricing.outputPer1MUsd.toFixed(2)}
                </span>
              </div>
            ))}
          <div className="flex justify-between gap-2 border-t border-[#E8E0D0] pt-1">
            <span>Routing policy</span>
            <span>Provider selected with AI_PROVIDER</span>
          </div>
        </div>
      </details>
    </section>
  );
}

function ArtifactsPanel({
  artifacts,
}: {
  artifacts: AdminOverviewResponse["artifacts"];
}) {
  const items = [
    { label: "Students", value: artifacts.users, icon: Users },
    { label: "Lectures", value: artifacts.lectures, icon: FileText },
    { label: "Slide images", value: artifacts.slides, icon: Layers },
    { label: "Visual lessons", value: artifacts.visualLessons, icon: Boxes },
    { label: "Summaries", value: artifacts.summaries, icon: BookOpen },
    { label: "Cheat sheets", value: artifacts.cheatSheets, icon: Palette },
    { label: "Whiteboard plans", value: artifacts.whiteboardPlans, icon: PenTool },
    {
      label: "Whiteboard sessions",
      value: artifacts.whiteboardSessions,
      icon: Database,
    },
    { label: "Chat messages", value: artifacts.chatMessages, icon: MessageCircle },
  ];

  return (
    <section className="card-brutal rounded-xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#18181B]">
            Built in the library
          </h2>
          <p className="mt-0.5 font-mono text-[10px] text-[#57534E]">
            All-time stored outputs · independent of the selected range
          </p>
        </div>
        <span className="pill-tactile flex h-8 w-8 items-center justify-center rounded-md bg-[#B8E0A8]">
          <Database className="h-4 w-4 text-[#18181B]" />
        </span>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-lg border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-2"
            >
              <Icon className="h-3.5 w-3.5 text-[#E86F51]" />
              <div className="font-display mt-1 text-xl leading-none font-bold tabular-nums text-[#18181B]">
                {formatTokens(item.value)}
              </div>
              <div className="mt-1 font-mono text-[8px] tracking-wider text-[#57534E] uppercase">
                {item.label}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#D8CFC0] bg-[#FFFDF8] px-2.5 py-2 font-mono text-[9px] text-[#57534E]">
        <Gauge className="h-3 w-3 shrink-0 text-[#E86F51]" />
        <span>
          Cache hits keep repeat opens at $0. Only first-time generations spend
          tokens.
        </span>
      </div>
    </section>
  );
}
