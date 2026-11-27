"use client";

import Link from "next/link";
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
  highlights: readonly { label: string; detail: string; wbModeIdx?: number }[];
  tagBg: string;
  icon: typeof Layers;
}

const WHAT_WE_DO_TOOLS: readonly PlainToolBrief[] = [
  {
    showcaseIndex: 1,
    number: "01",
    name: "Animated Visual Lessons",
    subtitle: "Step-by-step moving diagrams",
    description:
      "Turns hard technical slides into animated 2.5D lessons so you actually see concepts move one beat at a time.",
    highlights: [
      {
        label: "Living diagrams",
        detail: "Watch memory, flows, and math animate step by step",
      },
      {
        label: "Synced notes & code",
        detail: "Every animation step highlights the exact line it explains",
      },
    ],
    tagBg: "bg-[#DDD6FE]",
    icon: Layers,
  },
  {
    showcaseIndex: 2,
    number: "02",
    name: "Whiteboard Tutor (3 Modes)",
    subtitle: "Like sitting beside a real private tutor",
    description:
      "3almny teaches your lecture on an interactive whiteboard in three distinct ways depending on how you want to study:",
    highlights: [
      {
        label: "Live Tutor",
        detail: "Watch 3almny sketch & explain with voice; Pause & Ask anytime",
        wbModeIdx: 0,
      },
      {
        label: "Guided Check",
        detail: "Pop-up quizzes mid-lesson to verify you actually got it",
        wbModeIdx: 1,
      },
      {
        label: "Teach It Back",
        detail: "You explain by voice or text and 3almny scores your recall",
        wbModeIdx: 2,
      },
    ],
    tagBg: "bg-[#B8E0A8]",
    icon: PenTool,
  },
  {
    showcaseIndex: 3,
    number: "03",
    name: "Smart Summaries (+ PDF)",
    subtitle: "Two lengths, both export to PDF",
    description:
      "Choose how deep you want to go — whether you are learning the lecture for the first time or reviewing right before the exam.",
    highlights: [
      {
        label: "Detailed Summary",
        detail: "Plain-English notes right beside your professor's real slides",
      },
      {
        label: "Fast Summary (3-Min)",
        detail: "Short numbered exam scan + key formulas + 1-click PDF",
      },
    ],
    tagBg: "bg-[#F4D37B]",
    icon: FileText,
  },
  {
    showcaseIndex: 4,
    number: "04",
    name: "Colorful Cheat Sheet (+ PDF)",
    subtitle: "Interactive study board + 1-page printable PDF",
    description:
      "Pulls the highest-yield exam facts out of a 50-slide deck into one color-coded page you can filter online or print.",
    highlights: [
      {
        label: "Color-coded cards",
        detail: "Formulas, Definitions, Steps, Comparisons, and Exam Traps",
      },
      {
        label: "Night-Before Checklist",
        detail: "Quick self-check items + 1-click colorful A4 PDF download",
      },
    ],
    tagBg: "bg-[#FDECE7]",
    icon: Sparkles,
  },
  {
    showcaseIndex: 5,
    number: "05",
    name: "Slide Chatbot",
    subtitle: "Split-screen slides + instant slide-aware tutor",
    description:
      "Read your slides on the left and chat with 3almny on the right — no copying text or explaining which slide you're on.",
    highlights: [
      {
        label: "Highlight to ask",
        detail: "Select any confusing line on a slide to ask about it directly",
      },
      {
        label: "Clickable citations",
        detail: "Tap [Slide X] in any reply to jump & spotlight that slide",
      },
    ],
    tagBg: "bg-[#B8E0A8]",
    icon: MessageSquare,
  },
] as const;

