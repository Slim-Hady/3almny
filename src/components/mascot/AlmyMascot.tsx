"use client";

import { useCallback, useEffect, useState } from "react";
import { EyeOff, Sparkles } from "lucide-react";

export type MascotMood =
  | "idle"
  | "booped"
  | "coffee"
  | "coffee-beans"
  | "cheering"
  | "studying"
  | "thinking";

interface SpeechPrompt {
  id: string;
  mood: MascotMood;
  text: string;
  yesLabel?: string;
  noLabel?: string;
}

const BOOP_PROMPTS: readonly SpeechPrompt[] = [
  {
    id: "boop-slide",
    mood: "booped",
    text: "Boop received. Ready for the next slide?",
    yesLabel: "YES",
    noLabel: "5 MORE MIN",
  },
  {
    id: "coffee-check",
    mood: "coffee",
    text: "Have you eaten something that isn't coffee?",
    yesLabel: "YES",
    noLabel: "NO",
  },
  {
    id: "dense-slide",
    mood: "idle",
    text: "Dense lecture looking scary? Want a simple drawing?",
    yesLabel: "YES",
    noLabel: "I'M GOOD",
  },
];

/**
 * Hand-crafted crisp 8-bit pixel-art portrait of 3almny:
 * Dark hoodie, round pixel glasses with glint, warm skin, glowing coral stylus.
 */
