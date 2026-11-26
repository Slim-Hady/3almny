"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Compass,
  CornerDownLeft,
  MessageCircleQuestion,
  Minimize2,
  RotateCcw,
  Sparkles,
  Star,
  Volume2,
} from "lucide-react";
import {
  AlmyPixelSprite,
  type MascotMood,
} from "@/components/mascot/AlmyMascot";
import type { StageAnchorPoint } from "@/components/excalidraw/ExcalidrawCanvas";
import type { AlmyStageMood } from "@/lib/excalidraw/types";
import {
  TUTOR_VOICES,
  type SpeechPlaybackRate,
  type TutorVoiceId,
} from "@/lib/excalidraw/speech";

export interface AlmyLiveTutorOverlayProps {
  mood: AlmyStageMood;
  topicNumber: number;
  isPlaying: boolean;
  speakBeatCount: number;
  sparkleTrigger: number;
  rate: SpeechPlaybackRate;
  voiceId: TutorVoiceId;
  stageAnchor: StageAnchorPoint | null;
  roamOnBoard: boolean;
  onRateChange: (rate: SpeechPlaybackRate) => void;
  onVoiceChange: (voiceId: TutorVoiceId) => void;
  onToggleRoam: () => void;
  onOpenAsk: () => void;
  onReplayStep: () => void;
}

const SPARKLE_PARTICLES = [
  { id: 0, dx: -24, dy: -28, color: "#E86F51", size: 6 },
  { id: 1, dx: 20, dy: -34, color: "#F4D37B", size: 7 },
  { id: 2, dx: 30, dy: -16, color: "#B8E0A8", size: 5 },
  { id: 3, dx: -16, dy: -36, color: "#DDD6FE", size: 5 },
  { id: 4, dx: 8, dy: -30, color: "#E09A52", size: 6 },
] as const;

function mapStageMoodToSpriteMood(mood: AlmyStageMood): MascotMood {
  switch (mood) {
    case "explaining":
    case "formula_gold":
      return "studying";
    case "pop_quiz":
      return "booped";
    case "thinking":
      return "thinking";
    case "cheering":
      return "cheering";
    case "hint":
      return "coffee";
    case "listening":
    case "idle":
    default:
      return "idle";
  }
}

function getMoodBadge(
  mood: AlmyStageMood,
  topicNumber: number
): { label: string; bg: string; text: string; ring: string } {
  const tCode = String(Math.max(1, topicNumber)).padStart(2, "0");
  switch (mood) {
    case "explaining":
      return {
        label: `EXPLAINING · ${tCode}`,
        bg: "#E86F51",
        text: "#FFFDF8",
        ring: "#E86F51",
      };
    case "formula_gold":
      return {
        label: "EXAM GOLD ★",
        bg: "#F4D37B",
        text: "#18181B",
        ring: "#E09A52",
      };
    case "pop_quiz":
      return {
        label: "GUIDED CHECK!",
        bg: "#DDD6FE",
        text: "#18181B",
        ring: "#6D28D9",
      };
    case "listening":
      return {
        label: "MIC LIVE",
        bg: "#22C55E",
        text: "#FFFDF8",
        ring: "#16A34A",
      };
    case "thinking":
      return {
        label: "THINKING...",
        bg: "#F4D37B",
        text: "#18181B",
        ring: "#E86F51",
      };
    case "cheering":
      return {
        label: "EXAM READY!",
        bg: "#E09A52",
        text: "#18181B",
        ring: "#E09A52",
      };
    case "hint":
      return {
        label: "GENTLE HINT",
        bg: "#F09AA0",
        text: "#18181B",
        ring: "#E86F51",
      };
    case "idle":
    default:
      return {
        label: `TOPIC ${tCode} · READY`,
        bg: "#FAF6EE",
        text: "#18181B",
        ring: "#D8CFC0",
      };
  }
}