export default function LandingPage() {
  const { user, status } = useAuth();
  const [showcaseIdx, setShowcaseIdx] = useState(0);
  const [wbModeIdx, setWbModeIdx] = useState(0);

  function handlePreviewTool(index: number, modeIdx?: number) {
    setShowcaseIdx(index);
    if (typeof modeIdx === "number") {
      setWbModeIdx(modeIdx);
    }
    const el = document.getElementById("home-feature-showcase");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader wide />

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 pt-8 pb-20 sm:px-6 lg:px-10 lg:pt-12 xl:px-12">
        {/* Hero Split */}
        <section className="grid items-center gap-10 lg:grid-cols-12 lg:gap-10 xl:gap-14">
          {/* Left: Voice, Headline, Auth-Aware CTAs & Tactile Proof Strip */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]">
              <span className="h-2 w-2 rounded-full bg-[#E86F51]" />
              <span>Interactive university study studio</span>
            </div>

            <h1 className="font-display mt-5 text-4xl leading-[1.05] font-bold tracking-tight text-[#18181B] sm:text-5xl xl:text-[54px]">
              Turn dense lecture slides into a room you can actually think in.
            </h1>

            <p className="mt-5 max-w-[56ch] text-base leading-relaxed text-[#57534E] sm:text-lg">
              Upload one lecture PDF. 3almny strips out syllabus filler and
              turns your slides into animated 2.5D visuals, a 3-mode whiteboard
              tutor, printable summaries, cheat sheets, and a slide-synced chat.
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

              {status === "demo" || status === "unauthenticated" ? (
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
                    <LogIn className="h-4 w-4" />
                    <span>Log In</span>
                  </Link>
                </>
              ) : null}
            </div>

            {/* Compact Studio Highlights Strip (balances hero column height cleanly) */}
            <div className="mt-8 grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className="rounded-xl border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-2.5 shadow-[2px_2px_0px_#18181B]">
                <p className="font-display text-lg font-bold text-[#18181B] sm:text-xl">
                  1 PDF → 5
                </p>
                <p className="mt-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                  Study tools unlocked
                </p>
              </div>
              <div className="rounded-xl border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-2.5 shadow-[2px_2px_0px_#18181B]">
                <p className="font-display text-lg font-bold text-[#E86F51] sm:text-xl">
                  Private TA
                </p>
                <p className="mt-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                  Plain English + pencil
                </p>
              </div>
              <div className="rounded-xl border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-3 py-2.5 shadow-[2px_2px_0px_#18181B]">
                <p className="font-display text-lg font-bold text-[#18181B] sm:text-xl">
                  Zero Fluff
                </p>
                <p className="mt-0.5 font-mono text-[10px] font-bold text-[#57534E]">
                  Admin slides filtered
                </p>
              </div>
            </div>
          </div>

          {/* Right: Interactive 6-Step Animated Feature Tour */}
          <div className="lg:col-span-7">
            <HomeFeatureShowcase
              activeIndex={showcaseIdx}
              whiteboardModeIdx={wbModeIdx}
              onChangeIndex={setShowcaseIdx}
            />
          </div>
        </section>

        {/* Crystal-Clear Guide: What 3almny Does */}
        <section
          aria-labelledby="what-3almny-does-heading"
          className="mt-16 sm:mt-20"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center rounded-full border-[1.5px] border-[#18181B] bg-[#F4D37B] px-3 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                WHAT 3ALMNY DOES
              </span>
              <h2
                id="what-3almny-does-heading"
                className="font-display mt-3 text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl"
              >
                One lecture PDF turns into five clear ways to master it
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#57534E] lg:text-right">
              New here? Every card below explains a study tool in plain English
              — click any card or mode to see it animate live above.
            </p>
          </div>

          {/* Balanced 6-column Bento Grid (Row 1: 2 wide hero tools, Row 2: 3 exam tools — zero empty hole!) */}
          <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
            {WHAT_WE_DO_TOOLS.map((tool, idx) => {
              const Icon = tool.icon;
              const isSelected = showcaseIdx === tool.showcaseIndex;
              const isWideRow = idx < 2;
              return (
                <article
                  key={tool.number}
                  className={`panel-calm flex flex-col p-5 transition-all sm:p-6 ${
                    isWideRow ? "lg:col-span-3" : "lg:col-span-2"
                  } ${
                    isSelected
                      ? "border-[#18181B] ring-2 ring-[#E86F51]/60"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border-2 border-[#18181B] text-[#18181B] shadow-[2px_2px_0px_#18181B] ${tool.tagBg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <button
                      type="button"
                      onClick={() => handlePreviewTool(tool.showcaseIndex)}
                      className="cursor-pointer rounded-md border border-[#18181B]/30 bg-[#FAF6EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#E86F51] hover:border-[#18181B] hover:bg-[#F4D37B] hover:text-[#18181B]"
                    >
                      {tool.number} · Preview ↑
                    </button>
                  </div>

                  <h3 className="font-display mt-3.5 text-lg font-bold text-[#18181B] sm:text-xl">
                    {tool.name}
                  </h3>
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-[#57534E]">
                    {tool.subtitle}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                    {tool.description}
                  </p>

                  <ul
                    className={`mt-4 border-t border-[#E8E0D0] pt-3.5 ${
                      isWideRow && tool.highlights.length === 3
                        ? "grid gap-2 sm:grid-cols-3"
                        : isWideRow
                          ? "grid gap-2 sm:grid-cols-2"
                          : "space-y-2"
                    }`}
                  >
                    {tool.highlights.map((h) => (
                      <li key={h.label} className="text-xs leading-snug">
                        <button
                          type="button"
                          onClick={() =>
                            handlePreviewTool(tool.showcaseIndex, h.wbModeIdx)
                          }
                          className={`group flex h-full w-full cursor-pointer items-start gap-2 rounded-lg p-1.5 text-left transition-colors hover:bg-[#FAF6EE] ${
                            isWideRow
                              ? "border border-[#E8E0D0] bg-[#FAF6EE]/65 p-2.5 hover:border-[#18181B]"
                              : ""
                          }`}
                        >
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E86F51]" />
                          <span className="text-[#57534E]">
                            <strong className="font-semibold text-[#18181B] group-hover:text-[#E86F51]">
                              {h.label}:
                            </strong>{" "}
                            {h.detail}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
