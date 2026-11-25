"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  LogIn,
  PenTool,
  RotateCcw,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { BrandHeader } from "@/components/auth/BrandHeader";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

interface HeroStep {
  index: number;
  label: string;
  codeLine: number;
  note: string;
  hasX: boolean;
  hasP: boolean;
  showArc: boolean;
}

const HERO_STEPS: readonly HeroStep[] = [
  {
    index: 0,
    label: "1. Empty stack",
    codeLine: 0,
    note: "Memory is just numbered boxes waiting for values.",
    hasX: false,
    hasP: false,
    showArc: false,
  },
  {
    index: 1,
    label: "2. Store x = 42",
    codeLine: 1,
    note: "Cube 42 drops into address 102 and gets the label x.",
    hasX: true,
    hasP: false,
    showArc: false,
  },
  {
    index: 2,
    label: "3. Point p to &x",
    codeLine: 2,
    note: "Slot 105 holds 102 — the street address of x.",
    hasX: true,
    hasP: true,
    showArc: false,
  },
  {
    index: 3,
    label: "4. Read *p -> 42",
    codeLine: 3,
    note: "Following p's arrow lands straight on 42. No guesswork.",
    hasX: true,
    hasP: true,
    showArc: true,
  },
] as const;

const PSEUDOCODE_LINES = [
  "// CS201 · Stack Memory Frame",
  "int x = 42;      // slot 102",
  "int *p = &x;     // slot 105 = 102",
  "print(*p);       // follows arc -> 42",
] as const;

const STUDIO_FLOW = [
  {
    step: "01",
    title: "Drop a messy lecture PDF",
    body: "3almny automatically skips grading policies, office hours, and Thank You slides so you only study what shows up on the exam.",
    tag: "Zero logistics fluff",
    tagBg: "bg-[#F4D37B]",
  },
  {
    step: "02",
    title: "Step through living diagrams",
    body: "Hard algorithms and protocols animate one beat at a time alongside synced pseudocode and collapsible topic folders.",
    tag: "2.5D visual steps",
    tagBg: "bg-[#B8E0A8]",
  },
  {
    step: "03",
    title: "Draw it back on the board",
    body: "Sketch the concept on an embedded whiteboard or speak your answer out loud while 3almny checks your understanding.",
    tag: "Active recall",
    tagBg: "bg-[#DDD6FE]",
  },
] as const;

