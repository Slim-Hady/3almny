"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Hand,
  HelpCircle,
  Mic,
  RotateCcw,
  Sparkles,
  Upload,
  Volume2,
  Zap,
} from "lucide-react";
import { AlmyPixelSprite } from "@/components/mascot/AlmyMascot";

export interface ShowcaseFeatureMeta {
  id: string;
  stepNumber: string;
  shortLabel: string;
  badgeBg: string;
  title: string;
  caption: string;
}

export const SHOWCASE_FEATURES: readonly ShowcaseFeatureMeta[] = [
  {
    id: "upload",
    stepNumber: "01",
    shortLabel: "Upload",
    badgeBg: "bg-[#F4D37B]",
    title: "Upload 1 lecture PDF -> unlock 5 study tools",
    caption:
      "Drop your professor's slides once. 3almny skips syllabus & office-hours filler and prepares all 5 study tools automatically.",
  },
  {
    id: "visual",
    stepNumber: "02",
    shortLabel: "Visuals",
    badgeBg: "bg-[#DDD6FE]",
    title: "Animated 2.5D lessons — step by step",
    caption:
      "Hard diagrams come alive one move at a time alongside synced code & explanations, so you see how ideas work instead of guessing.",
  },
  {
    id: "whiteboard",
    stepNumber: "03",
    shortLabel: "Whiteboard",
    badgeBg: "bg-[#B8E0A8]",
    title: "Whiteboard Tutor — 3 different study modes",
    caption:
      "Pick how you want to learn on the whiteboard: watch 3almny explain live, test yourself with pop-up checks, or teach it back for a score.",
  },
  {
    id: "summary",
    stepNumber: "04",
    shortLabel: "Summary",
    badgeBg: "bg-[#F4D37B]",
    title: "Lecture Summary — Detailed or 3-Min Fast (+ PDF)",
    caption:
      "Read deep slide-by-slide explanations right next to your professor's real slides, or scan a 3-minute exam summary — both export to PDF.",
  },
  {
    id: "cheatsheet",
    stepNumber: "05",
    shortLabel: "Cheat Sheet",
    badgeBg: "bg-[#FDECE7]",
    title: "Colorful Cheat Sheet — Web board + 1-Page PDF",
    caption:
      "Every formula, definition, step-by-step rule, and exam trap grouped by color on the site — ready to print as a crisp 1-page PDF.",
  },
  {
    id: "chat",
    stepNumber: "06",
    shortLabel: "Slide Chat",
    badgeBg: "bg-[#B8E0A8]",
    title: "Slide Chatbot — Split-screen tutor synced to your slide",
    caption:
      "Read your slides on the left, highlight anything to ask 3almny on the right, and click cited slide badges to jump straight to proof.",
  },
] as const;

