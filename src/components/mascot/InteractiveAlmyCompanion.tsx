"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import {
  AlmyPixelSprite,
  type MascotMood,
} from "@/components/mascot/AlmyMascot";

const INTERACTIVE_QUIPS = [
  "Let's break this down step by step!",
  "Diagrams + equations = easy exam points.",
  "Boop! Tap any slide to study the visual notes.",
  "Coffee check: hydrated and ready to ace this?",
  "One concept at a time beats cramming at 2 AM.",
] as const;

const SLIDE_QUIPS = [
  "Look closely at the arrows & labels!",
  "Got it! That visual tells half the story.",
  "Pro tip: redraw this from memory once.",
  "Boop received — brain power +10!",
] as const;

/**
 * Interactive 3almny pixel buddy button that hops, changes mood,
 * and shows a short playful study reaction when tapped.
 */
export function AlmyInteractiveBadge({
  defaultMood = "idle",
  size = 36,
  portraitOnly = false,
  tips = INTERACTIVE_QUIPS,
  badgeBg = "bg-[#F4D37B]",
  ariaLabel = "Tap 3almny for a study tip",
  showTipInline = false,
}: {
  defaultMood?: MascotMood;
  size?: number;
  portraitOnly?: boolean;
  tips?: readonly string[];
  badgeBg?: string;
  ariaLabel?: string;
  showTipInline?: boolean;
}) {
  const [tapCount, setTapCount] = useState(0);
  const [hopping, setHopping] = useState(false);

  const cycleMoods: MascotMood[] = [
    defaultMood,
    "cheering",
    "studying",
    "coffee",
    "thinking",
    "booped",
  ];
  const currentMood =
    tapCount === 0 ? defaultMood : cycleMoods[tapCount % cycleMoods.length];
  const currentTip =
    tapCount > 0 ? tips[(tapCount - 1) % tips.length] : null;

  function handleTap() {
    setTapCount((prev) => prev + 1);
    setHopping(true);
    window.setTimeout(() => setHopping(false), 380);
  }

  return (
    <div className="inline-flex items-center gap-2.5">
      <button
        type="button"
        onClick={handleTap}
        aria-label={ariaLabel}
        title="Tap 3almny!"
        className={`pill-tactile group relative flex shrink-0 cursor-pointer items-center justify-center rounded-xl p-1.5 transition-transform hover:-translate-y-0.5 active:translate-y-0.5 ${badgeBg} ${
          hopping ? "animate-pixel-hop" : ""
        }`}
      >
        <AlmyPixelSprite
          size={size}
          mood={currentMood}
          portraitOnly={portraitOnly}
        />
        <span className="pointer-events-none absolute -top-2 -right-2 rounded-[4px] border border-[#18181B] bg-[#FFFDF8] px-1 font-mono text-[8px] font-bold text-[#18181B] opacity-0 transition-opacity group-hover:opacity-100">
          TAP
        </span>
      </button>

      {showTipInline && currentTip ? (
        <div className="animate-bubble-pop rounded-lg border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2.5 py-1 font-mono text-[11px] font-medium text-[#18181B] shadow-[2px_2px_0px_#18181B]">
          {currentTip}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Interactive 3almny pixel companion banner/strip for the Lecture Workspace header
 * that reacts to extraction status and cycles study tips on click.
 */
export function AlmyLectureCompanion({
  status,
  studySlideCount,
  equationCount,
  visualCount,
}: {
  status: "ready" | "preparing" | "failed";
  studySlideCount: number;
  equationCount: number;
  visualCount: number;
}) {
  const [tapIndex, setTapIndex] = useState(0);
  const [hopping, setHopping] = useState(false);

  const moodByStatus: MascotMood =
    status === "preparing"
      ? "studying"
      : status === "failed"
        ? "thinking"
        : "cheering";

  const interactiveMoods: MascotMood[] = [
    moodByStatus,
    "studying",
    "coffee",
    "thinking",
    "cheering",
  ];

  const tips =
    status === "preparing"
      ? [
          "Reading your slides, diagrams, and formulas right now...",
          "Hang tight! Almost ready to build your visual notes.",
        ]
      : status === "failed"
        ? [
            "Hit a bump scanning this PDF — tap Try Again and I'll give it another shot!",
          ]
        : [
            `Ready! Found ${studySlideCount} study slides, ${visualCount} explained visuals, and ${equationCount} equations.`,
            "Tap any slide's Visual Notes to review how the diagram connects to the concept.",
            "Try explaining a diagram out loud before reading the Key Takeaway!",
            "Need a breather? Grab water — your slides stay saved right here.",
          ];

  const activeMood = interactiveMoods[tapIndex % interactiveMoods.length];
  const activeMessage = tips[tapIndex % tips.length];

  function handleClick() {
    setTapIndex((prev) => prev + 1);
    setHopping(true);
    window.setTimeout(() => setHopping(false), 380);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="mt-4 flex w-full cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-[#18181B] bg-[#FAF6EE] px-3.5 py-2.5 text-left transition-colors hover:bg-[#F4D37B]/25"
    >
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-[#18181B] bg-[#F4D37B] ${
          hopping ? "animate-pixel-hop" : status === "preparing" ? "animate-almy-bob" : ""
        }`}
      >
        <AlmyPixelSprite size={34} mood={activeMood} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-[#E86F51] uppercase">
          <Sparkles className="h-3 w-3" />
          <span>3almny Study Buddy · Tap me</span>
        </div>
        <p className="mt-0.5 text-xs font-medium text-[#18181B]">
          {activeMessage}
        </p>
      </div>
    </button>
  );
}

/**
 * Interactive 3almny mini pixel chip for Slide Visual Notes headers.
 */
export function AlmySlideNoteBadge() {
  const [taps, setTaps] = useState(0);
  const [hopping, setHopping] = useState(false);
  const moods: MascotMood[] = ["studying", "cheering", "thinking", "booped"];
  const mood = moods[taps % moods.length];
  const quip = taps > 0 ? SLIDE_QUIPS[(taps - 1) % SLIDE_QUIPS.length] : null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => {
          setTaps((prev) => prev + 1);
          setHopping(true);
          window.setTimeout(() => setHopping(false), 360);
        }}
        title="Tap 3almny!"
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#18181B] uppercase shadow-[2px_2px_0px_#18181B] transition-transform hover:-translate-y-0.5 ${
          hopping ? "animate-pixel-hop" : ""
        }`}
      >
        <AlmyPixelSprite size={16} mood={mood} portraitOnly />
        <span>3almny Visual Notes</span>
      </button>
      {quip ? (
        <span className="animate-bubble-pop font-mono text-[10px] font-medium text-[#57534E]">
          {quip}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Interactive 3almny pixel stage for empty states and Coming Soon study tool panels.
 */
export function AlmyInteractiveStage({
  badge,
  title,
  description,
  children,
}: {
  badge?: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  const [mood, setMood] = useState<MascotMood>("studying");
  const [hopping, setHopping] = useState(false);

  const moodMessages: Record<"studying" | "coffee" | "cheering", string> = {
    studying: "Sharpening my coral stylus for your next study session...",
    coffee: "Brewing fresh coffee while sketching diagrams...",
    cheering: "We're gonna crush this exam together!",
  };

  function pickMood(next: "studying" | "coffee" | "cheering") {
    setMood(next);
    setHopping(true);
    window.setTimeout(() => setHopping(false), 380);
  }

  return (
    <div className="mx-auto max-w-lg text-center">
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={() =>
            pickMood(
              mood === "studying"
                ? "coffee"
                : mood === "coffee"
                  ? "cheering"
                  : "studying"
            )
          }
          aria-label="Interact with 3almny pixel character"
          className={`pill-tactile flex h-20 w-20 cursor-pointer items-center justify-center rounded-2xl bg-[#F4D37B] transition-transform hover:-translate-y-0.5 ${
            hopping ? "animate-pixel-hop" : "animate-almy-bob"
          }`}
        >
          <AlmyPixelSprite size={58} mood={mood} />
        </button>

        <div className="mt-3 flex items-center justify-center gap-1.5">
          {(
            [
              { id: "studying", label: "Study" },
              { id: "coffee", label: "Coffee" },
              { id: "cheering", label: "Cheer" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => pickMood(item.id)}
              className={`cursor-pointer rounded-md border-[1.5px] px-2.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                mood === item.id
                  ? "border-[#18181B] bg-[#B8E0A8] text-[#18181B]"
                  : "border-[#D8CFC0] bg-[#FFFDF8] text-[#57534E] hover:border-[#18181B]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <p className="mt-2 font-mono text-[11px] text-[#57534E]">
          “
          {mood === "coffee"
            ? moodMessages.coffee
            : mood === "cheering"
              ? moodMessages.cheering
              : moodMessages.studying}
          ”
        </p>
      </div>

      {badge ? (
        <div className="mt-4">
          <span className="rounded-full border-[1.5px] border-[#18181B] bg-[#DDD6FE] px-3 py-1 font-mono text-[11px] font-bold text-[#18181B]">
            {badge}
          </span>
        </div>
      ) : null}

      <h3 className="font-display mt-3 text-xl font-bold text-[#18181B]">
        {title}
      </h3>
      <p className="mt-1.5 text-xs leading-relaxed text-[#57534E] sm:text-sm">
        {description}
      </p>

      {children}
    </div>
  );
}