export default function LandingPage() {
  const router = useRouter();
  const { user, status, enterDemoMode } = useAuth();
  const [heroStepIdx, setHeroStepIdx] = useState(3);

  const activeStep = HERO_STEPS[heroStepIdx];

  function handleTryDemo() {
    enterDemoMode();
    router.push("/library");
  }

  return (
    <div className="bg-iso-grid flex min-h-screen flex-col">
      <BrandHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-24 sm:px-6 lg:pt-14">
        {/* Hero Split */}
        <section className="grid items-start gap-10 lg:grid-cols-12 lg:gap-10">
          {/* Left: Voice, Headline & Auth-Aware CTAs */}
          <div className="lg:col-span-6 lg:pt-3">
            <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#18181B] bg-[#FFFDF8] px-3 py-1 font-mono text-xs font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]">
              <span className="h-2 w-2 rounded-full bg-[#E86F51]" />
              <span>Interactive university study studio</span>
            </div>

            <h1 className="font-display mt-5 text-4xl leading-[1.06] font-bold tracking-tight text-[#18181B] sm:text-5xl lg:text-[54px]">
              Turn dense lecture slides into a room you can actually think in.
            </h1>

            <p className="mt-5 max-w-[54ch] text-base leading-relaxed text-[#57534E] sm:text-lg">
              Drop in an 80-slide deck. 3almny cuts out the syllabus filler,
              animates the real ideas step by step, and hands you a whiteboard
              to prove you own them before exam week.
            </p>

            {/* Auth-Aware Action Bar (Section 6 of docs/auth/api.md) */}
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
                    <span>Try Demo Mode</span>
                  </button>
                </>
              ) : null}
            </div>

            {/* Quiet tutor note underneath CTAs */}
            <div className="mt-6 flex items-center gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B]">
                <AlmyPixelSprite size={22} portraitOnly />
              </span>
              <p className="font-mono text-xs text-[#57534E]">
                No credit card, no setup maze. Demo Mode loads 3 sample lectures
                instantly in your browser.
              </p>
            </div>
          </div>

          {/* Right: Signature Interactive Isometric Study Stage */}
          <div className="lg:col-span-6">
            <div className="card-brutal overflow-hidden rounded-xl">
              {/* Studio Window Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#FAF6EE] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-[5px] border-[1.5px] border-[#18181B] bg-[#E86F51] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFFDF8]">
                    CS201
                  </span>
                  <span className="font-display text-sm font-bold text-[#18181B]">
                    Memory &amp; Pointers
                  </span>
                </div>
                <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#DDD6FE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B]">
                  Visual Lesson
                </span>
              </div>

              {/* Interactive Isometric Canvas */}
              <div className="bg-iso-grid relative px-4 pt-5 pb-4 sm:px-6">
                <svg
                  viewBox="0 0 460 190"
                  role="img"
                  aria-label={`Isometric memory diagram showing ${activeStep.label}`}
                  className="mx-auto block h-auto w-full max-w-[460px]"
                >
                  {/* Ground Isometric Memory Strip (3 slots: 102, 104, 105) */}
                  {[
                    { x: 60, y: 120, addr: "102", label: "x" },
                    { x: 180, y: 120, addr: "104", label: null },
                    { x: 300, y: 120, addr: "105", label: "p" },
                  ].map((tile) => (
                    <g key={tile.addr} transform={`translate(${tile.x}, ${tile.y})`}>
                      {/* Isometric base pad */}
                      <polygon
                        points="50,0 100,26 50,52 0,26"
                        fill="#FFFDF8"
                        stroke="#18181B"
                        strokeWidth="2"
                      />
                      <polygon
                        points="0,26 50,52 50,62 0,36"
                        fill="#E8E0D0"
                        stroke="#18181B"
                        strokeWidth="2"
                      />
                      <polygon
                        points="100,26 50,52 50,62 100,36"
                        fill="#D8CFC0"
                        stroke="#18181B"
                        strokeWidth="2"
                      />
                      <text
                        x="50"
                        y="31"
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="#57534E"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        addr {tile.addr}
                      </text>
                    </g>
                  ))}

                  {/* Cube 1: Value 42 in slot 102 (x) */}
                  {activeStep.hasX ? (
                    <g key="cube-x" transform="translate(80, 64)">
                      <g className="animate-cube-drop">
                        {/* Top face */}
                        <polygon
                          points="30,0 60,15 30,30 0,15"
                          fill="#F4D37B"
                          stroke="#18181B"
                          strokeWidth="2"
                        />
                        {/* Left face */}
                        <polygon
                          points="0,15 30,30 30,66 0,51"
                          fill="#E86F51"
                          stroke="#18181B"
                          strokeWidth="2"
                        />
                        {/* Right face */}
                        <polygon
                          points="60,15 30,30 30,66 60,51"
                          fill="#FFFDF8"
                          stroke="#18181B"
                          strokeWidth="2"
                        />
                        <text
                          x="30"
                          y="20"
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          fill="#18181B"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          42
                        </text>
                        {/* Dark pill label: x */}
                        <rect x="15" y="-24" width="30" height="19" rx="9.5" fill="#232326" />
                        <text
                          x="30"
                          y="-11"
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="#FAF6EE"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          x
                        </text>
                      </g>
                    </g>
                  ) : null}

                  {/* Cube 2: Address 102 inside slot 105 (p) */}
                  {activeStep.hasP ? (
                    <g key="cube-p" transform="translate(320, 64)">
                      <g className="animate-cube-drop">
                        {/* Top face */}
                        <polygon
                          points="30,0 60,15 30,30 0,15"
                          fill="#B8E0A8"
                          stroke="#18181B"
                          strokeWidth="2"
                        />
                        {/* Left face */}
                        <polygon
                          points="0,15 30,30 30,66 0,51"
                          fill="#DDD6FE"
                          stroke="#18181B"
                          strokeWidth="2"
                        />
                        {/* Right face */}
                        <polygon
                          points="60,15 30,30 30,66 60,51"
                          fill="#FFFDF8"
                          stroke="#18181B"
                          strokeWidth="2"
                        />
                        <text
                          x="30"
                          y="20"
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="700"
                          fill="#18181B"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          102
                        </text>
                        {/* Dark pill label: p */}
                        <rect x="15" y="-24" width="30" height="19" rx="9.5" fill="#232326" />
                        <text
                          x="30"
                          y="-11"
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="#FAF6EE"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          p
                        </text>
                      </g>
                    </g>
                  ) : null}

                  {/* Pointer Dereference Arc (*p -> 42) */}
                  {activeStep.showArc ? (
                    <g>
                      <path
                        d="M 332 62 C 285 12, 185 12, 134 60"
                        fill="none"
                        stroke="#E86F51"
                        strokeWidth="3"
                        strokeDasharray="6 4"
                      />
                      <polygon points="129,64 139,51 144,61" fill="#E86F51" />
                      <rect
                        x="184"
                        y="10"
                        width="92"
                        height="24"
                        rx="6"
                        fill="#F4D37B"
                        stroke="#18181B"
                        strokeWidth="2"
                      />
                      <text
                        x="230"
                        y="26"
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="#18181B"
                        fontFamily="var(--font-jetbrains-mono), monospace"
                      >
                        *p -&gt; 42
                      </text>
                    </g>
                  ) : null}
                </svg>

                {/* Step Note + Synced Chalkboard Pseudocode */}
                <div className="mt-3 rounded-lg border-2 border-[#18181B] bg-[#232326] p-3 font-mono text-xs text-[#FAF6EE]">
                  {PSEUDOCODE_LINES.map((line, idx) => {
                    const isCurrent = idx === activeStep.codeLine;
                    return (
                      <div
                        key={line}
                        className={`rounded px-2 py-1 transition-colors ${
                          isCurrent
                            ? "bg-[#E86F51] font-bold text-[#FFFDF8]"
                            : "text-[#D6D3D1]"
                        }`}
                      >
                        {line}
                      </div>
                    );
                  })}
                </div>

                <p className="mt-3 text-sm font-medium text-[#18181B]">
                  {activeStep.note}
                </p>

                {/* Step Timeline Controls */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E0D0] pt-3">
                  <div className="flex items-center gap-1.5">
                    {HERO_STEPS.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        onClick={() => setHeroStepIdx(s.index)}
                        aria-label={`Jump to ${s.label}`}
                        className={`h-2.5 cursor-pointer rounded-full border border-[#18181B] transition-all ${
                          s.index === heroStepIdx
                            ? "w-7 bg-[#E86F51]"
                            : "w-2.5 bg-[#FFFDF8] hover:bg-[#F4D37B]"
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHeroStepIdx(0)}
                      aria-label="Replay diagram from step 1"
                      className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroStepIdx((prev) => Math.max(0, prev - 1))}
                      disabled={heroStepIdx === 0}
                      aria-label="Previous step"
                      className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHeroStepIdx((prev) =>
                          prev < HERO_STEPS.length - 1 ? prev + 1 : 0
                        )
                      }
                      className="btn-tactile rounded-md bg-[#B8E0A8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
                    >
                      <span>{heroStepIdx === HERO_STEPS.length - 1 ? "Restart" : "Next"}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Sequential 3-Step Flow */}
        <section aria-labelledby="how-it-works-heading" className="mt-16 sm:mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2
                id="how-it-works-heading"
                className="font-display text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl"
              >
                From raw slides to exam ready in three moves
              </h2>
              <p className="mt-1.5 text-sm text-[#57534E]">
                Quiet paper where you read. Tactile controls where you think.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs text-[#57534E]">
              <FolderOpen className="h-4 w-4 text-[#E86F51]" />
              <span>5 tabs · 1 calm workspace</span>
            </div>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {STUDIO_FLOW.map((item) => (
              <article key={item.step} className="panel-calm flex flex-col p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#E86F51]">
                    {item.step}
                  </span>
                  <span
                    className={`rounded-full border-[1.5px] border-[#18181B] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#18181B] ${item.tagBg}`}
                  >
                    {item.tag}
                  </span>
                </div>
                <h3 className="font-display mt-4 text-xl font-bold text-[#18181B]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                  {item.body}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Quiet Bottom Callout Strip */}
        <section className="mt-12 rounded-xl border-2 border-[#18181B] bg-[#232326] p-6 text-[#FAF6EE] shadow-[4px_4px_0px_#E86F51] sm:p-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#F4D37B]">
                <PenTool className="h-3.5 w-3.5" />
                <span>BUILT FOR UNIVERSITY CRAM NIGHTS</span>
              </div>
              <h2 className="font-display mt-2 text-2xl font-bold text-[#FFFDF8]">
                Want to explore without signing up first?
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#D6D3D1]">
                Jump straight into Demo Mode with three pre-loaded CS &amp; Math
                lectures — zero account needed, completely isolated in your browser.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {status === "authenticated" ? (
                <Link
                  href="/library"
                  className="btn-tactile rounded-lg bg-[#B8E0A8] px-5 py-2.5 text-sm font-bold text-[#18181B]"
                >
                  Open your Library
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleTryDemo}
                  className="btn-tactile rounded-lg bg-[#F4D37B] px-5 py-2.5 text-sm font-bold text-[#18181B]"
                >
                  Launch Demo Library
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
