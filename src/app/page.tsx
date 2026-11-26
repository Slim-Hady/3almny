"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  FileText,
  Layers,
  LogIn,
  MessageSquare,
  PenTool,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { HomeFeatureShowcase } from "@/components/home/HomeFeatureShowcase";

interface PlainToolBrief {
  showcaseIndex: number;
  number: string;
  name: string;
  subtitle: string;
  description: string;
  tagBg: string;
  icon: typeof Layers;
}

const WHAT_WE_DO_TOOLS: readonly PlainToolBrief[] = [
  {
    showcaseIndex: 1,
    number: "01",
    name: "Animated Visual Lessons",
    subtitle: "See how tough topics work step by step",
    description:
      "Turns dense technical slides into living 2.5D animations with synced notes and code, so you actually see what is happening instead of memorizing static text.",
    tagBg: "bg-[#DDD6FE]",
    icon: Layers,
  },
  {
    showcaseIndex: 2,
    number: "02",
    name: "Whiteboard Tutor",
    subtitle: "Live explanation · Quick checks · Teach it back",
    description:
      "3almny draws your lecture on an interactive whiteboard like a real tutor — watch step by step, answer quick pop-up checks, or explain it back to test your memory.",
    tagBg: "bg-[#B8E0A8]",
    icon: PenTool,
  },
  {
    showcaseIndex: 3,
    number: "03",
    name: "Detailed & Fast Summaries",
    subtitle: "Deep notes or 3-min scan + PDF export",
    description:
      "Get clear slide-by-slide explanations right next to your professor's real slides, or switch to a 3-minute exam scan. Download either version as a clean PDF.",
    tagBg: "bg-[#F4D37B]",
    icon: FileText,
  },
  {
    showcaseIndex: 4,
    number: "04",
    name: "Colorful Cheat Sheet",
    subtitle: "Interactive board + 1-page printable PDF",
    description:
      "Collects every formula, key definition, checklist, and common exam trap into one color-coded study sheet you can review online or print as a PDF.",
    tagBg: "bg-[#FDECE7]",
    icon: Sparkles,
  },
  {
    showcaseIndex: 5,
    number: "05",
    name: "Slide Chatbot",
    subtitle: "Your slides on the left · 3almny on the right",
    description:
      "Read your lecture slides side by side with a tutor that always knows which slide you are looking at — highlight any line to ask and jump straight to cited slides.",
    tagBg: "bg-[#B8E0A8]",
    icon: MessageSquare,
  },
] as const;