export function AlmyLiveTutorOverlay({
  mood,
  topicNumber,
  isPlaying,
  speakBeatCount,
  sparkleTrigger,
  rate,
  voiceId,
  stageAnchor,
  roamOnBoard,
  onRateChange,
  onVoiceChange,
  onToggleRoam,
  onOpenAsk,
  onReplayStep,
}: AlmyLiveTutorOverlayProps) {
  const prefersReduced = useReducedMotion();
  const [minimized, setMinimized] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showSparkles, setShowSparkles] = useState(false);

  // Brief chalk-dust sparkle burst whenever a new diagram step lands
  useEffect(() => {
    if (sparkleTrigger <= 0 || prefersReduced) return;
    setShowSparkles(true);
    const timer = window.setTimeout(() => setShowSparkles(false), 680);
    return () => window.clearTimeout(timer);
  }, [sparkleTrigger, prefersReduced]);

  const spriteMood = mapStageMoodToSpriteMood(mood);
  const badge = getMoodBadge(mood, topicNumber);
  const beatOdd = speakBeatCount % 2 === 1;
  const isRoaming = roamOnBoard && Boolean(stageAnchor);

  if (minimized) {
    return (
      <div className="pointer-events-auto absolute bottom-3 left-3 z-20">
        <motion.button
          type="button"
          data-testid="almy-presenter-expand"
          onClick={() => setMinimized(false)}
          whileHover={prefersReduced ? undefined : { scale: 1.06, y: -2 }}
          whileTap={prefersReduced ? undefined : { scale: 0.94 }}
          aria-label="Expand 3almny live presenter"
          title="Bring 3almny back onto the whiteboard"
          className="btn-tactile relative flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4D37B]"
        >
          <AlmyPixelSprite size={30} mood={spriteMood} portraitOnly />
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 h-3 w-3 rounded-full border-[1.5px] border-[#18181B]"
            style={{ backgroundColor: badge.bg }}
          />
        </motion.button>
      </div>
    );
  }

  const cardBody = (
    <>
      {/* Cheeky Quick-Action Comic Menu on Boop */}
      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            key="almy-quick-menu"
            role="menu"
            aria-label="3almny quick controls"
            initial={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: 8, scale: 0.94 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: 6, scale: 0.94 }
            }
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="relative mb-2 w-60 rounded-[3px] border-2 border-[#18181B] bg-[#FFFDF8] p-2.5 shadow-[4px_4px_0px_#18181B]"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[#E8E0D0] pb-1.5">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold tracking-wider text-[#E86F51]">
                <Sparkles className="h-3 w-3" />
                3ALMNY CONTROLS
              </span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close quick menu"
                className="cursor-pointer rounded px-1 font-mono text-xs font-bold text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
              >
                ×
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenAsk();
                }}
                className="btn-tactile w-full justify-start rounded-md bg-[#DDD6FE] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
              >
                <MessageCircleQuestion className="h-3.5 w-3.5" />
                <span>Pause &amp; Ask</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onReplayStep();
                }}
                className="btn-tactile w-full justify-start rounded-md bg-[#FAF6EE] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#18181B]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay Step</span>
              </button>

              {/* Neural Tutor Voice Picker */}
              <div className="rounded-md border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-1.5">
                <div className="mb-1 flex items-center gap-1 font-mono text-[9.5px] font-bold text-[#57534E]">
                  <Volume2 className="h-3 w-3 text-[#E86F51]" />
                  <span>TUTOR VOICE (NEURAL)</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {TUTOR_VOICES.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onVoiceChange(v.id)}
                      className={`cursor-pointer rounded px-1.5 py-1 text-left font-mono text-[10px] font-bold transition-colors ${
                        voiceId === v.id
                          ? "border border-[#18181B] bg-[#B8E0A8] text-[#18181B]"
                          : "border border-transparent bg-[#FFFDF8] text-[#57534E] hover:border-[#D8CFC0] hover:text-[#18181B]"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Speed toggle row */}
              <div className="flex items-center justify-between gap-1 rounded-md border-[1.5px] border-[#18181B] bg-[#FAF6EE] p-1">
                <span className="pl-1 font-mono text-[10px] font-bold text-[#57534E]">
                  SPEED
                </span>
                <div className="flex items-center gap-1">
                  {([0.75, 1, 1.25] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => onRateChange(r)}
                      className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                        rate === r
                          ? "border border-[#18181B] bg-[#F4D37B] text-[#18181B]"
                          : "text-[#57534E] hover:text-[#18181B]"
                      }`}
                    >
                      {r}×
                    </button>
                  ))}
                </div>
              </div>

              {/* Roam on Board vs Park in Corner */}
              <button
                type="button"
                role="menuitem"
                data-testid="almy-toggle-roam"
                onClick={() => {
                  onToggleRoam();
                  setMenuOpen(false);
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#18181B] bg-[#FFFDF8] px-2 py-1 font-mono text-[10px] font-bold text-[#18181B] hover:bg-[#F4D37B]/40"
              >
                {roamOnBoard ? (
                  <>
                    <CornerDownLeft className="h-3 w-3" />
                    <span>Park in Corner</span>
                  </>
                ) : (
                  <>
                    <Compass className="h-3 w-3" />
                    <span>Roam on Whiteboard</span>
                  </>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setMinimized(true);
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#D8CFC0] bg-[#FFFDF8] px-2 py-1 font-mono text-[10px] font-bold text-[#57534E] hover:border-[#18181B] hover:text-[#18181B]"
              >
                <Minimize2 className="h-3 w-3" />
                <span>Minimize</span>
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Floating Special Signs above 3almny (EXAM GOLD ★ or POP !) */}
      <div className="relative flex items-end gap-2">
        <AnimatePresence>
          {mood === "formula_gold" ? (
            <motion.div
              key="exam-gold-sign"
              initial={
                prefersReduced
                  ? { opacity: 0 }
                  : { opacity: 0, y: 10, rotate: -6, scale: 0.85 }
              }
              animate={{ opacity: 1, y: 0, rotate: -2, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 450, damping: 20 }}
              className="absolute -top-8 left-1 z-30 inline-flex items-center gap-1 rounded-[3px] border-2 border-[#18181B] bg-[#F4D37B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#18181B] shadow-[2px_2px_0px_#18181B]"
            >
              <Star className="h-3 w-3 fill-[#E86F51] text-[#18181B]" />
              <span>EXAM GOLD</span>
            </motion.div>
          ) : null}

          {mood === "pop_quiz" ? (
            <motion.div
              key="pop-alert-badge"
              initial={
                prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.5, y: 8 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.5 }}
              transition={{ type: "spring", stiffness: 520, damping: 18 }}
              className="absolute -top-8 left-6 z-30 flex h-6 w-6 items-center justify-center rounded-[3px] border-2 border-[#18181B] bg-[#E86F51] font-mono text-xs font-extrabold text-[#FFFDF8] shadow-[2px_2px_0px_#18181B]"
            >
              !
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* On-Board Pointer Arrow pointing directly at the active whiteboard box! */}
        {isRoaming && stageAnchor ? (
          <motion.span
            aria-hidden="true"
            animate={
              prefersReduced
                ? undefined
                : {
                    x:
                      stageAnchor.side === "right"
                        ? [0, -5, 0]
                        : [0, 5, 0],
                  }
            }
            transition={{
              repeat: Infinity,
              duration: 1.15,
              ease: "easeInOut",
              type: "tween",
            }}
            className={`pointer-events-none absolute top-1/2 z-30 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#18181B] bg-[#E86F51] font-mono text-xs font-extrabold text-[#FFFDF8] shadow-[2px_2px_0px_#18181B] ${
              stageAnchor.side === "right" ? "-left-3.5" : "-right-3.5"
            }`}
          >
            {stageAnchor.side === "right" ? "←" : "→"}
          </motion.span>
        ) : null}

        {/* Retro Chalk-Ledge Neo-Brutalist On-Board Tutor Badge */}
        <div
          className={`relative overflow-visible rounded-xl border-2 border-[#18181B] bg-[#FFFDF8]/95 backdrop-blur-[2px] shadow-[4px_4px_0px_#18181B] ${
            mood === "listening" ? "ring-2 ring-[#22C55E] ring-offset-1" : ""
          }`}
        >
          {/* Chalk-dust pixel burst particles */}
          <AnimatePresence>
            {showSparkles ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-4 left-10 z-30"
              >
                {SPARKLE_PARTICLES.map((p) => (
                  <motion.span
                    key={`${sparkleTrigger}_${p.id}`}
                    initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    animate={{ opacity: 0, x: p.dx, y: p.dy, scale: 0.4 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.58, ease: "easeOut" }}
                    className="absolute block rounded-[1px] border border-[#18181B]"
                    style={{
                      width: p.size,
                      height: p.size,
                      backgroundColor: p.color,
                    }}
                  />
                ))}
              </div>
            ) : null}
          </AnimatePresence>

          <div className="flex items-center gap-2 px-2.5 pt-2 pb-1.5">
            {/* Boopable 3almny Presenter Avatar with Speech-Beat Bob */}
            <motion.button
              type="button"
              data-testid="almy-presenter-boop"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Boop 3almny for quick controls"
              aria-expanded={menuOpen}
              title="Tap 3almny for voice & controls!"
              animate={
                prefersReduced
                  ? undefined
                  : isPlaying || mood === "explaining" || mood === "formula_gold"
                    ? {
                        y: beatOdd ? -4 : 0,
                        rotate: beatOdd ? -2.5 : 1.5,
                      }
                    : mood === "cheering"
                      ? { y: [0, -6, 0], scale: [1, 1.06, 1], rotate: 0 }
                      : { y: 0, rotate: 0, scale: 1 }
              }
              transition={
                mood === "cheering"
                  ? { type: "tween", duration: 0.5, ease: "easeInOut" }
                  : { type: "spring", stiffness: 460, damping: 20 }
              }
              className="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-[#18181B] bg-[#FAF6EE]"
              style={{
                boxShadow: `0 0 0 2px ${badge.ring}33`,
              }}
            >
              <AlmyPixelSprite size={40} mood={spriteMood} />

              {/* Vivid green animated pixel mic equalizer when listening */}
              {mood === "listening" ? (
                <span
                  aria-hidden="true"
                  className="absolute -right-1.5 -bottom-1 flex items-end gap-[2px] rounded-[3px] border border-[#18181B] bg-[#22C55E] px-1 py-0.5"
                >
                  {[0, 1, 2].map((bar) => (
                    <motion.span
                      key={bar}
                      animate={
                        prefersReduced
                          ? undefined
                          : { scaleY: [0.4, 1.2, 0.5] }
                      }
                      transition={{
                        repeat: Infinity,
                        duration: 0.55,
                        delay: bar * 0.14,
                        type: "tween",
                      }}
                      className="block h-2.5 w-[2.5px] origin-bottom bg-[#FFFDF8]"
                    />
                  ))}
                </span>
              ) : null}
            </motion.button>

            {/* Live Status Pill + Helper Hint */}
            <div className="min-w-0 pr-0.5">
              <div className="flex items-center gap-1">
                <span
                  data-testid="almy-mood-pill"
                  className="inline-flex items-center gap-1 rounded-[4px] border-[1.5px] border-[#18181B] px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide whitespace-nowrap"
                  style={{
                    backgroundColor: badge.bg,
                    color: badge.text,
                  }}
                >
                  {badge.label}
                </span>
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  aria-label="Minimize 3almny presenter"
                  title="Minimize"
                  className="cursor-pointer rounded p-0.5 text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
                >
                  <Minimize2 className="h-3 w-3" />
                </button>
              </div>
              <p className="mt-1 font-mono text-[9.5px] text-[#57534E]">
                {mood === "thinking"
                  ? "Checking answer..."
                  : mood === "listening"
                    ? "Mic live — speak!"
                    : isRoaming
                      ? "Tap me · On board"
                      : "Tap 3almny"}
              </p>
            </div>
          </div>

          {/* Warm Ochre Wooden Chalk-Ledge Trim with Pixel Chalk Sticks */}
          <div
            aria-hidden="true"
            className="flex items-center justify-between rounded-b-[10px] border-t-2 border-[#18181B] bg-[#E09A52] px-3 py-1"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-5 rounded-[1px] border border-[#18181B] bg-[#FFFDF8]" />
              <span className="h-1.5 w-3.5 rounded-[1px] border border-[#18181B] bg-[#F4D37B]" />
              <span className="h-1.5 w-2.5 rounded-[1px] border border-[#18181B] bg-[#E86F51]" />
            </div>
            <span className="h-1.5 w-6 rounded-[1px] border border-[#18181B] bg-[#232326]" />
          </div>
        </div>
      </div>
    </>
  );

  // Physically roam on the whiteboard right beside the active node!
  if (isRoaming && stageAnchor) {
    return (
      <motion.div
        data-testid="almy-live-presenter"
        data-roaming="true"
        initial={false}
        animate={{
          left: stageAnchor.x,
          top: stageAnchor.y,
        }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { type: "spring", stiffness: 180, damping: 22 }
        }
        className="pointer-events-auto absolute z-20 flex flex-col items-start"
      >
        {cardBody}
      </motion.div>
    );
  }

  // Fallback parked bottom-left corner (for blank Teach It Back board or Bird's-Eye Overview)
  return (
    <div
      data-testid="almy-live-presenter"
      data-roaming="false"
      className="pointer-events-auto absolute bottom-3 left-3 z-20 flex flex-col items-start"
    >
      {cardBody}
    </div>
  );
}