export function AlmyPixelSprite({
  size = 44,
  mood = "idle",
  portraitOnly = false,
}: {
  size?: number;
  mood?: MascotMood;
  portraitOnly?: boolean;
}) {
  const isCheering = mood === "cheering";
  const isBooped = mood === "booped";
  const isCoffee = mood === "coffee" || mood === "coffee-beans";
  const isThinking = mood === "thinking";
  const isStudying = mood === "studying";

  if (portraitOnly) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
        className="block shrink-0"
      >
        {/* Hoodie outer silhouette */}
        <rect x="3" y="1" width="10" height="1" fill="#18181B" />
        <rect x="2" y="2" width="12" height="1" fill="#18181B" />
        <rect x="1" y="3" width="14" height="9" fill="#232326" />
        <rect x="2" y="12" width="12" height="3" fill="#232326" />
        {/* Hair tuft */}
        <rect x="4" y="2" width="8" height="2" fill="#18181B" />
        <rect x="5" y="3" width="2" height="1" fill="#3F3F46" />
        {/* Face */}
        <rect x="3" y="4" width="10" height="7" fill="#F6D4B1" />
        <rect x="4" y="11" width="8" height="1" fill="#E8BE96" />
        {/* Round 8-bit glasses frames */}
        <rect x="3" y="6" width="4" height="3" fill="#18181B" />
        <rect x="9" y="6" width="4" height="3" fill="#18181B" />
        <rect x="7" y="7" width="2" height="1" fill="#18181B" />
        {/* Glass lenses + glint */}
        <rect x="4" y="7" width="2" height="1" fill="#FFFDF8" />
        <rect x="10" y="7" width="2" height="1" fill="#FFFDF8" />
        <rect x="5" y="7" width="1" height="1" fill="#18181B" />
        <rect x="11" y="7" width="1" height="1" fill="#18181B" />
        {/* Rosy cheeks on booped/cheering */}
        {isBooped || isCheering ? (
          <>
            <rect x="3" y="9" width="2" height="1" fill="#F09AA0" />
            <rect x="11" y="9" width="2" height="1" fill="#F09AA0" />
          </>
        ) : null}
        {/* Friendly smile or open cheer */}
        {isCheering ? (
          <rect x="6" y="9" width="4" height="2" fill="#E86F51" />
        ) : (
          <rect x="6" y="10" width="4" height="1" fill="#18181B" />
        )}
        {/* Hoodie drawstrings & coral accent */}
        <rect x="5" y="13" width="1" height="2" fill="#FAF6EE" />
        <rect x="10" y="13" width="1" height="2" fill="#FAF6EE" />
        <rect x="13" y="10" width="2" height="2" fill="#E86F51" />
        {/* Sparkle pixel when cheering or thinking */}
        {isCheering || isThinking ? (
          <rect x="13" y="1" width="2" height="2" fill="#F4D37B" />
        ) : null}
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="block shrink-0"
    >
      {/* Ground shadow */}
      <rect x="5" y="22" width="14" height="2" fill="#18181B" opacity="0.22" />

      {/* Thinking lightbulb / sparkle pixels above hood */}
      {isThinking ? (
        <>
          <rect x="19" y="1" width="3" height="2" fill="#F4D37B" />
          <rect x="20" y="3" width="1" height="1" fill="#E86F51" />
          <rect x="18" y="1" width="1" height="1" fill="#18181B" />
          <rect x="22" y="1" width="1" height="1" fill="#18181B" />
        </>
      ) : null}

      {/* Head & hoodie hood */}
      <rect x="6" y="2" width="12" height="1" fill="#18181B" />
      <rect x="5" y="3" width="14" height="1" fill="#18181B" />
      <rect x="4" y="4" width="16" height="9" fill="#232326" />
      {/* Hood outline */}
      <rect x="4" y="4" width="1" height="9" fill="#18181B" />
      <rect x="19" y="4" width="1" height="9" fill="#18181B" />

      {/* Face */}
      <rect x="6" y="5" width="12" height="7" fill="#F6D4B1" />
      {/* Hair bang */}
      <rect x="6" y="4" width="12" height="2" fill="#18181B" />
      <rect x="8" y="4" width="3" height="1" fill="#3F3F46" />

      {/* Round pixel glasses */}
      <rect x="6" y="7" width="5" height="3" fill="#18181B" />
      <rect x="13" y="7" width="5" height="3" fill="#18181B" />
      <rect x="11" y="8" width="2" height="1" fill="#18181B" />
      {/* Lenses */}
      <rect x="7" y="8" width="3" height="1" fill="#FFFDF8" />
      <rect x="14" y="8" width="3" height="1" fill="#FFFDF8" />
      {/* Pupils (look slightly down when studying, glint when thinking) */}
      <rect x={isStudying ? 9 : 8} y="8" width="1" height="1" fill="#18181B" />
      <rect x={isStudying ? 16 : 15} y="8" width="1" height="1" fill="#18181B" />

      {/* Cheeks when booped or cheering */}
      {isBooped || isCheering ? (
        <>
          <rect x="6" y="10" width="2" height="1" fill="#F09AA0" />
          <rect x="16" y="10" width="2" height="1" fill="#F09AA0" />
        </>
      ) : null}

      {/* Mouth */}
      {isCheering ? (
        <rect x="10" y="10" width="4" height="2" fill="#E86F51" />
      ) : isThinking ? (
        <rect x="11" y="11" width="2" height="1" fill="#18181B" />
      ) : (
        <rect x="10" y="11" width="4" height="1" fill="#18181B" />
      )}

      {/* Dark hoodie torso */}
      <rect x="5" y="13" width="14" height="6" fill="#232326" />
      <rect x="4" y="13" width="1" height="6" fill="#18181B" />
      <rect x="19" y="13" width="1" height="6" fill="#18181B" />
      <rect x="5" y="19" width="14" height="1" fill="#18181B" />
      {/* Hoodie pocket + drawstrings */}
      <rect x="9" y="14" width="1" height="3" fill="#FAF6EE" />
      <rect x="14" y="14" width="1" height="3" fill="#FAF6EE" />
      <rect x="8" y="16" width="8" height="2" fill="#323238" />

      {/* Left arm (raised if cheering, holding coffee mug if coffee, holding mini notebook if studying) */}
      {isCheering ? (
        <>
          <rect x="2" y="10" width="2" height="5" fill="#232326" />
          <rect x="2" y="9" width="2" height="1" fill="#F6D4B1" />
        </>
      ) : isCoffee ? (
        <>
          <rect x="2" y="14" width="3" height="3" fill="#232326" />
          {/* Pixel Coffee Mug + Steam */}
          <rect x="1" y="12" width="1" height="1" fill="#E09A52" />
          <rect x="3" y="11" width="1" height="1" fill="#E09A52" />
          <rect x="0" y="14" width="4" height="4" fill="#FFFDF8" />
          <rect x="0" y="14" width="4" height="1" fill="#18181B" />
          <rect x="1" y="15" width="2" height="2" fill="#E86F51" />
        </>
      ) : isStudying ? (
        <>
          <rect x="2" y="14" width="3" height="4" fill="#232326" />
          {/* Tiny Open Notebook */}
          <rect x="1" y="15" width="4" height="3" fill="#FAF6EE" />
          <rect x="1" y="15" width="4" height="1" fill="#B8E0A8" />
          <rect x="2" y="17" width="2" height="1" fill="#18181B" />
        </>
      ) : (
        <>
          <rect x="3" y="14" width="2" height="4" fill="#232326" />
          <rect x="3" y="18" width="2" height="1" fill="#F6D4B1" />
        </>
      )}

      {/* Right arm + glowing Terracotta Coral stylus */}
      {isCheering ? (
        <>
          <rect x="20" y="10" width="2" height="5" fill="#232326" />
          <rect x="20" y="9" width="2" height="1" fill="#F6D4B1" />
          {/* Stylus held up */}
          <rect x="21" y="5" width="1" height="4" fill="#E86F51" />
          <rect x="21" y="4" width="1" height="1" fill="#F4D37B" />
        </>
      ) : (
        <>
          <rect x="19" y="14" width="2" height="4" fill="#232326" />
          <rect x="19" y="17" width="2" height="1" fill="#F6D4B1" />
          {/* Stylus tilted with glowing coral tip */}
          <rect x="21" y="14" width="1" height="4" fill="#18181B" />
          <rect x="21" y="13" width="2" height="2" fill="#E86F51" />
          <rect x="22" y="12" width="1" height="1" fill="#F4D37B" />
        </>
      )}

      {/* Sneakers */}
      <rect x="7" y="20" width="3" height="2" fill="#E86F51" />
      <rect x="14" y="20" width="3" height="2" fill="#E86F51" />
      <rect x="6" y="21" width="4" height="1" fill="#18181B" />
      <rect x="14" y="21" width="4" height="1" fill="#18181B" />
    </svg>
  );
}