export default function LandingPage() {
  const router = useRouter();
  const { user, status, enterDemoMode } = useAuth();
  const [showcaseIdx, setShowcaseIdx] = useState(0);

  function handleTryDemo() {
    enterDemoMode();
    router.push("/library");
  }

  function handlePreviewTool(index: number) {
    setShowcaseIdx(index);
    const el = document.getElementById("home-feature-showcase");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-20 sm:px-6 lg:pt-14">
        {/* Hero Split */}
        <section className="grid items-start gap-10 lg:grid-cols-12 lg:gap-10">
          {/* Left: Voice, Headline & Auth-Aware CTAs */}
          <div className="lg:col-span-5 lg:pt-4">
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]">
              <span className="h-2 w-2 rounded-full bg-[#E86F51]" />
              <span>Interactive university study studio</span>
            </div>

            <h1 className="font-display mt-5 text-4xl leading-[1.06] font-bold tracking-tight text-[#18181B] sm:text-5xl">
              Turn dense lecture slides into a room you can actually think in.
            </h1>

            <p className="mt-5 max-w-[50ch] text-base leading-relaxed text-[#57534E] sm:text-lg">
              Upload one lecture PDF. 3almny strips out syllabus filler and
              turns your slides into animated visuals, a live whiteboard tutor,
              printable summaries, cheat sheets, and a slide-synced chat.
            </p>

            {/* Auth-Aware Action Bar */}
            <div
              data-testid="landing-cta-group"
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              {status === "loading" ? (
                <div className="flex gap-3">
                  <div className="h-12 w-40 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FFFDF8]" />
                  <div className="h-12 w-32 animate-pulse rounded-lg border-2 border-[#D8CFC0] bg-[#FFFDF8]" />
                </div>
              ) : null}

              {status === "authenticated" && user ? (
                <>
                  <Link
                    href="/library"
                    data-testid="landing-open-library"
                    className="btn-tactile rounded-lg bg-[#B8E0A8] px-5 py-3 text-base font-bold text-[#18181B]"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>Open Library</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <span
                    data-testid="landing-user-pill"
                    className="inline-flex items-center gap-2 rounded-lg border-2 border-[#18181B] bg-[#FFFDF8] px-4 py-2.5 font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]"
                  >
                    <UserCheck className="h-4 w-4 text-[#E86F51]" />
                    <span>Signed in as {user.username}</span>
                  </span>
                </>
              ) : null}

              {status === "demo" ? (
                <>
                  <Link
                    href="/library"
                    data-testid="landing-continue-demo"
                    className="btn-tactile rounded-lg bg-[#B8E0A8] px-5 py-3 text-base font-bold text-[#18181B]"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Continue Demo</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login"
                    data-testid="landing-demo-signin"
                    className="btn-tactile rounded-lg bg-[#FFFDF8] px-5 py-3 text-base font-bold text-[#18181B]"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Sign In</span>
                  </Link>
                </>
              ) : null}

              {status === "unauthenticated" ? (
                <>
                  <Link
                    href="/signup"
                    data-testid="landing-signup-cta"
                    className="btn-tactile rounded-lg bg-[#E86F51] px-5 py-3 text-base font-bold text-[#FFFDF8]"
                  >
                    <span>Get Started Free</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login"
                    data-testid="landing-login-cta"
                    className="btn-tactile rounded-lg bg-[#FFFDF8] px-5 py-3 text-base font-bold text-[#18181B]"
                  >
                    <span>Log In</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleTryDemo}
                    data-testid="landing-try-demo"
                    className="btn-tactile rounded-lg bg-[#F4D37B] px-5 py-3 text-base font-bold text-[#18181B]"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>Try Demo</span>
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {/* Right: Interactive 6-Step Animated Feature Tour */}
          <div className="lg:col-span-7">
            <HomeFeatureShowcase
              activeIndex={showcaseIdx}
              onChangeIndex={setShowcaseIdx}
            />
          </div>
        </section>

        {/* Simple Plain-English Guide: What 3almny Does */}
        <section
          aria-labelledby="what-3almny-does-heading"
          className="mt-16 sm:mt-20"
        >
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-full border-[1.5px] border-[#18181B] bg-[#F4D37B] px-3 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
              WHAT 3ALMNY DOES
            </span>
            <h2
              id="what-3almny-does-heading"
              className="font-display mt-3 text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl"
            >
              One lecture PDF turns into five simple ways to study
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#57534E] sm:text-base">
              Upload your slides once and choose the study tool that helps you
              most right now. Click any card below to preview it live above.
            </p>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WHAT_WE_DO_TOOLS.map((tool) => {
              const Icon = tool.icon;
              const isSelected = showcaseIdx === tool.showcaseIndex;
              return (
                <button
                  key={tool.number}
                  type="button"
                  onClick={() => handlePreviewTool(tool.showcaseIndex)}
                  className={`panel-calm flex cursor-pointer flex-col p-5 text-left transition-all hover:-translate-y-0.5 ${
                    isSelected
                      ? "border-[#18181B] ring-2 ring-[#E86F51]/60"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#18181B] text-[#18181B] shadow-[2px_2px_0px_#18181B] ${tool.tagBg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-xs font-bold text-[#E86F51]">
                      {tool.number} · Preview ↑
                    </span>
                  </div>

                  <h3 className="font-display mt-3.5 text-lg font-bold text-[#18181B]">
                    {tool.name}
                  </h3>
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-[#57534E]">
                    {tool.subtitle}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                    {tool.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
