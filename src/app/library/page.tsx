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
  FolderOpen,
  Layers,
  Lock,
  LogOut,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { LectureLibraryWorkspace } from "@/components/lectures/LectureLibraryWorkspace";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";
import { AlmyPixelDeskLoader } from "@/components/mascot/AlmyPixelLoader";
import {
  SAMPLE_LECTURES,
  type SampleLecture,
} from "@/lib/demo/sample-lectures";

export default function LibraryPage() {
  const router = useRouter();
  const { user, status, exitDemoMode } = useAuth();
  // Prevents the unauthenticated auth-guard effect from overriding an explicit
  // Exit Demo (-> "/") navigation.
  const intentionalExitRef = useRef<"home" | null>(null);

  // Route Protection Matrix: Unauthenticated visitors redirect immediately to /login
  useEffect(() => {
    if (status === "unauthenticated" && intentionalExitRef.current === null) {
      router.replace("/login");
    }
  }, [status, router]);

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

  return <LectureLibraryWorkspace />;
}

function LibraryLoadingSkeleton({ redirecting }: { redirecting: boolean }) {
  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <div data-testid="library-loading" className="space-y-6">
          <AlmyPixelDeskLoader
            title={
              redirecting
                ? "Heading to sign in..."
                : "Opening your study studio..."
            }
            messages={
              redirecting
                ? ["Redirecting to sign in..."]
                : [
                    "Warming up your study desk...",
                    "Checking your saved lectures...",
                    "Almost ready!",
                  ]
            }
          />
          {!redirecting ? (
            <div className="grid gap-4 md:grid-cols-3">
              {[0, 1, 2].map((slot) => (
                <div
                  key={slot}
                  className="h-44 animate-pulse rounded-xl border-[1.5px] border-[#D8CFC0] bg-[#FAF6EE]/80"
                />
              ))}
            </div>
          ) : null}
        </div>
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
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#FFFDF8]">
                <AlmyPixelSprite size={30} portraitOnly />
              </div>
              <div className="min-w-0">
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

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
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

      {/* Card Footer Stats & Launch Interactive Visual Lesson */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E0D0] pt-3 font-mono text-[11px] text-[#57534E]">
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3.5 w-3.5 text-[#E86F51]" />
          {lecture.visualStepsCount} steps · {lecture.flashcardsCount} cards
        </span>
        <Link
          href={`/lectures/${encodeURIComponent(lecture.id)}`}
          data-testid={`open-demo-lesson-${lecture.id}`}
          className="btn-tactile rounded-lg bg-[#B8E0A8] px-3 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
        >
          <span>Open Visual Lesson</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}