export function AlmyMascot() {
  const [hidden, setHidden] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const [mood, setMood] = useState<MascotMood>("idle");

  const activePrompt = BOOP_PROMPTS[promptIndex % BOOP_PROMPTS.length];

  // Soft auto-dismiss for confirmation messages so 3almny stays playful, never annoying.
  useEffect(() => {
    if (!bubbleOpen || !customMessage) return;
    const timer = window.setTimeout(() => {
      setBubbleOpen(false);
      setCustomMessage(null);
      setMood("idle");
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [bubbleOpen, customMessage]);

  const handleBoop = useCallback(() => {
    if (bubbleOpen && !customMessage) {
      setPromptIndex((prev) => (prev + 1) % BOOP_PROMPTS.length);
      const next = BOOP_PROMPTS[(promptIndex + 1) % BOOP_PROMPTS.length];
      setMood(next.mood);
      return;
    }

    setCustomMessage(null);
    setBubbleOpen(true);
    setMood(activePrompt.mood);
  }, [activePrompt.mood, bubbleOpen, customMessage, promptIndex]);

  const handleYes = useCallback(() => {
    setMood("cheering");
    if (activePrompt.id === "coffee-check") {
      setCustomMessage("Proud of you. Hydrate and crush the next topic.");
    } else if (activePrompt.id === "dense-slide") {
      setCustomMessage("Boom. One step at a time beats 80 slides at once.");
    } else {
      setCustomMessage("Let's go! Move your mouse and pick a lecture.");
    }
    setPromptIndex((prev) => (prev + 1) % BOOP_PROMPTS.length);
  }, [activePrompt.id]);

  const handleNo = useCallback(() => {
    if (activePrompt.id === "coffee-check") {
      setMood("coffee-beans");
      setCustomMessage("Coffee is a bean. Beans are food. Fine.");
    } else {
      setMood("idle");
      setBubbleOpen(false);
      setCustomMessage(null);
    }
    setPromptIndex((prev) => (prev + 1) % BOOP_PROMPTS.length);
  }, [activePrompt.id]);

  if (hidden) {
    return (
      <div
        data-almy-global-mascot="true"
        className="fixed right-4 bottom-4 z-40"
      >
        <button
          type="button"
          onClick={() => setHidden(false)}
          aria-label="Show 3almny study buddy"
          data-testid="almy-show-button"
          className="btn-tactile rounded-md bg-[#F4D37B] px-2.5 py-2 font-mono text-xs font-bold text-[#18181B]"
          title="Bring back 3almny"
        >
          <AlmyPixelSprite size={20} portraitOnly />
          <span className="hidden sm:inline">3almny</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      data-almy-global-mascot="true"
      aria-label="3almny study buddy companion"
      className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2"
    >
      {bubbleOpen ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="almy-speech-bubble"
          className="animate-bubble-pop relative max-w-[265px] rounded-[2px] border-2 border-[#18181B] bg-[#FFFDF8] p-3 font-mono text-xs leading-relaxed text-[#18181B] shadow-[3px_3px_0px_#18181B]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[#E8E0D0] pb-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-[#E86F51]">
              <Sparkles className="h-3 w-3" />
              3ALMNY
            </span>
            <button
              type="button"
              onClick={() => {
                setBubbleOpen(false);
                setCustomMessage(null);
                setMood("idle");
              }}
              aria-label="Close speech bubble"
              className="rounded-[2px] px-1 text-[11px] font-bold text-[#57534E] hover:bg-[#FAF6EE] hover:text-[#18181B]"
            >
              ×
            </button>
          </div>

          <p className="font-medium text-[#18181B]">
            {customMessage ?? activePrompt.text}
          </p>

          {!customMessage ? (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleYes}
                className="btn-tactile rounded-[2px] bg-[#F4D37B] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
              >
                {activePrompt.yesLabel ?? "YES"}
              </button>
              <button
                type="button"
                onClick={handleNo}
                className="btn-tactile rounded-[2px] bg-[#F09AA0] px-2.5 py-1 font-mono text-[11px] font-bold text-[#18181B]"
              >
                {activePrompt.noLabel ?? "NO"}
              </button>
            </div>
          ) : null}

          {/* Comic speech tail */}
          <div
            aria-hidden="true"
            className="absolute right-6 -bottom-[9px] h-3.5 w-3.5 rotate-45 border-r-2 border-b-2 border-[#18181B] bg-[#FFFDF8]"
          />
        </div>
      ) : null}

      <div className="flex items-end gap-1.5">
        <button
          type="button"
          onClick={() => {
            setBubbleOpen(false);
            setCustomMessage(null);
            setHidden(true);
          }}
          aria-label="Hide 3almny study buddy"
          data-testid="almy-hide-button"
          title="Hide 3almny"
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-2 border-[#18181B] bg-[#FFFDF8] text-[#57534E] shadow-[2px_2px_0px_#18181B] transition-colors hover:bg-[#FAF6EE] hover:text-[#18181B]"
        >
          <EyeOff className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={handleBoop}
          aria-label="Boop 3almny study buddy"
          aria-expanded={bubbleOpen}
          data-testid="almy-boop-button"
          title="Boop 3almny!"
          className="btn-tactile group relative flex h-14 w-14 items-center justify-center rounded-lg bg-[#F4D37B] p-1.5"
        >
          <div className="animate-almy-bob">
            <AlmyPixelSprite size={42} mood={mood} />
          </div>
          <span className="pointer-events-none absolute -top-2 -left-2 rounded-[4px] border-[1.5px] border-[#18181B] bg-[#FFFDF8] px-1 py-0.5 font-mono text-[9px] font-bold text-[#18181B] opacity-0 transition-opacity group-hover:opacity-100">
            BOOP
          </span>
        </button>
      </div>
    </aside>
  );
}
