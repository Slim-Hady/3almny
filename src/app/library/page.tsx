"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  FileUp,
  FolderOpen,
  Layers,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import {
  SAMPLE_LECTURES,
  type SampleLecture,
} from "@/lib/demo/sample-lectures";
import type { AuthUser } from "@/lib/auth/types";

const STUDIO_TABS = [
  "1. Visual Lesson",
  "2. Excalidraw Tutor",
  "3. Summary",
  "4. Cheat Sheet",
  "5. Slide Chatbot",
] as const;

export default function LibraryPage() {
  const router = useRouter();
  const { user, status, logout, exitDemoMode } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  // Prevents the unauthenticated auth-guard effect from overriding an explicit
  // Exit Demo (-> "/") or Log Out (-> "/login") navigation.
  const intentionalExitRef = useRef<"home" | "login" | null>(null);

  // Route Protection Matrix: Unauthenticated visitors redirect immediately to /login
  useEffect(() => {
    if (status === "unauthenticated" && intentionalExitRef.current === null) {
      router.replace("/login");
    }
  }, [status, router]);

  async function handleLogout() {
    intentionalExitRef.current = "login";
    setLoggingOut(true);
    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function handleExitDemo() {
    intentionalExitRef.current = "home";
    exitDemoMode();
    router.replace("/");
    router.refresh();
  }

  if (status === "loading" || status === "unauthenticated") {
    return (
      <LibraryLoadingSkeleton
        redirecting={
          status === "unauthenticated" && intentionalExitRef.current !== "home"
        }
      />
    );
  }

  if (status === "demo") {
    return <DemoLibraryView onExitDemo={handleExitDemo} />;
  }

  if (!user || user.isDemo) {
    return <LibraryLoadingSkeleton redirecting={false} />;
  }

  return (
    <AuthenticatedLibraryView
      user={user}
      loggingOut={loggingOut}
      onLogout={handleLogout}
    />
  );
}

function LibraryLoadingSkeleton({ redirecting }: { redirecting: boolean }) {
  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div
          data-testid="library-loading"
          className="panel-calm p-6 sm:p-8"
        >
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FAF6EE]" />
            <div className="space-y-2">
              <div className="h-5 w-48 animate-pulse rounded bg-[#E8E0D0]" />
              <div className="h-3.5 w-64 animate-pulse rounded bg-[#FAF6EE]" />
            </div>
          </div>
          {redirecting ? (
            <p className="mt-5 font-mono text-xs text-[#57534E]">
              Redirecting to sign in...
            </p>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {[0, 1, 2].map((slot) => (
                <div
                  key={slot}
                  className="h-44 animate-pulse rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]"
                />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function AuthenticatedLibraryView({
  user,
  loggingOut,
  onLogout,
}: {
  user: AuthUser;
  loggingOut: boolean;
  onLogout: () => void;
}) {
  const providerLabel =
    user.provider === "google" ? "Google Account" : "Email Account";

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-24 sm:px-6">
        {/* Account & Session Strip */}
        <section
          aria-label="Account summary"
          data-testid="authenticated-account-card"
          className="card-brutal flex flex-col justify-between gap-4 rounded-xl p-5 sm:flex-row sm:items-center sm:p-6"
        >
          <div className="flex items-center gap-4">
            <div className="pill-tactile flex h-13 w-13 shrink-0 items-center justify-center rounded-lg bg-[#B8E0A8] font-display text-xl font-bold text-[#18181B]">
              {user.username.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  data-testid="library-username"
                  className="font-display text-2xl font-bold tracking-tight text-[#18181B]"
                >
                  {user.username}
                </h1>
                <span
                  data-testid="library-provider-badge"
                  className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#DDD6FE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]"
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>{providerLabel}</span>
                </span>
              </div>
              <p
                data-testid="library-email"
                className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-[#57534E]"
              >
                <Mail className="h-3.5 w-3.5 text-[#E86F51]" />
                <span className="truncate">{user.email}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            data-testid="logout-button"
            className="btn-tactile self-start rounded-lg bg-[#FFFDF8] px-4 py-2 text-sm font-bold text-[#18181B] hover:bg-[#F09AA0]/40 sm:self-center"
          >
            <LogOut className="h-4 w-4" />
            <span>{loggingOut ? "Logging out..." : "Log Out"}</span>
          </button>
        </section>

        {/* Lecture Library Empty State (Ready for FR-2 PDF Uploads) */}
        <section aria-labelledby="library-heading" className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="library-heading"
                className="font-display text-2xl font-bold tracking-tight text-[#18181B]"
              >
                Your Lecture Library
              </h2>
              <p className="mt-1 text-sm text-[#57534E]">
                Every PDF you upload becomes a 5-tab visual study workspace saved to your account.
              </p>
            </div>
            <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-xs font-bold text-[#18181B]">
              0 lectures yet
            </span>
          </div>

          <div
            data-testid="library-empty-state"
            className="panel-calm mt-5 p-6 sm:p-10"
          >
            <div className="mx-auto flex max-w-xl flex-col items-center text-center">
              <div className="pill-tactile flex h-16 w-16 items-center justify-center rounded-xl bg-[#F4D37B]">
                <FileUp className="h-7 w-7 text-[#18181B]" />
              </div>

              <h3 className="font-display mt-5 text-2xl font-bold text-[#18181B]">
                Your study desk is ready for its first PDF
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                PDF lecture upload and automatic slide parsing are queued next
                (FR-2). Once live, drop any university deck here to generate
                animated 2.5D lessons, Excalidraw checks, and cheat sheets.
              </p>

              {/* Calm dashed drop-zone preview */}
              <div className="mt-6 w-full rounded-xl border-2 border-dashed border-[#18181B]/40 bg-[#FAF6EE] px-5 py-6">
                <div className="flex flex-col items-center gap-2">
                  <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#B8E0A8] px-3 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                    UP NEXT · FR-2 PDF INGESTION
                  </span>
                  <p className="font-mono text-xs text-[#57534E]">
                    Drop lecture slides (.pdf) · Logistics &amp; syllabus pages auto-skipped
                  </p>
                </div>
              </div>

              {/* 5 Studio Tabs Preview */}
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {STUDIO_TABS.map((tab) => (
                  <span
                    key={tab}
                    className="rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2.5 py-1 font-mono text-[11px] font-medium text-[#57534E]"
                  >
                    {tab}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function DemoLibraryView({ onExitDemo }: { onExitDemo: () => void }) {
  const [expandedLectureId, setExpandedLectureId] = useState<string>(
    SAMPLE_LECTURES[0].id
  );

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6">
        {/* Prominent Demo Mode Banner (Section 5 & 6 of docs/auth/api.md) */}
        <section
          aria-label="Demo mode notice"
          data-testid="demo-mode-banner"
          className="rounded-xl border-2 border-[#18181B] bg-gradient-to-r from-[#F4D37B] via-[#F4D37B] to-[#DDD6FE] p-4 shadow-[4px_4px_0px_#18181B] sm:p-5"
        >
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#FFFDF8]">
                <AlmyPixelSprite size={30} portraitOnly />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-[4px] border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                    <Sparkles className="h-3 w-3 text-[#E86F51]" />
                    DEMO GUEST
                  </span>
                  <h1 className="font-display text-lg font-bold text-[#18181B] sm:text-xl">
                    Demo Mode — Read-Only Sample Lectures
                  </h1>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#18181B]/85 sm:text-sm">
                  You are exploring three pre-loaded university lectures locally
                  in your browser. Create a free account to upload your own PDFs
                  and save progress.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/signup"
                data-testid="demo-create-account-link"
                className="btn-tactile rounded-lg bg-[#E86F51] px-4 py-2 text-sm font-bold text-[#FFFDF8]"
              >
                <UserPlus className="h-4 w-4" />
                <span>Create Account</span>
              </Link>
              <button
                type="button"
                onClick={onExitDemo}
                data-testid="demo-exit-button"
                className="btn-tactile rounded-lg bg-[#FFFDF8] px-4 py-2 text-sm font-bold text-[#18181B]"
              >
                <LogOut className="h-4 w-4" />
                <span>Exit Demo</span>
              </button>
            </div>
          </div>
        </section>

        {/* Sample Lectures Header */}
        <section aria-labelledby="demo-lectures-heading" className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="demo-lectures-heading"
                className="font-display text-2xl font-bold tracking-tight text-[#18181B]"
              >
                Pre-Loaded Sample Lectures
              </h2>
              <p className="mt-1 text-sm text-[#57534E]">
                Click any lecture card to inspect its auto-built topic folders
                and skipped logistics count.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-xs font-bold text-[#18181B]">
              <Lock className="h-3.5 w-3.5 text-[#E86F51]" />
              <span>3 read-only samples</span>
            </span>
          </div>

          <div
            data-testid="demo-lectures-grid"
            className="mt-5 grid gap-5 lg:grid-cols-3"
          >
            {SAMPLE_LECTURES.map((lecture) => (
              <SampleLectureCard
                key={lecture.id}
                lecture={lecture}
                expanded={expandedLectureId === lecture.id}
                onToggle={() =>
                  setExpandedLectureId((prev) =>
                    prev === lecture.id ? "" : lecture.id
                  )
                }
              />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function SampleLectureCard({
  lecture,
  expanded,
  onToggle,
}: {
  lecture: SampleLecture;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <article
      data-testid={`sample-lecture-${lecture.id}`}
      className="card-brutal flex flex-col justify-between rounded-xl p-5"
    >
      <div>
        {/* Top Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="rounded-[5px] border-[1.5px] border-[#18181B] px-2 py-0.5 font-mono text-xs font-bold text-[#18181B]"
              style={{ backgroundColor: lecture.accentHex }}
            >
              {lecture.courseCode}
            </span>
            <span className="inline-flex items-center gap-1 rounded-[5px] border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#57534E]">
              <Lock className="h-2.5 w-2.5" />
              Read-Only
            </span>
          </div>

          {/* Warm Ochre Exam Readiness Badge */}
          <span className="inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#18181B] bg-[#E09A52] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
            <Award className="h-3 w-3" />
            <span>{lecture.examReadiness}% Ready</span>
          </span>
        </div>

        {/* Title & Subtitle */}
        <h3 className="font-display mt-3.5 text-xl font-bold tracking-tight text-[#18181B]">
          {lecture.courseCode} · {lecture.title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
          {lecture.subtitle}
        </p>

        {/* Slide & Skipped Logistics Strip */}
        <div className="mt-4 flex flex-wrap gap-2 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-1 text-[#18181B]">
            <BookOpen className="h-3 w-3 text-[#E86F51]" />
            {lecture.totalSlides} slides
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#B8E0A8]/45 px-2 py-1 font-bold text-[#18181B]">
            {lecture.skippedLogisticsSlides} logistics skipped
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC0] bg-[#FAF6EE] px-2 py-1 text-[#57534E]">
            <Clock className="h-3 w-3" />
            {lecture.estimatedMinutes} min
          </span>
        </div>

        {/* Key Idea Callout (Soft Lavender) */}
        <div className="mt-4 rounded-lg border-[1.5px] border-[#18181B] bg-[#DDD6FE]/55 p-3">
          <div className="font-mono text-[10px] font-bold tracking-wider text-[#18181B]">
            KEY IDEA
          </div>
          <p className="mt-1 text-xs leading-relaxed font-medium text-[#18181B]">
            {lecture.keyTakeaway}
          </p>
        </div>

        {/* Collapsible Topic Folders Preview */}
        <div className="mt-4">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="flex w-full cursor-pointer items-center justify-between rounded-lg border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE] px-3 py-2 font-mono text-xs font-bold text-[#18181B] transition-colors hover:border-[#18181B]"
          >
            <span className="inline-flex items-center gap-1.5">
              <FolderOpen className="h-3.5 w-3.5 text-[#E86F51]" />
              Topic folders ({lecture.topicFolders.length})
            </span>
            {expanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>

          {expanded ? (
            <ul className="mt-2.5 space-y-2">
              {lecture.topicFolders.map((folder) => (
                <li
                  key={folder.id}
                  className="rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#18181B]">
                      {folder.folderCode} · {folder.title}
                    </span>
                    <span className="shrink-0 rounded bg-[#232326] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#FAF6EE]">
                      {folder.visualEngine}
                    </span>
                  </div>
                  <ul className="mt-1.5 space-y-0.5 pl-2 font-mono text-[11px] text-[#57534E]">
                    {folder.subtopics.map((sub) => (
                      <li key={sub}>↳ {sub}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      {/* Card Footer Stats */}
      <div className="mt-5 flex items-center justify-between border-t border-[#E8E0D0] pt-3 font-mono text-[11px] text-[#57534E]">
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3.5 w-3.5 text-[#E86F51]" />
          {lecture.visualStepsCount} visual steps · {lecture.flashcardsCount} cards
        </span>
        <span className="font-bold text-[#18181B]">Sample preview</span>
      </div>
    </article>
  );
}