/* -------------------------------------------------------------------------- */
/* Step 1: Upload PDF -> Filter Fluff -> Unlock All 5 Tools                   */
/* -------------------------------------------------------------------------- */
function UploadStagePreview() {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPhase((prev) => (prev + 1) % 3);
    }, 1900);
    return () => window.clearInterval(id);
  }, []);

  const slides = [
    { num: 1, title: "Syllabus & Grading", keep: false },
    { num: 6, title: "Memory & Pointers", keep: true },
    { num: 14, title: "Stack vs. Heap", keep: true },
    { num: 46, title: "Thank You! Q&A", keep: false },
  ];

  const unlockedTools = [
    "1. Visuals",
    "2. Whiteboard",
    "3. Summary",
    "4. Cheat Sheet",
    "5. Slide Chat",
  ];

  return (
    <div className="space-y-2.5">
      <motion.div
        animate={{ y: phase === 0 ? [0, -3, 0] : 0 }}
        transition={{ duration: 0.9, type: "tween" }}
        className="flex items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#18181B] bg-[#FFFDF8] px-3 py-2.5 shadow-[2px_2px_0px_#18181B]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#E86F51] text-[#FFFDF8]">
            <Upload className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-bold text-[#18181B]">
              CS201_Memory_Pointers.pdf
            </p>
            <p className="font-mono text-[10px] text-[#57534E]">
              {phase === 0
                ? "1. Drop your lecture PDF..."
                : phase === 1
                  ? "2. Skipping syllabus & filler slides..."
                  : "3. Ready! All 5 study tools unlocked"}
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full border border-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B] ${
            phase === 2 ? "bg-[#B8E0A8]" : "bg-[#F4D37B]"
          }`}
        >
          {phase === 2 ? "Ready" : phase === 1 ? "Filtering" : "46 slides"}
        </span>
      </motion.div>

      <div className="grid grid-cols-2 gap-2">
        {slides.map((s, idx) => {
          const scanned = phase >= 1;
          const dimmed = scanned && !s.keep;
          return (
            <motion.div
              key={s.num}
              animate={{
                opacity: dimmed ? 0.45 : 1,
                scale: phase === 2 && s.keep ? [1, 1.02, 1] : 1,
              }}
              transition={{ duration: 0.35, delay: idx * 0.05, type: "tween" }}
              className={`rounded-lg border-[1.5px] border-[#18181B] px-2.5 py-2 ${
                s.keep && scanned ? "bg-[#FFFDF8]" : "bg-[#FAF6EE]"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] font-bold text-[#57534E]">
                  Slide {s.num}
                </span>
                {scanned ? (
                  s.keep ? (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[#B8E0A8] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      Exam Content
                    </span>
                  ) : (
                    <span className="rounded bg-[#E8E0D0] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#57534E] line-through">
                      Fluff Skipped
                    </span>
                  )
                ) : (
                  <span className="h-2 w-10 rounded bg-[#E8E0D0]" />
                )}
              </div>
              <p
                className={`mt-1 truncate text-xs font-bold text-[#18181B] ${
                  dimmed ? "line-through" : ""
                }`}
              >
                {s.title}
              </p>
            </motion.div>
          );
        })}
      </div>

      {/* Unlocked 5 Study Tools Strip */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-2">
        <span className="font-mono text-[9px] font-bold uppercase text-[#57534E]">
          Unlocked:
        </span>
        {unlockedTools.map((label, idx) => (
          <motion.span
            key={label}
            animate={{
              opacity: phase === 2 ? 1 : 0.45,
              y: phase === 2 ? 0 : 2,
            }}
            transition={{ duration: 0.25, delay: idx * 0.05, type: "tween" }}
            className={`rounded-md border border-[#18181B] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B] ${
              phase === 2 ? "bg-[#F4D37B]" : "bg-[#FAF6EE]"
            }`}
          >
            {label}
          </motion.span>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 2: Animated 2.5D Visual Lesson Preview                                */
/* -------------------------------------------------------------------------- */
const ISO_BEATS = [
  {
    badge: "Step 1 of 3 · Store value 42 in address 102",
    code: "int x = 42;    // drops into addr 102",
  },
  {
    badge: "Step 2 of 3 · Pointer p saves 102 (x's address)",
    code: "int *p = &x;   // stores 102 in addr 105",
  },
  {
    badge: "Step 3 of 3 · Dereference *p follows arrow -> 42",
    code: "print(*p);     // follows arc -> 42",
  },
] as const;

function Visual25DPreview() {
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setBeat((prev) => (prev + 1) % 3);
    }, 1800);
    return () => window.clearInterval(id);
  }, []);

  const hasX = beat >= 0;
  const hasP = beat >= 1;
  const showArc = beat >= 2;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-md border border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
          {ISO_BEATS[beat].badge}
        </span>
        <span className="font-mono text-[10px] font-bold text-[#57534E]">
          Play step-by-step
        </span>
      </div>

      <div className="bg-iso-grid rounded-xl border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-2 pt-2.5 pb-1.5">
        <svg
          viewBox="0 0 460 172"
          role="img"
          aria-label="Animated 2.5D memory pointer visualization"
          className="mx-auto block h-auto w-full max-w-[420px]"
        >
          {[
            { x: 60, y: 104, addr: "102" },
            { x: 180, y: 104, addr: "104" },
            { x: 300, y: 104, addr: "105" },
          ].map((tile) => (
            <g key={tile.addr} transform={`translate(${tile.x}, ${tile.y})`}>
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

          {hasX ? (
            <g transform="translate(80, 48)">
              <motion.g
                key="iso-x"
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, type: "tween" }}
              >
                <polygon
                  points="30,0 60,15 30,30 0,15"
                  fill="#F4D37B"
                  stroke="#18181B"
                  strokeWidth="2"
                />
                <polygon
                  points="0,15 30,30 30,66 0,51"
                  fill="#E86F51"
                  stroke="#18181B"
                  strokeWidth="2"
                />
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
                <rect x="15" y="-23" width="30" height="18" rx="9" fill="#232326" />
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
              </motion.g>
            </g>
          ) : null}

          {hasP ? (
            <g transform="translate(320, 48)">
              <motion.g
                key="iso-p"
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, type: "tween" }}
              >
                <polygon
                  points="30,0 60,15 30,30 0,15"
                  fill="#B8E0A8"
                  stroke="#18181B"
                  strokeWidth="2"
                />
                <polygon
                  points="0,15 30,30 30,66 0,51"
                  fill="#DDD6FE"
                  stroke="#18181B"
                  strokeWidth="2"
                />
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
                <rect x="15" y="-23" width="30" height="18" rx="9" fill="#232326" />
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
              </motion.g>
            </g>
          ) : null}

          {showArc ? (
            <motion.g
              key="iso-arc"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, type: "tween" }}
            >
              <path
                d="M 332 46 C 285 2, 185 2, 134 44"
                fill="none"
                stroke="#E86F51"
                strokeWidth="3"
                strokeDasharray="6 4"
              />
              <polygon points="129,48 139,35 144,45" fill="#E86F51" />
              <rect
                x="184"
                y="2"
                width="92"
                height="23"
                rx="6"
                fill="#F4D37B"
                stroke="#18181B"
                strokeWidth="2"
              />
              <text
                x="230"
                y="17"
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#18181B"
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                *p -&gt; 42
              </text>
            </motion.g>
          ) : null}
        </svg>
      </div>

      <div className="rounded-lg border-2 border-[#18181B] bg-[#232326] p-2 font-mono text-[11px] text-[#FAF6EE]">
        {ISO_BEATS.map((item, idx) => (
          <div
            key={item.code}
            className={`rounded px-2 py-0.5 transition-colors ${
              idx === beat
                ? "bg-[#E86F51] font-bold text-[#FFFDF8]"
                : "text-[#D6D3D1]"
            }`}
          >
            {item.code}
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 3: Whiteboard Tutor — 3 Distinct Live Mode Demonstrations             */
/* -------------------------------------------------------------------------- */
const WHITEBOARD_MODES = [
  {
    id: "live",
    label: "Mode 1 · Live Tutor",
    shortSub: "Watch & listen",
    pillBg: "bg-[#F4D37B]",
    explain:
      "3almny sketches your lecture live on a whiteboard with voice narration — hit Pause & Ask anytime.",
  },
  {
    id: "guided",
    label: "Mode 2 · Guided Check",
    shortSub: "Pop-up quizzes",
    pillBg: "bg-[#DDD6FE]",
    explain:
      "3almny pauses mid-explanation and pops up quick quiz checks to confirm you understood before moving on.",
  },
  {
    id: "teach",
    label: "Mode 3 · Teach It Back",
    shortSub: "You explain & get scored",
    pillBg: "bg-[#B8E0A8]",
    explain:
      "Roles flip! You explain the topic by voice or text, and 3almny grades your recall & flags missed points.",
  },
] as const;

function WhiteboardTutorPreview({
  initialModeIdx = 0,
}: {
  initialModeIdx?: number;
}) {
  const [modeIdx, setModeIdx] = useState(initialModeIdx);
  const [userPicked, setUserPicked] = useState(false);

  useEffect(() => {
    setModeIdx(initialModeIdx);
  }, [initialModeIdx]);

  useEffect(() => {
    if (userPicked) return;
    const id = window.setInterval(() => {
      setModeIdx((prev) => (prev + 1) % WHITEBOARD_MODES.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, [userPicked]);

  const activeMode = WHITEBOARD_MODES[modeIdx];

  return (
    <div className="space-y-2.5">
      {/* 3 Distinct Mode Tabs with plain-English sublabels */}
      <div className="grid grid-cols-3 gap-1.5">
        {WHITEBOARD_MODES.map((m, idx) => {
          const isCurrent = idx === modeIdx;
          return (
            <button
              key={m.id}
              type="button"
              data-testid={`wb-preview-mode-${m.id}`}
              onClick={() => {
                setUserPicked(true);
                setModeIdx(idx);
              }}
              className={`cursor-pointer rounded-lg border-[1.5px] border-[#18181B] px-2 py-1.5 text-left transition-all ${
                isCurrent
                  ? `${m.pillBg} shadow-[2px_2px_0px_#18181B]`
                  : "bg-[#FFFDF8] opacity-80 hover:opacity-100"
              }`}
            >
              <p className="font-mono text-[10px] font-bold leading-tight text-[#18181B]">
                {m.label}
              </p>
              <p className="mt-0.5 text-[9px] font-medium text-[#44403C]">
                {m.shortSub}
              </p>
            </button>
          );
        })}
      </div>

      {/* Mode-Specific Living Mini-Scene */}
      <div className="min-h-[168px] overflow-hidden rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] p-3">
        <AnimatePresence mode="wait">
          {modeIdx === 0 ? (
            /* MODE 1: LIVE TUTOR — animated drawing + speaking + Pause & Ask */
            <motion.div
              key="wb-scene-live"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, type: "tween" }}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-[#F4D37B] px-2 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                  <Volume2 className="h-3 w-3" />
                  3ALMNY DRAWING &amp; SPEAKING LIVE
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-[#18181B] bg-[#DDD6FE] px-2 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                  <Hand className="h-2.5 w-2.5" />
                  Pause &amp; Ask
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg border border-dashed border-[#D8CFC0] bg-[#FAF6EE] p-2.5">
                <motion.div
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, type: "tween" }}
                  className="rounded-lg border-2 border-[#18181B] bg-[#FDECE7] px-2 py-1.5 text-center"
                >
                  <p className="font-display text-xs font-bold text-[#18181B]">
                    Stack Frame
                  </p>
                  <p className="font-mono text-[9px] text-[#57534E]">
                    Auto LIFO cleanup
                  </p>
                </motion.div>

                <motion.div
                  animate={{ x: [0, 3, 0] }}
                  transition={{ duration: 1.1, repeat: Infinity, type: "tween" }}
                  className="font-mono text-xs font-bold text-[#E86F51]"
                >
                  ━━▶
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, delay: 0.25, type: "tween" }}
                  className="rounded-lg border-2 border-[#18181B] bg-[#EAF6E5] px-2 py-1.5 text-center"
                >
                  <p className="font-display text-xs font-bold text-[#18181B]">
                    Heap Block
                  </p>
                  <p className="font-mono text-[9px] text-[#57534E]">
                    Dynamic · free()
                  </p>
                </motion.div>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-[#18181B] bg-[#232326] px-2.5 py-1.5 text-[#FAF6EE]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#F4D37B] bg-[#F4D37B]">
                  <AlmyPixelSprite size={20} mood="cheering" portraitOnly />
                </span>
                <p className="text-[10px] leading-snug">
                  &ldquo;Watch how Stack frames pop automatically, while Heap
                  blocks live until you call free().&rdquo;
                </p>
              </div>
            </motion.div>
          ) : modeIdx === 1 ? (
            /* MODE 2: GUIDED CHECK — pop-up interactive brain check quiz */
            <motion.div
              key="wb-scene-guided"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, type: "tween" }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-[#DDD6FE] px-2 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                  <HelpCircle className="h-3 w-3" />
                  MID-LESSON POP-UP BRAIN CHECK
                </span>
                <span className="font-mono text-[9px] font-bold text-[#57534E]">
                  Board paused
                </span>
              </div>

              <div className="rounded-lg border-2 border-[#18181B] bg-[#FAF6EE] p-2.5 shadow-[2px_2px_0px_#18181B]">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#18181B] bg-[#F4D37B]">
                    <AlmyPixelSprite size={20} mood="thinking" portraitOnly />
                  </span>
                  <p className="text-xs font-bold text-[#18181B]">
                    Quick check! Which memory area cleans up local variables
                    automatically?
                  </p>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2">
                  <motion.div
                    animate={{ scale: [1, 1.03, 1] }}
                    transition={{ duration: 1.2, repeat: Infinity, type: "tween" }}
                    className="flex items-center justify-between rounded-md border-2 border-[#18181B] bg-[#B8E0A8] px-2.5 py-1.5 font-mono text-[10px] font-bold text-[#18181B]"
                  >
                    <span>A) Stack</span>
                    <span className="inline-flex items-center gap-0.5 rounded bg-[#18181B] px-1 py-0.5 text-[9px] text-[#B8E0A8]">
                      <Check className="h-2.5 w-2.5" />
                      Right!
                    </span>
                  </motion.div>
                  <div className="rounded-md border border-[#18181B]/35 bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-[10px] text-[#57534E]">
                    B) Heap
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            /* MODE 3: TEACH IT BACK — student speaks/types, 3almny scores recall */
            <motion.div
              key="wb-scene-teach"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, type: "tween" }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded bg-[#B8E0A8] px-2 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                  <Mic className="h-3 w-3" />
                  YOUR TURN TO TEACH 3ALMNY
                </span>
                <span className="rounded-full border border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B]">
                  Score: 92%
                </span>
              </div>

              <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-2.5 py-2 text-[11px] text-[#18181B]">
                <span className="font-mono text-[9px] font-bold uppercase text-[#E86F51]">
                  You explained:{" "}
                </span>
                &ldquo;Stack auto-frees when a function returns, while Heap
                needs manual free().&rdquo;
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono text-[9.5px]">
                <div className="rounded-md border border-[#18181B] bg-[#EAF6E5] px-2 py-1.5 font-bold text-[#18181B]">
                  ✓ Nailed: LIFO Stack &amp; free()
                </div>
                <div className="rounded-md border border-[#18181B] bg-[#FFFBEB] px-2 py-1.5 font-bold text-[#18181B]">
                  + Tip: Also mention memory leaks
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mode-specific plain-English explanation */}
      <p className="rounded-lg border border-[#D8CFC0] bg-[#FFFDF8] px-3 py-1.5 text-xs font-medium text-[#18181B]">
        <strong className="font-mono text-[10px] uppercase text-[#E86F51]">
          {activeMode.label}:{" "}
        </strong>
        {activeMode.explain}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 4: Summary (Detailed & Fast + PDF) Preview                            */
/* -------------------------------------------------------------------------- */
function SummaryModesPreview() {
  const [mode, setMode] = useState<"detailed" | "fast">("detailed");
  const [userPicked, setUserPicked] = useState(false);

  useEffect(() => {
    if (userPicked) return;
    const id = window.setInterval(() => {
      setMode((prev) => (prev === "detailed" ? "fast" : "detailed"));
    }, 2800);
    return () => window.clearInterval(id);
  }, [userPicked]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-0.5">
          <button
            type="button"
            onClick={() => {
              setUserPicked(true);
              setMode("detailed");
            }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[10px] font-bold text-[#18181B] ${
              mode === "detailed" ? "bg-[#F4D37B]" : ""
            }`}
          >
            <BookOpen className="h-3 w-3" />
            Detailed + Slides
          </button>
          <button
            type="button"
            onClick={() => {
              setUserPicked(true);
              setMode("fast");
            }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[10px] font-bold text-[#18181B] ${
              mode === "fast" ? "bg-[#B8E0A8]" : ""
            }`}
          >
            <Zap className="h-3 w-3" />
            Fast (3-Min Scan)
          </button>
        </div>

        <span className="inline-flex items-center gap-1 rounded-md border-[1.5px] border-[#18181B] bg-[#E86F51] px-2 py-1 font-mono text-[10px] font-bold text-[#FFFDF8]">
          <Download className="h-3 w-3" />
          Download PDF
        </span>
      </div>

      <AnimatePresence mode="wait">
        {mode === "detailed" ? (
          <motion.div
            key="sum-detailed"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, type: "tween" }}
            className="grid grid-cols-12 gap-2.5 rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] p-3"
          >
            <div className="col-span-5 flex flex-col justify-between rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-2">
              <div className="rounded bg-[#18181B] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#F4D37B]">
                PROFESSOR&apos;S SLIDE 6
              </div>
              <div className="my-2 space-y-1">
                <div className="h-2 w-4/5 rounded bg-[#18181B]/75" />
                <div className="h-1.5 w-full rounded bg-[#D8CFC0]" />
                <div className="flex items-center gap-1 pt-1">
                  <span className="h-5 flex-1 rounded border border-[#18181B] bg-[#F4D37B]/70" />
                  <span className="font-mono text-[9px] font-bold text-[#E86F51]">
                    →
                  </span>
                  <span className="h-5 flex-1 rounded border border-[#18181B] bg-[#B8E0A8]/70" />
                </div>
              </div>
              <span className="font-mono text-[9px] text-[#57534E]">
                Real slide · Zoomable
              </span>
            </div>

            <div className="col-span-7 space-y-1.5">
              <p className="font-mono text-[9px] font-bold uppercase text-[#E86F51]">
                Detailed Plain-English Notes
              </p>
              <p className="text-[11px] leading-snug text-[#18181B]">
                A pointer stores another variable&apos;s address — not a copy.
                Writing <code className="rounded bg-[#FAF6EE] px-1">*p = 99</code>{" "}
                updates the original variable in place.
              </p>
              <div className="rounded-md border border-[#18181B]/30 bg-[#FDECE7] px-2 py-1 font-mono text-[9px] font-bold text-[#18181B]">
                Exam Tip: Trace p = q vs. *p = *q
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="sum-fast"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25, type: "tween" }}
            className="grid grid-cols-2 gap-2 rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] p-3"
          >
            <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-2">
              <span className="rounded bg-[#B8E0A8] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                01 · Slides 6–9
              </span>
              <p className="mt-1 text-xs font-bold text-[#18181B]">
                Addresses &amp; *p
              </p>
              <p className="mt-0.5 text-[10px] text-[#57534E]">
                &amp;x gets address; *p reads or writes the target slot.
              </p>
            </div>
            <div className="rounded-lg border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-2">
              <span className="rounded bg-[#B8E0A8] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                02 · Slides 14–16
              </span>
              <p className="mt-1 text-xs font-bold text-[#18181B]">
                Stack vs. Heap
              </p>
              <p className="mt-0.5 text-[10px] text-[#57534E]">
                Stack auto-frees on return; Heap needs manual free().
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 5: Colorful Cheat Sheet (+ Interactive Filter + Checklist + PDF)      */
/* -------------------------------------------------------------------------- */
function CheatSheetPreview() {
  const [filter, setFilter] = useState<string>("ALL");

  const cards = [
    {
      cat: "FORMULA",
      tag: "FORMULA",
      tagBg: "bg-[#F4D37B]",
      cardBg: "bg-[#FFFBEB]",
      title: "Pointer Math",
      body: "addr(a[i]) = base + i × sizeof(T)",
    },
    {
      cat: "DEFINITION",
      tag: "DEFINITION",
      tagBg: "bg-[#B8E0A8]",
      cardBg: "bg-[#F0F9ED]",
      title: "nullptr Guard",
      body: "Sentinel 0x0 — always check before *p.",
    },
    {
      cat: "TRAP",
      tag: "EXAM TRAP",
      tagBg: "bg-[#E86F51] text-[#FFFDF8]",
      cardBg: "bg-[#FFF1EE]",
      title: "Dangling Pointer",
      body: "Never read *p after calling free(p)!",
    },
    {
      cat: "STEPS",
      tag: "STEPS",
      tagBg: "bg-[#DDD6FE]",
      cardBg: "bg-[#F5F2FF]",
      title: "Safe Heap Rule",
      body: "1. malloc  2. check  3. free  4. = nullptr",
    },
  ];

  const visible =
    filter === "ALL" ? cards : cards.filter((c) => c.cat === filter);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: "ALL", label: "All" },
            { id: "FORMULA", label: "Formulas" },
            { id: "TRAP", label: "Exam Traps" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono text-[9.5px] font-bold ${
                filter === tab.id
                  ? "border-[#18181B] bg-[#18181B] text-[#FAF6EE]"
                  : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border-[1.5px] border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#18181B]">
          <Download className="h-3 w-3" />
          1-Page Colorful PDF
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {visible.map((c, idx) => (
          <motion.div
            key={c.tag}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: idx * 0.05, type: "tween" }}
            className={`rounded-lg border-2 border-[#18181B] p-2 shadow-[2px_2px_0px_#18181B] ${c.cardBg}`}
          >
            <span
              className={`inline-block rounded px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-[#18181B] ${c.tagBg}`}
            >
              {c.tag}
            </span>
            <p className="mt-1 font-display text-xs font-bold text-[#18181B]">
              {c.title}
            </p>
            <p className="mt-0.5 font-mono text-[9.5px] leading-snug text-[#44403C]">
              {c.body}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-md border border-[#18181B]/30 bg-[#FFFDF8] px-2.5 py-1 font-mono text-[9.5px] text-[#18181B]">
        <span>☑ Night-Before Rapid Self-Checklist included</span>
        <span className="font-bold text-[#E86F51]">Print-ready A4</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Step 6: Split-Screen Slide Chatbot Preview (Highlight -> Ask -> Citation)  */
/* -------------------------------------------------------------------------- */
function SlideChatbotPreview() {
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setBeat((prev) => (prev + 1) % 3);
    }, 1800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="grid grid-cols-12 gap-2.5">
      {/* Left: Your Lecture Slides */}
      <motion.div
        animate={{
          borderColor: beat === 2 ? "#E86F51" : "#18181B",
        }}
        transition={{ duration: 0.25, type: "tween" }}
        className="col-span-5 flex flex-col justify-between rounded-xl border-2 bg-[#FFFDF8] p-2.5"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="rounded bg-[#F4D37B] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
            Slide 6
          </span>
          <span className="font-mono text-[9px] font-bold text-[#E86F51]">
            {beat === 2 ? "Spotlighted!" : "Your Slides"}
          </span>
        </div>

        <div className="my-2 rounded-lg border border-[#D8CFC0] bg-[#FAF6EE] p-2">
          <p className="font-display text-[11px] font-bold text-[#18181B]">
            Pointer Dereference
          </p>
          <p className="mt-1 font-mono text-[9px] text-[#57534E]">
            int *p = &amp;x;
          </p>
          <p
            className={`mt-0.5 rounded px-1 font-mono text-[9px] transition-colors ${
              beat >= 0
                ? "bg-[#F4D37B] font-bold text-[#18181B]"
                : "text-[#57534E]"
            }`}
          >
            *p = 99; // updates x
          </p>
        </div>

        <motion.div
          animate={{ opacity: beat === 0 ? 1 : 0.7 }}
          className="inline-flex items-center gap-1 rounded-md border border-[#18181B] bg-[#DDD6FE] px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-[#18181B]"
        >
          <Sparkles className="h-2.5 w-2.5" />
          Ask 3almny about Slide 6
        </motion.div>
      </motion.div>

      {/* Right: 3almny Synced Chat */}
      <div className="col-span-7 flex flex-col justify-between rounded-xl border-2 border-[#18181B] bg-[#FFFDF8] p-2.5">
        <div className="flex items-center gap-1.5 border-b border-[#E8E0D0] pb-1.5">
          <span className="flex h-6 w-6 items-center justify-center rounded border border-[#18181B] bg-[#F4D37B]">
            <AlmyPixelSprite size={18} portraitOnly />
          </span>
          <span className="rounded-full border border-[#18181B] bg-[#B8E0A8] px-2 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
            Focused on Slide 6
          </span>
        </div>

        <div className="my-2 space-y-1.5">
          <div className="ml-auto w-fit rounded-lg border border-[#18181B] bg-[#FAF6EE] px-2 py-1 text-[10px] font-medium text-[#18181B]">
            Why does *p = 99 change x?
          </div>
          <motion.div
            animate={{ opacity: beat >= 1 ? 1 : 0.4 }}
            className="rounded-lg border border-[#18181B] bg-[#FFFDF8] px-2 py-1.5 text-[10px] leading-snug text-[#18181B]"
          >
            Because <code className="rounded bg-[#FAF6EE] px-1">p</code> holds{" "}
            <code className="rounded bg-[#FAF6EE] px-1">x</code>&apos;s exact
            memory address!
            <div className="mt-1 flex items-center gap-1">
              <span className="rounded-full border border-[#18181B] bg-[#F4D37B] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#18181B]">
                Slide 6
              </span>
              <span className="font-mono text-[8.5px] text-[#57534E]">
                Click citation to jump
              </span>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Interactive 6-Step Showcase Box                                       */
/* -------------------------------------------------------------------------- */
interface HomeFeatureShowcaseProps {
  activeIndex: number;
  whiteboardModeIdx?: number;
  onChangeIndex: (index: number) => void;
}

export function HomeFeatureShowcase({
  activeIndex,
  whiteboardModeIdx = 0,
  onChangeIndex,
}: HomeFeatureShowcaseProps) {
  const active = SHOWCASE_FEATURES[activeIndex] ?? SHOWCASE_FEATURES[0];
  const isLast = activeIndex === SHOWCASE_FEATURES.length - 1;
  const nextFeature =
    SHOWCASE_FEATURES[(activeIndex + 1) % SHOWCASE_FEATURES.length];

  function renderStage() {
    switch (active.id) {
      case "upload":
        return <UploadStagePreview />;
      case "visual":
        return <Visual25DPreview />;
      case "whiteboard":
        return <WhiteboardTutorPreview initialModeIdx={whiteboardModeIdx} />;
      case "summary":
        return <SummaryModesPreview />;
      case "cheatsheet":
        return <CheatSheetPreview />;
      case "chat":
        return <SlideChatbotPreview />;
      default:
        return <UploadStagePreview />;
    }
  }

  return (
    <div
      id="home-feature-showcase"
      data-testid="home-feature-showcase"
      className="card-brutal overflow-hidden rounded-xl"
    >
      {/* Window Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#18181B] bg-[#FAF6EE] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center rounded-[5px] border-[1.5px] border-[#18181B] bg-[#E86F51] px-2 py-0.5 font-mono text-[11px] font-bold text-[#FFFDF8]">
            {active.stepNumber} / 06
          </span>
          <span className="font-display text-sm font-bold text-[#18181B]">
            {active.title}
          </span>
        </div>
        <span
          className={`rounded-full border-[1.5px] border-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#18181B] ${active.badgeBg}`}
        >
          {active.shortLabel}
        </span>
      </div>

      {/* Clickable 6-Step Feature Strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E8E0D0] bg-[#FFFDF8] px-4 py-2">
        {SHOWCASE_FEATURES.map((feat, idx) => {
          const isCurrent = idx === activeIndex;
          return (
            <button
              key={feat.id}
              type="button"
              data-testid={`showcase-tab-${feat.id}`}
              onClick={() => onChangeIndex(idx)}
              className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-[10px] font-bold transition-all ${
                isCurrent
                  ? "border-[#18181B] bg-[#18181B] text-[#FAF6EE]"
                  : "border-[#D8CFC0] bg-[#FAF6EE] text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
              }`}
            >
              {feat.stepNumber}. {feat.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Animated Stage Body */}
      <div className="bg-iso-grid px-4 pt-4 pb-4 sm:px-5">
        <div className="min-h-[268px]">
          <AnimatePresence mode="wait">
            <motion.div
              key={active.id}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.24, type: "tween" }}
            >
              {renderStage()}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Plain-English Caption */}
        <p className="mt-3 text-sm leading-relaxed font-medium text-[#18181B]">
          {active.caption}
        </p>

        {/* Prev / Next Navigation Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E0D0] pt-3">
          <div className="flex items-center gap-1.5">
            {SHOWCASE_FEATURES.map((feat, idx) => (
              <button
                key={feat.id}
                type="button"
                onClick={() => onChangeIndex(idx)}
                aria-label={`Preview ${feat.title}`}
                className={`h-2.5 cursor-pointer rounded-full border border-[#18181B] transition-all ${
                  idx === activeIndex
                    ? "w-7 bg-[#E86F51]"
                    : "w-2.5 bg-[#FFFDF8] hover:bg-[#F4D37B]"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeIndex(0)}
              aria-label="Restart tour"
              className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="showcase-prev"
              onClick={() => onChangeIndex(Math.max(0, activeIndex - 1))}
              disabled={activeIndex === 0}
              aria-label="Previous feature"
              className="btn-tactile rounded-md bg-[#FFFDF8] px-2.5 py-1.5 font-mono text-xs font-bold text-[#18181B] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="showcase-next"
              onClick={() => onChangeIndex(isLast ? 0 : activeIndex + 1)}
              className="btn-tactile rounded-md bg-[#B8E0A8] px-3 py-1.5 font-mono text-xs font-bold text-[#18181B]"
            >
              <span>
                {isLast ? "Replay Tour" : `Next: ${nextFeature.shortLabel}`}
              </span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
